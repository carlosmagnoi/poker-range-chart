//! Pôquer de Kuhn com dois ou mais jogadores, para conferir os métodos por amostragem.

use crate::public::{DealtGame, Payoffs, PublicTree};
use crate::random::Random;

/// Um baralho com uma carta a mais que o número de jogadores, ante 1 e uma só aposta de 1.
pub struct Kuhn {
    tree: PublicTree,
    /// Por fim: quem apostou e, se ninguém apostou, todos disputam.
    ends: Vec<Vec<bool>>,
}

#[derive(Clone)]
struct State {
    /// Assento de quem apostou primeiro.
    bettor: Option<usize>,
    paid: Vec<bool>,
    /// Assento da vez, contando a partir do primeiro sem voltar a zero.
    turn: usize,
}

impl Kuhn {
    pub fn new(players: usize) -> Self {
        let start = State {
            bettor: None,
            paid: vec![false; players],
            turn: 0,
        };
        let (tree, ends, _) = PublicTree::build(
            players,
            &[players + 1],
            start,
            |_| 0,
            |state| {
                let last = state.bettor.map_or(players, |bettor| bettor + players);
                (state.turn < last).then(|| {
                    let player = state.turn % players;
                    let pass = State {
                        turn: state.turn + 1,
                        ..state.clone()
                    };
                    let mut bet = pass.clone();
                    bet.paid[player] = true;
                    bet.bettor.get_or_insert(player);
                    (player, vec![pass, bet])
                })
            },
        );
        Kuhn {
            tree,
            ends: ends.into_iter().map(|state| state.paid).collect(),
        }
    }

    /// Todas as distribuições, igualmente prováveis.
    pub fn deals(&self) -> Vec<(f64, Vec<usize>)> {
        let mut deals = vec![vec![]];
        for _ in 0..self.tree.players {
            deals = deals
                .into_iter()
                .flat_map(|deal: Vec<usize>| {
                    let free = (0..(self.tree.players + 1))
                        .filter(|card| !deal.contains(card))
                        .collect::<Vec<_>>();
                    free.into_iter()
                        .map(move |card| [deal.clone(), vec![card]].concat())
                })
                .collect();
        }
        let chance = 1.0 / deals.len() as f64;
        deals.into_iter().map(|deal| (chance, deal)).collect()
    }
}

impl DealtGame for Kuhn {
    type Deal = Vec<usize>;

    fn tree(&self) -> &PublicTree {
        &self.tree
    }

    fn deal(&self, random: &mut Random) -> Vec<usize> {
        let mut deck: Vec<usize> = (0..(self.tree.players + 1)).collect();
        for i in 0..self.tree.players {
            let from = i + random.below((deck.len() - i) as u32) as usize;
            deck.swap(i, from);
        }
        deck.truncate(self.tree.players);
        deck
    }

    fn hand(&self, deal: &Vec<usize>, player: usize, _: usize) -> usize {
        deal[player]
    }

    fn payoffs(&self, deal: &Vec<usize>, end: usize) -> Payoffs {
        let paid = &self.ends[end];
        let nobody = !paid.contains(&true);
        let winner = (0..deal.len())
            .filter(|&i| nobody || paid[i])
            .max_by_key(|&i| deal[i])
            .expect("alguém disputa");
        let mut result = [0.0; 9];
        for (value, &paid) in result.iter_mut().zip(paid) {
            *value = if paid { -2.0 } else { -1.0 };
        }
        result[winner] -= result[..deal.len()].iter().sum::<f64>();
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::best_response::{expected_values, gains, nash_conv};
    use crate::cfr::{Cfr, Method};
    use crate::deviation::measure;
    use crate::game::Tree;
    use crate::mccfr::{Weighting, normalize, solve, solve_parts};
    use crate::public::{Listed, to_full};

    fn full(game: &Kuhn) -> Tree {
        Tree::build(&Listed {
            game,
            deals: game.deals(),
        })
    }

    #[test]
    fn com_dois_jogadores_e_o_mesmo_jogo_ja_conferido() {
        let game = Kuhn::new(2);
        let tree = full(&game);
        assert_eq!((tree.sets.len(), full(&Kuhn::new(3)).sets.len()), (12, 48));
        let mut cfr = Cfr::new(&tree, Method::Plus);
        cfr.run(2_000);
        assert!((expected_values(&tree, &cfr.average())[0] + 1.0 / 18.0).abs() < 1e-4);
    }

    #[test]
    fn os_sorteios_convergem_com_dois_e_tres_jogadores() {
        for players in [2, 3] {
            let game = Kuhn::new(players);
            let tree = full(&game);
            for weighting in [Weighting::Uniform, Weighting::Linear] {
                let error = |rounds| {
                    // Média de sementes: uma só rodada curta pode acertar por sorte.
                    let errors = (0..4).map(|seed| {
                        nash_conv(
                            &tree,
                            &to_full(game.tree(), &tree, &solve(&game, rounds, weighting, seed)),
                        )
                    });
                    errors.sum::<f64>() / 4.0
                };
                let (early, late) = (error(5_000), error(500_000));
                assert!(
                    late < early / 4.0 && late < 0.01,
                    "{players} {weighting:?}: {early} {late}"
                );
            }
        }
    }

    #[test]
    fn juntar_partes_nunca_piora_o_erro_medio() {
        let game = Kuhn::new(2);
        let tree = full(&game);
        let error = |seeds: &[u64]| {
            let strategy = solve_parts(&game, 2_000, Weighting::Linear, seeds);
            nash_conv(&tree, &to_full(game.tree(), &tree, &strategy))
        };
        let alone = solve(&game, 2_000, Weighting::Linear, 3);
        assert_eq!(solve_parts(&game, 2_000, Weighting::Linear, &[3]), alone);
        for first in [0, 10, 20] {
            let seeds: Vec<u64> = (first..first + 8).collect();
            let mean = seeds.iter().map(|&seed| error(&[seed])).sum::<f64>() / 8.0;
            let joined = error(&seeds);
            assert!(joined <= mean + 1e-9, "{joined} {mean}");
        }
    }

    #[test]
    fn a_mesma_semente_repete_a_solucao() {
        let game = Kuhn::new(3);
        let run = |seed| solve(&game, 3_000, Weighting::Linear, seed);
        assert_eq!(run(1), run(1));
        assert_ne!(run(1), run(2));
    }

    /// Em Kuhn o mesmo jogador pode decidir duas vezes, e a resposta exata é conhecida.
    #[test]
    fn a_medida_por_sorteio_reproduz_a_melhor_resposta_exata() {
        for players in [2, 3] {
            let game = Kuhn::new(players);
            let tree = full(&game);
            // Solução ruim, de propósito, e uma pura, com ações nunca usadas.
            let mixed = solve(&game, 30, Weighting::Uniform, 1);
            let pure = mixed.iter().map(|p| p.round()).collect::<Vec<_>>();
            let pure = normalize(game.tree(), &pure);
            for strategy in [mixed, pure] {
                let exact = gains(&tree, &to_full(game.tree(), &tree, &strategy));
                let measured = measure(&game, &strategy, 1_000_000, 4);
                for (gain, exact) in measured.gains.iter().zip(&exact) {
                    assert!(
                        (gain.low - exact).abs() < 0.01 && (gain.high - exact).abs() < 0.01,
                        "{gain:?} {exact}"
                    );
                }
                assert!(
                    exact.iter().any(|&gain| gain > 0.05),
                    "o teste precisa de um erro visível"
                );
            }
        }
    }
}
