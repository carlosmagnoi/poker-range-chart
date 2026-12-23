//! Jogos pequenos com solução conhecida, usados só para conferir o CFR.

use crate::game::{Game, Step};

/// Três cartas, uma para cada jogador, ante 1 e uma aposta de 1.
pub struct Kuhn;

impl Game for Kuhn {
    type State = (Option<[usize; 2]>, String);

    fn players(&self) -> usize {
        2
    }

    fn start(&self) -> Self::State {
        (None, String::new())
    }

    fn step(&self, (cards, history): &Self::State) -> Step<Self::State> {
        let Some(cards) = cards else {
            let deals = (0..9).map(|i| [i / 3, i % 3]).filter(|[a, b]| a != b);
            return Step::Chance(
                deals
                    .map(|cards| (1.0 / 6.0, (Some(cards), String::new())))
                    .collect(),
            );
        };
        let wins = if cards[0] > cards[1] { 1.0 } else { -1.0 };
        let first = match history.as_str() {
            "pp" => wins,
            "bb" | "pbb" => 2.0 * wins,
            "bp" => 1.0,
            "pbp" => -1.0,
            _ => {
                let player = history.len() % 2;
                let next = ["p", "b"].map(|action| (Some(*cards), format!("{history}{action}")));
                return Step::Choice {
                    player,
                    view: format!("{}{history}", cards[player]),
                    next: next.into(),
                };
            }
        };
        Step::End(vec![first, -first])
    }
}

/// Seis cartas (três ranks, dois naipes), duas rodadas com uma carta comum, apostas de 2 e 4 e no máximo
/// dois aumentos por rodada.
pub struct Leduc;

#[derive(Clone, Default)]
pub struct LeducState {
    /// As duas mãos e, depois da primeira rodada, a carta comum.
    cards: Vec<usize>,
    pot: [f64; 2],
    rounds: [String; 2],
    round: usize,
}

impl Leduc {
    /// O resultado do primeiro jogador se `loser` perde o que apostou.
    fn end(pot: [f64; 2], loser: Option<usize>) -> Step<LeducState> {
        let first = loser.map_or(0.0, |loser| if loser == 0 { -pot[0] } else { pot[1] });
        Step::End(vec![first, -first])
    }
}

impl Game for Leduc {
    type State = LeducState;

    fn players(&self) -> usize {
        2
    }

    fn start(&self) -> LeducState {
        LeducState {
            pot: [1.0; 2],
            ..Default::default()
        }
    }

