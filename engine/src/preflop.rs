//! Pré-flop de dois jogadores, com as 169 classes e equity exata.
//!
//! Só aceita árvores em que toda mão termina em fold ou all-in. O valor de um flop com fichas para
//! apostar não está implementado, e estimá-lo mudaria o jogo resolvido.

use crate::betting::{Action, Betting, Limp, Menu, Stage};
use crate::equity::{BOARDS, class_vs_class};
use crate::game::{Game, InfoSet, Step, Strategy, Tree};
use crate::hands::{CLASSES, COMBOS, HandClass};
use crate::table::{Table, layers, to_blinds};

pub struct HeadsUp<'a> {
    table: &'a Table,
    menu: &'a Menu,
}

/// As duas mãos já distribuídas e a parte do pote que cabe à primeira em um showdown.
#[derive(Clone, Copy)]
pub struct Deal {
    hands: [HandClass; 2],
    share: f64,
}

impl<'a> HeadsUp<'a> {
    pub fn new(table: &'a Table, menu: &'a Menu) -> Result<Self, String> {
        fn reaches_flop(betting: &Betting) -> bool {
            betting.stage() == Stage::Flop
                || betting
                    .actions()
                    .into_iter()
                    .any(|a| reaches_flop(&betting.after(a)))
        }
        table.check()?;
        if table.players() != 2 {
            return Err("só dois jogadores".into());
        }
        if reaches_flop(&Betting::new(table, menu)) {
            return Err("a árvore chega ao flop com fichas para apostar".into());
        }
        Ok(HeadsUp { table, menu })
    }

    /// Resultado em big blinds: a parte de cada pote menos o que foi apostado e pago de ante.
    fn result(&self, betting: &Betting, share: f64) -> Vec<f64> {
        let mut result: Vec<f64> = (0..2)
            .map(|seat| -to_blinds(betting.bets[seat] + self.table.ante_of(seat)))
            .collect();
        for pot in layers(&betting.bets, betting.antes(), &betting.folded) {
            for &seat in &pot.eligible {
                let part = if pot.eligible.len() == 1 {
                    1.0
                } else {
                    [share, 1.0 - share][seat]
                };
                result[seat] += part * to_blinds(pot.amount);
            }
        }
        result
    }
}

