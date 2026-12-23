//! Pôquer com 2 a 9 jogadores, incluindo potes laterais e as cartas de quem desistiu.
//!
//! Com `Menu::postflop`, há apostas no flop, no turn e no river, com as mãos agrupadas por `buckets`.
//! Sem ele, quem chega ao flop com fichas não aposta mais, e o pote é decidido no river. No push/fold isso
//! nunca acontece, e o jogo é resolvido como é.

use std::sync::Arc;

use crate::betting::{Action, Betting, Menu, Stage};
use crate::buckets::Buckets;
use crate::cards::{Card, CardSet};
use crate::evaluator::{Strength, evaluate};
use crate::hands::{CLASSES, Combo};
use crate::preflop::push_fold_menu;
use crate::public::{DealtGame, MAX_PLAYERS, Payoffs, PublicTree};
use crate::random::Random;
use crate::table::{Table, layers, to_blinds};

struct Ending {
    /// O que cada um já pôs na mesa, com sinal negativo, em big blinds.
    paid: Payoffs,
    /// Potes: valor e quem disputa, um bit por assento.
    pots: Vec<(f64, u16)>,
}

/// O que aconteceu antes de uma decisão e o que se pode fazer. Inclui os folds obrigatórios.
pub struct Choice {
    pub history: Vec<(usize, Action)>,
    pub actions: Vec<Action>,
}

pub struct Preflop {
    tree: PublicTree,
    endings: Vec<Ending>,
    /// Na ordem de `tree.spots`.
    pub choices: Vec<Choice>,
    /// Finais em que ainda havia fichas para apostar no flop.
    pub flops: usize,
    buckets: Option<Arc<Buckets>>,
}

/// Uma só ação possível não é decisão.
fn skip_forced(mut betting: Betting) -> Betting {
    while let [only] = betting.actions()[..] {
        betting = betting.after(only);
    }
    betting
}

pub struct Deal {
    hands: [u8; MAX_PLAYERS],
    strengths: [Strength; MAX_PLAYERS],
    combos: [u16; MAX_PLAYERS],
    /// Onde estão o flop, o turn e o river nas tabelas de grupos.
    boards: [(u32, u8); 3],
}

impl Preflop {
    /// All-in ou fold.
    pub fn push_fold(table: &Table) -> Result<Self, String> {
        let game = Self::new(table, &push_fold_menu())?;
        if game.flops > 0 {
            return Err("com estes stacks alguém paga e ainda tem fichas para o flop".into());
        }
        Ok(game)
    }

    pub fn new(table: &Table, menu: &Menu) -> Result<Self, String> {
        Self::with_buckets(table, menu, None)
    }

    /// `buckets` é obrigatório quando o cardápio tem apostas depois do flop.
    pub fn with_buckets(table: &Table, menu: &Menu, buckets: Option<Arc<Buckets>>) -> Result<Self, String> {
        table.check()?;
        if menu.postflop.is_some() != buckets.is_some() {
            return Err("apostas depois do flop e grupos de mãos precisam vir juntos".into());
        }
        let groups = buckets.iter().flat_map(|buckets| buckets.detail.counts());
        let hands: Vec<usize> = [CLASSES].into_iter().chain(groups).collect();
        let start = skip_forced(Betting::new(table, menu));
        let (tree, ends, choices) = PublicTree::build(
            table.players(),
            &hands,
            start,
            |betting| betting.street,
            |betting| {
                let Stage::Turn(player) = betting.stage() else {
                    return None;
                };
                let after = |action| skip_forced(betting.after(action));
                Some((player, betting.actions().into_iter().map(after).collect()))
            },
        );
        let flops = ends
            .iter()
            .filter(|betting| betting.stage() == Stage::Flop)
            .count();
        let choices = choices.iter().map(|betting| Choice {
            history: betting.history.clone(),
            actions: betting.actions(),
        });
        let endings = ends.iter().map(|betting| {
            let mut paid = [0.0; MAX_PLAYERS];
            for (seat, value) in paid.iter_mut().enumerate().take(table.players()) {
                *value = -to_blinds(betting.bets[seat] + table.ante_of(seat));
            }
            let pots = layers(&betting.bets, betting.antes(), &betting.folded);
            let mask = |eligible: Vec<usize>| eligible.into_iter().fold(0, |mask, seat| mask | 1 << seat);
            Ending {
                paid,
                pots: pots
                    .into_iter()
                    .map(|pot| (to_blinds(pot.amount), mask(pot.eligible)))
                    .collect(),
            }
        });
        Ok(Preflop {
            endings: endings.collect(),
            tree,
            choices: choices.collect(),
            flops,
            buckets,
        })
    }
}

impl DealtGame for Preflop {
    type Deal = Deal;

    fn tree(&self) -> &PublicTree {
        &self.tree
    }

