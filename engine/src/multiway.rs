//! All-in ou fold com 2 a 9 jogadores, incluindo potes laterais e as cartas de quem desistiu.

use crate::betting::{Betting, Stage};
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

pub struct PushFold {
    tree: PublicTree,
    endings: Vec<Ending>,
}

pub struct Deal {
    hands: [u8; MAX_PLAYERS],
    strengths: [Strength; MAX_PLAYERS],
}

impl PushFold {
    pub fn new(table: &Table) -> Result<Self, String> {
        table.check()?;
        let menu = push_fold_menu();
        let (tree, ends) =
            PublicTree::build(table.players(), CLASSES, Betting::new(table, &menu), |betting| {
                let Stage::Turn(player) = betting.stage() else {
                    return None;
                };
                Some((
                    player,
                    betting
                        .actions()
                        .into_iter()
                        .map(|action| betting.after(action))
                        .collect(),
                ))
            });
        if ends.iter().any(|betting| betting.stage() == Stage::Flop) {
            return Err("com estes stacks alguém paga e ainda tem fichas para o flop".into());
        }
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
        Ok(PushFold {
            endings: endings.collect(),
            tree,
        })
    }
}

impl DealtGame for PushFold {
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
        let board: CardSet = (0..5).map(|_| draw()).collect();
        let mut deal = Deal {
            hands: [0; MAX_PLAYERS],
            strengths: [evaluate(board); MAX_PLAYERS],
        };
        for player in 0..self.tree.players {
            let combo = Combo::new(draw(), draw()).expect("cartas diferentes");
            deal.hands[player] = combo.class().index() as u8;
            deal.strengths[player] = evaluate(board.union(combo.card_set()));
        }
        deal
    }

    fn hand(&self, deal: &Deal, player: usize) -> usize {
        deal.hands[player] as usize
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
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::best_response::{expected_values, gains};
    use crate::cfr::{Cfr, Method};
    use crate::deviation::measure;
    use crate::game::{Strategy, Tree};
    use crate::mccfr::{Weighting, solve};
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
            let game = PushFold::new(&Table {
                stacks,
                ..table(players, 10)
            })
            .unwrap();
            assert!(game.tree().decides_once());
            for _ in 0..20 {
                let deal = game.deal(&mut random);
                for end in 0..game.tree().ends {
                    assert!(game.payoffs(&deal, end).iter().sum::<f64>().abs() < 1e-9);
                }
            }
        }
    }

    #[test]
    fn recusa_mesas_em_que_sobram_fichas_para_o_flop() {
        let stacks = vec![4000, 9000, 9000];
        assert!(
            PushFold::new(&Table {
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
            PushFold::new(&table).unwrap(),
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
        let game = PushFold::new(&table(3, 8)).unwrap();
        let worst =
            |rounds| measure(&game, &solve(&game, rounds, Weighting::Linear, 1), 2_000_000, 9).worst();
        let (early, late) = (worst(10_000), worst(1_000_000));
        assert!(late < early / 3.0 && late < 0.03, "{early} {late}");
    }
}