    fn step(&self, state: &LeducState) -> Step<LeducState> {
        // Faltam cartas: as duas mãos no começo e a comum na segunda rodada.
        if state.cards.len() < 2 + state.round {
            let left: Vec<usize> = (0..6).filter(|card| !state.cards.contains(card)).collect();
            let deal = |&card: &usize| {
                let mut next = state.clone();
                next.cards.push(card);
                (1.0 / left.len() as f64, next)
            };
            return Step::Chance(left.iter().map(deal).collect());
        }
        let history = &state.rounds[state.round];
        let player = history.len() % 2;
        if history.ends_with('f') {
            return Self::end(state.pot, Some(1 - player));
        }
        if history.ends_with('c') && history.len() > 1 {
            if state.round == 0 {
                return self.step(&LeducState {
                    round: 1,
                    ..state.clone()
                });
            }
            let strength = [0, 1].map(|i| {
                let rank = state.cards[i] / 2;
                rank + if rank == state.cards[2] / 2 { 10 } else { 0 }
            });
            let loser = (strength[0] != strength[1]).then_some((strength[0] > strength[1]) as usize);
            return Self::end(state.pot, loser);
        }
        let raises = history.matches('r').count();
        let to_call = state.pot[1 - player];
        let next = ['f', 'c', 'r'].into_iter().filter(|action| match action {
            'f' => state.pot[player] < to_call,
            'r' => raises < 2,
            _ => true,
        });
        let next = next.map(|action| {
            let mut next = state.clone();
            next.rounds[state.round].push(action);
            next.pot[player] = match action {
                'c' => to_call,
                'r' => to_call + [2.0, 4.0][state.round],
                _ => state.pot[player],
            };
            next
        });
        let public = state
            .cards
            .get(2)
            .map_or(String::new(), |card| (card / 2).to_string());
        let view = format!(
            "{}|{public}|{}|{}",
            state.cards[player] / 2,
            state.rounds[0],
            state.rounds[1]
        );
        Step::Choice {
            player,
            view: format!("{player}:{view}"),
            next: next.collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::best_response::{expected_values, gains, nash_conv};
    use crate::cfr::{Cfr, Method};
    use crate::game::{Strategy, Tree};

    #[test]
    fn as_arvores_tem_o_tamanho_conhecido() {
        assert_eq!(Tree::build(&Kuhn).sets.len(), 12);
        assert_eq!(Tree::build(&Leduc).sets.len(), 288);
    }

    #[test]
    fn a_medida_de_erro_reproduz_valores_conhecidos() {
        // Estratégia uniforme, nos dois jogos.
        for (tree, expected) in [(Tree::build(&Kuhn), 11.0 / 12.0), (Tree::build(&Leduc), 4.747222)] {
            let error = nash_conv(&tree, &Strategy::uniform(&tree));
            assert!((error - expected).abs() < 1e-5, "{error}");
        }
    }

    /// O primeiro jogador aposta com o valete em 1/6, com a dama nunca e com o rei em 1/2:
    /// um dos equilíbrios conhecidos.
    #[test]
    fn o_equilibrio_exato_de_kuhn_tem_erro_zero() {
        let tree = Tree::build(&Kuhn);
        let bet = |view: &str| match view {
            "0" => 1.0 / 6.0,
            "1" | "0b" | "0pb" | "1p" => 0.0,
            "2" => 0.5,
            "1pb" => 1.0 / 6.0 + 1.0 / 3.0,
            "0p" | "1b" => 1.0 / 3.0,
            "2p" | "2b" | "2pb" => 1.0,
            other => panic!("{other}"),
        };
        let exact = Strategy(
            tree.sets
                .iter()
                .flat_map(|set| [1.0 - bet(&set.view), bet(&set.view)])
                .collect(),
        );
        assert!(gains(&tree, &exact).iter().all(|gain| gain.abs() < 1e-12));
        assert!((expected_values(&tree, &exact)[0] + 1.0 / 18.0).abs() < 1e-12);
    }

    /// O erro cai na taxa que a teoria prevê, 1/√T, e o valor do jogo fica dentro do erro medido.
    fn converges(tree: &Tree, value: f64, factor: f64, checkpoints: [u32; 3]) {
        let mut cfr = Cfr::new(tree, Method::Original);
        for rounds in checkpoints {
            cfr.run(rounds - cfr.rounds);
            let average = cfr.average();
            let error = nash_conv(tree, &average);
            assert!(
                error >= 0.0 && error < factor / f64::from(rounds).sqrt(),
                "{rounds} rodadas: {error}"
            );
            assert!((expected_values(tree, &average)[0] - value).abs() <= error);
        }
    }

    #[test]
    fn o_cfr_converge_em_kuhn() {
        converges(&Tree::build(&Kuhn), -1.0 / 18.0, 0.6, [100, 3_000, 100_000]);
    }

    #[test]
    fn o_cfr_converge_em_leduc() {
        converges(&Tree::build(&Leduc), -0.085606, 4.0, [100, 1_000, 10_000]);
    }

    /// Rodadas até o erro cair abaixo do limite, e o valor do jogo nesse ponto.
    fn rounds_until(tree: &Tree, method: Method, limit: f64) -> (u32, f64) {
        let mut cfr = Cfr::new(tree, method);
        loop {
            cfr.run(50);
            let average = cfr.average();
            if nash_conv(tree, &average) < limit {
                return (cfr.rounds, expected_values(tree, &average)[0]);
            }
            assert!(cfr.rounds < 200_000, "não convergiu");
        }
    }

    #[test]
    fn o_cfr_plus_chega_ao_mesmo_valor_com_menos_rodadas() {
        for (tree, value, limit) in [
            (Tree::build(&Kuhn), -1.0 / 18.0, 0.002),
            (Tree::build(&Leduc), -0.085606, 0.03),
        ] {
            let [original, plus] =
                [Method::Original, Method::Plus].map(|method| rounds_until(&tree, method, limit));
            assert!(plus.0 * 4 < original.0, "{plus:?} {original:?}");
            assert!((original.1 - value).abs() < limit && (plus.1 - value).abs() < limit);
        }
    }

    #[test]
    fn o_cfr_plus_alcanca_erros_muito_menores() {
        for (tree, value, limit) in [
            (Tree::build(&Kuhn), -1.0 / 18.0, 2e-5),
            (Tree::build(&Leduc), -0.085606, 5e-4),
        ] {
            let (_, found) = rounds_until(&tree, Method::Plus, limit);
            assert!((found - value).abs() < limit, "{found}");
        }
    }
}