    fn deal(&self, random: &mut Random) -> Deal {
        let mut used = CardSet::default();
        let mut draw = || loop {
            let card = Card::from_index(random.below(52) as u8).expect("abaixo de 52");
            if !used.contains(card) {
                used = used.with(card);
                return card;
            }
        };
        let flop: CardSet = (0..3).map(|_| draw()).collect();
        let turn = flop.with(draw());
        let board = turn.with(draw());
        let locate = |buckets: &Arc<Buckets>| [flop, turn, board].map(|cards| buckets.locate(cards));
        let mut deal = Deal {
            hands: [0; MAX_PLAYERS],
            strengths: [evaluate(board); MAX_PLAYERS],
            combos: [0; MAX_PLAYERS],
            boards: self.buckets.as_ref().map(locate).unwrap_or_default(),
        };
        for player in 0..self.tree.players {
            let combo = Combo::new(draw(), draw()).expect("cartas diferentes");
            deal.combos[player] = combo.index() as u16;
            deal.hands[player] = combo.class().index() as u8;
            deal.strengths[player] = evaluate(board.union(combo.card_set()));
        }
        deal
    }

    fn hand(&self, deal: &Deal, player: usize, street: usize) -> usize {
        match &self.buckets {
            Some(buckets) if street > 0 => {
                let combo = deal.combos[player] as usize;
                buckets.of(street - 1, deal.boards[street - 1], combo)
            }
            _ => deal.hands[player] as usize,
        }
    }

    fn payoffs(&self, deal: &Deal, end: usize) -> Payoffs {
        let ending = &self.endings[end];
        let mut result = ending.paid;
        for &(amount, eligible) in &ending.pots {
            let seats = (0..self.tree.players).filter(|seat| eligible >> seat & 1 == 1);
            let best = seats
                .clone()
                .map(|seat| deal.strengths[seat])
                .max()
                .expect("alguém disputa");
            let winners = seats.clone().filter(|&seat| deal.strengths[seat] == best).count() as f64;
            for seat in seats.filter(|&seat| deal.strengths[seat] == best) {
                result[seat] += amount / winners;
            }
        }
        result
    }