impl<'a> Game for HeadsUp<'a> {
    type State = (Option<Deal>, Betting<'a>);

    fn players(&self) -> usize {
        2
    }

    fn start(&self) -> Self::State {
        (None, Betting::new(self.table, self.menu))
    }

    fn step(&self, (deal, betting): &Self::State) -> Step<Self::State> {
        let Some(deal) = deal else {
            // As cartas de um mudam a chance das cartas do outro.
            let all = (COMBOS * (50 * 49 / 2)) as f64;
            let deals = HandClass::all().flat_map(|a| HandClass::all().map(move |b| [a, b]));
            let cases = deals.map(|hands| {
                let tally = class_vs_class(hands[0], hands[1]);
                let share = (tally.win as f64 + tally.tie as f64 / 2.0) / tally.total as f64;
                (
                    (tally.total / BOARDS) as f64 / all,
                    (Some(Deal { hands, share }), betting.clone()),
                )
            });
            return Step::Chance(cases.collect());
        };
        match betting.stage() {
            Stage::Turn(player) => Step::Choice {
                player,
                view: view(deal.hands[player], &betting.history),
                next: betting
                    .actions()
                    .into_iter()
                    .map(|action| (Some(*deal), betting.after(action)))
                    .collect(),
            },
            _ => Step::End(self.result(betting, deal.share)),
        }
    }
}

fn view(hand: HandClass, history: &[(usize, Action)]) -> String {
    format!("{}:{history:?}", hand.index())
}

/// Frequência de uma ação para cada classe, depois de certo histórico.
pub fn frequencies(
    tree: &Tree,
    strategy: &Strategy,
    history: &[(usize, Action)],
    action: usize,
) -> [f64; CLASSES] {
    let mut result = [0.0; CLASSES];
    for (hand, value) in HandClass::all().zip(&mut result) {
        let name = view(hand, history);
        *value = tree
            .sets
            .iter()
            .find(|set| set.view == name)
            .map_or(0.0, |set| strategy.of(set)[action]);
    }
    result
}

/// Arredonda uma estratégia de duas ações por conjunto para a resolução publicada.
pub fn rounded(tree: &Tree, strategy: &Strategy, steps: f64) -> Strategy {
    let round = |set: &InfoSet| {
        assert_eq!(set.actions, 2, "só para duas ações");
        let second = (strategy.of(set)[1] * steps).round() / steps;
        [1.0 - second, second]
    };
    Strategy(tree.sets.iter().flat_map(round).collect())
}

pub fn push_fold_menu() -> Menu {
    Menu {
        limp: Limp::Nobody,
        raises: vec![],
        all_in: true,
        most_in: 9,
        flat_calls: true,
        postflop: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::best_response::{expected_values, gains, nash_conv};
    use crate::cfr::{Cfr, Method};
    use crate::equity::tests::class;
    use crate::table::Ante;

    fn table(stack: i64) -> Table {
        Table {
            stacks: vec![stack * 1000; 2],
            small_blind: 500,
            ante: Ante::BigBlind(1000),
        }
    }

    #[test]
    fn recusa_uma_arvore_que_chega_ao_flop() {
        let menu = Menu {
            limp: Limp::Nobody,
            raises: vec![2200],
            all_in: true,
            most_in: 9,
            flat_calls: true,
            postflop: None,
        };
        assert!(HeadsUp::new(&table(20), &menu).is_err_and(|error| error.contains("flop")));
        let (three, menu) = (
            Table {
                stacks: vec![10_000; 3],
                ..table(10)
            },
            push_fold_menu(),
        );
        assert!(HeadsUp::new(&three, &menu).is_err());
    }

    #[test]
    fn os_resultados_conferem_com_a_conta_a_mao() {
        let (table, menu) = (table(10), push_fold_menu());
        let game = HeadsUp::new(&table, &menu).unwrap();
        let start = Betting::new(&table, &menu);
        assert_eq!(game.result(&start.after(Action::Fold), 0.3), [-0.5, 0.5]);
        let push = start.after(Action::AllIn);
        // Rouba o big blind e o ante.
        assert_eq!(game.result(&push.after(Action::Fold), 0.3), [2.0, -2.0]);
        // O BB só cobre 9 BB: disputam 19 BB e o resto volta.
        let called = game.result(&push.after(Action::Call), 0.3);
        assert!((called[0] - (0.3 * 19.0 - 9.0)).abs() < 1e-12);
        assert!((called[0] + called[1]).abs() < 1e-12);
    }

    #[test]
    fn o_erro_cai_e_as_melhores_maos_jogam_sempre() {
        let (table, menu) = (table(10), push_fold_menu());
        let tree = Tree::build(&HeadsUp::new(&table, &menu).unwrap());
        assert_eq!(
            (tree.sets.len(), tree.len()),
            (2 * CLASSES, 1 + CLASSES * CLASSES * 5)
        );
        let mut cfr = Cfr::new(&tree, Method::Original);
        cfr.run(50);
        let early = nash_conv(&tree, &cfr.average());
        cfr.run(450);
        let average = cfr.average();
        let late = nash_conv(&tree, &average);
        assert!(late < early / 2.0 && late < 0.01, "{early} {late}");
        assert!(gains(&tree, &average).iter().all(|&gain| gain >= -1e-12));
        assert!(expected_values(&tree, &average).iter().sum::<f64>().abs() < 1e-9);
        let push = frequencies(&tree, &average, &[], 1);
        let call = frequencies(&tree, &average, &[(0, Action::AllIn)], 1);
        for hand in ["AA", "KK", "AKs", "AKo", "77"] {
            assert!(
                push[class(hand).index()] > 0.99 && call[class(hand).index()] > 0.99,
                "{hand}"
            );
        }
        assert!(call[class("72o").index()] < 0.01);
    }

    #[test]
    fn os_dois_metodos_chegam_ao_mesmo_jogo() {
        let (table, menu) = (table(8), push_fold_menu());
        let tree = Tree::build(&HeadsUp::new(&table, &menu).unwrap());
        let [(first, one), (second, two)] =
            [(Method::Original, 600), (Method::Plus, 150)].map(|(method, rounds)| {
                let mut cfr = Cfr::new(&tree, method);
                cfr.run(rounds);
                let average = cfr.average();
                (nash_conv(&tree, &average), average)
            });
        assert!(second < first / 3.0, "{first} {second}");
        // O valor de um jogo de soma zero é único: as duas soluções só podem diferir pelo próprio erro.
        let [a, b] = [&one, &two].map(|strategy| expected_values(&tree, strategy)[0]);
        assert!((a - b).abs() <= first + second, "{a} {b}");
    }
}