    fn payoff(&self, deal: &Deal, end: usize, player: usize) -> f64 {
        let ending = &self.endings[end];
        let mut result = ending.paid[player];
        let own = deal.strengths[player];
        for &(amount, eligible) in ending
            .pots
            .iter()
            .filter(|(_, eligible)| eligible >> player & 1 == 1)
        {
            let (mut left, mut winners) = (eligible, 0u32);
            while left != 0 {
                let strength = deal.strengths[left.trailing_zeros() as usize];
                if strength > own {
                    winners = 0;
                    break;
                }
                winners += (strength == own) as u32;
                left &= left - 1;
            }
            if winners > 0 {
                result += amount / winners as f64;
            }
        }
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::best_response::{expected_values, gains};
    use crate::betting::{Limp, Postflop};
    use crate::buckets::Detail;
    use crate::cfr::{Cfr, Method};
    use crate::deviation::{compare, measure};
    use crate::game::{Strategy, Tree};
    use crate::mccfr::{Weighting, exploit, solve};
    use crate::preflop::{HeadsUp, rounded};
    use crate::table::Ante;

    fn table(players: usize, stack: i64) -> Table {
        Table {
            stacks: vec![stack * 1000; players],
            small_blind: 500,
            ante: Ante::BigBlind(1000),
        }
    }

    #[test]
    fn o_pote_fecha_em_todos_os_finais() {
        let mut random = Random::new(3);
        for players in 2..=9 {
            // Stacks diferentes criam potes laterais. Decrescentes, para que todo call seja all-in.
            let stacks = (0..players as i64).map(|i| 4000 + 1500 * i).rev().collect();
            let game = Preflop::push_fold(&Table {
                stacks,
                ..table(players, 10)
            })
            .unwrap();
            for _ in 0..20 {
                let deal = game.deal(&mut random);
                for end in 0..game.tree().ends {
                    let all = game.payoffs(&deal, end);
                    assert!(all.iter().sum::<f64>().abs() < 1e-9);
                    (0..players).for_each(|player| assert_eq!(game.payoff(&deal, end, player), all[player]));
                }
            }
        }
    }

    #[test]
    fn recusa_mesas_em_que_sobram_fichas_para_o_flop() {
        let stacks = vec![4000, 9000, 9000];
        assert!(
            Preflop::push_fold(&Table {
                stacks,
                ..table(3, 10)
            })
            .is_err()
        );
    }

    /// Com dois jogadores a resposta exata é conhecida: a medida por sorteio precisa reproduzi-la.
    #[test]
    fn com_dois_jogadores_a_medida_reproduz_o_valor_exato() {
        let (table, menu) = (table(2, 10), push_fold_menu());
        let (heads_up, game) = (
            HeadsUp::new(&table, &menu).unwrap(),
            Preflop::push_fold(&table).unwrap(),
        );
        let tree = Tree::build(&heads_up);
        let mut cfr = Cfr::new(&tree, Method::Plus);
        // Poucas rodadas, de propósito: um erro grande é mais fácil de comparar.
        cfr.run(3);
        let average = cfr.average();
        // Estratégia pura: o valor de uma ação que nunca é usada também precisa estar certo.
        let pure = rounded(&tree, &average, 1.0);
        for strategy in [average, pure] {
            let public = from_heads_up(&tree, &strategy);
            let (exact, value) = (gains(&tree, &strategy), expected_values(&tree, &strategy)[0]);
            let measured = measure(&game, &public, 6_000_000, 5);
            assert!(
                (measured.values[0] - value).abs() < 0.01,
                "{} {value}",
                measured.values[0]
            );
            for (gain, exact) in measured.gains.iter().zip(exact) {
                assert!(
                    gain.low - 0.004 < exact && exact < gain.high + 0.004,
                    "{gain:?} {exact}"
                );
            }
        }
    }

    /// As duas representações numeram as ações do mesmo jeito: fold e depois all-in ou call.
    fn from_heads_up(tree: &Tree, strategy: &Strategy) -> Vec<f64> {
        let mut result = vec![0.0; 2 * CLASSES * 2];
        for set in &tree.sets {
            let hand: usize = set.view.split(':').next().unwrap().parse().unwrap();
            let at = (set.player * CLASSES + hand) * 2;
            result[at..at + 2].copy_from_slice(strategy.of(set));
        }
        result
    }

    #[test]
    fn o_erro_cai_com_tres_jogadores() {
        let game = Preflop::push_fold(&table(3, 8)).unwrap();
        let worst =
            |rounds| measure(&game, &solve(&game, rounds, Weighting::Linear, 1), 2_000_000, 9).worst();
        let (early, late) = (worst(10_000), worst(1_000_000));
        assert!(late < early / 3.0 && late < 0.03, "{early} {late}");
    }

    #[test]
    fn com_raise_ha_flop_o_pote_fecha_e_o_erro_cai() {
        let menu = |flat_calls| Menu {
            limp: Limp::SmallBlind,
            raises: vec![2200],
            all_in: true,
            most_in: 3,
            flat_calls,
            postflop: None,
        };
        let table = table(4, 20);
        let game = Preflop::new(&table, &menu(true)).unwrap();
        assert!(game.flops > 0);
        let limpless = Menu {
            limp: Limp::Nobody,
            ..menu(false)
        };
        assert_eq!(Preflop::new(&table, &limpless).unwrap().flops, 0);
        assert!(
            game.tree().spots.iter().any(|spot| spot.previous.is_some()),
            "alguém decide duas vezes"
        );
        let mut random = Random::new(8);
        for _ in 0..50 {
            let deal = game.deal(&mut random);
            for end in 0..game.tree().ends {
                assert!(game.payoffs(&deal, end).iter().sum::<f64>().abs() < 1e-9);
            }
        }
        let worst =
            |rounds| measure(&game, &solve(&game, rounds, Weighting::Linear, 1), 1_500_000, 9).worst();
        let (early, late) = (worst(10_000), worst(600_000));
        assert!(late < early / 3.0, "{early} {late}");
    }

    /// Com apostas em todas as ruas: o pote fecha, o erro cai e um adversário treinado encontra menos.
    #[test]
    fn com_apostas_depois_do_flop_o_erro_cai() {
        let postflop = Some(Postflop {
            bets: vec![50],
            most_in: 3,
        });
        let menu = Menu {
            limp: Limp::SmallBlind,
            raises: vec![2200],
            all_in: true,
            most_in: 3,
            flat_calls: true,
            postflop,
        };
        let table = table(2, 12);
        assert!(Preflop::new(&table, &menu).is_err(), "faltam os grupos de mãos");
        let buckets = Arc::new(Buckets::new(Detail {
            strength: 6,
            potential: 2,
            river: 10,
        }));
        let game = Preflop::with_buckets(&table, &menu, Some(buckets)).unwrap();
        assert_eq!(game.flops, 0);
        let mut random = Random::new(8);
        for _ in 0..50 {
            let deal = game.deal(&mut random);
            for end in 0..game.tree().ends {
                assert!(game.payoffs(&deal, end).iter().sum::<f64>().abs() < 1e-9);
            }
            for spot in &game.tree().spots {
                assert!(game.hand(&deal, spot.player, spot.street) < spot.hands);
            }
        }
        let found = |rounds| {
            let strategy = solve(&game, rounds, Weighting::Linear, 1);
            let preflop = measure(&game, &strategy, 1_000_000, 9).worst();
            let trained = [0, 1].map(|player| {
                let changed = exploit(&game, &strategy, player, 400_000, 5);
                compare(&game, &strategy, &changed, player, 400_000, 6).0
            });
            (preflop, trained[0] + trained[1])
        };
        let (early, late) = (found(10_000), found(1_000_000));
        assert!(
            early.1 > 0.1 && late.1 < early.1 / 3.0 && late.0 < early.0 / 2.0,
            "{early:?} {late:?}"
        );
    }
}
