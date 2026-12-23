//! Quanto cada jogador ganharia mudando sozinho, medido por sorteio.
//!
//! Vale para jogos em que cada um decide uma só vez por mão, como all-in ou fold: ali, escolher a
//! melhor ação em cada ponto é a melhor resposta completa.

use crate::public::{DealtGame, MAX_PLAYERS, Payoffs, PublicNode, PublicTree};
use crate::random::Random;

/// Ganho possível de um jogador, por mão.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Gain {
    /// Mudança escolhida com metade dos sorteios e avaliada na outra: não exagera.
    pub low: f64,
    /// Mudança escolhida e avaliada nos mesmos sorteios: aproveita o acaso e tende a exagerar.
    pub high: f64,
}

pub struct Measure {
    pub values: Vec<f64>,
    pub gains: Vec<Gain>,
}

impl Measure {
    /// O maior ganho entre os jogadores, na estimativa que tende a exagerar.
    pub fn worst(&self) -> f64 {
        self.gains.iter().map(|gain| gain.high).fold(0.0, f64::max)
    }
}

struct Half {
    /// Por frequência: quanto a ação renderia a mais que a estratégia.
    extra: Vec<f64>,
    values: Payoffs,
}

/// Resultado esperado de cada jogador neste nó. `reach` é a chance de cada um agir até aqui.
fn walk<G: DealtGame>(
    game: &G,
    deal: &G::Deal,
    strategy: &[f64],
    node: usize,
    reach: &mut Payoffs,
    extra: &mut [f64],
) -> Payoffs {
    let tree = game.tree();
    let (spot, next) = match &tree.nodes[node] {
        PublicNode::End(end) => return game.payoffs(deal, *end),
        PublicNode::Choice { spot, next } => (&tree.spots[*spot], next),
    };
    let at = spot.at + game.hand(deal, spot.player) * spot.actions;
    // Com um só jogador fora do seu plano, o valor daqui ainda diz quanto ele ganharia mudando.
    // Com dois, nada abaixo pesa na conta.
    if reach.iter().filter(|&&p| p == 0.0).count() > 1 {
        return [0.0; MAX_PLAYERS];
    }
    let others: f64 = (0..tree.players)
        .filter(|&i| i != spot.player)
        .map(|i| reach[i])
        .product();
    let own = reach[spot.player];
    let mut mean = [0.0; MAX_PLAYERS];
    for (action, &child) in next.iter().enumerate() {
        let p = strategy[at + action];
        reach[spot.player] = own * p;
        let values = walk(game, deal, strategy, child, reach, extra);
        mean.iter_mut()
            .zip(values)
            .for_each(|(sum, value)| *sum += p * value);
        extra[at + action] += others * values[spot.player];
    }
    reach[spot.player] = own;
    (0..spot.actions).for_each(|action| extra[at + action] -= others * mean[spot.player]);
    mean
}

fn sample<G: DealtGame>(game: &G, strategy: &[f64], deals: u64, seed: u64) -> Half {
    let mut half = Half {
        extra: vec![0.0; strategy.len()],
        values: [0.0; MAX_PLAYERS],
    };
    let mut random = Random::new(seed);
    for _ in 0..deals {
        let deal = game.deal(&mut random);
        let values = walk(game, &deal, strategy, 0, &mut [1.0; MAX_PLAYERS], &mut half.extra);
        half.values
            .iter_mut()
            .zip(values)
            .for_each(|(sum, value)| *sum += value);
    }
    half
}

/// Soma, para cada jogador, o que rende em `test` a ação que parecia melhor em `choose`.
fn gains(tree: &PublicTree, choose: &[f64], test: &[f64], deals: f64) -> Payoffs {
    let mut gains = [0.0; MAX_PLAYERS];
    for spot in &tree.spots {
        for at in (0..tree.hands).map(|hand| spot.at + hand * spot.actions) {
            let options = &choose[at..at + spot.actions];
            let best = (0..spot.actions).fold(0, |best, i| if options[i] > options[best] { i } else { best });
            if options[best] > 0.0 {
                gains[spot.player] += test[at + best] / deals;
            }
        }
    }
    gains
}

/// Mede uma estratégia em `deals` distribuições, repartidas entre os núcleos disponíveis.
pub fn measure<G: DealtGame>(game: &G, strategy: &[f64], deals: u64, seed: u64) -> Measure {
    let tree = game.tree();
    assert!(tree.decides_once(), "alguém decide duas vezes na mesma mão");
    let threads = std::thread::available_parallelism()
        .map_or(1, |n| n.get())
        .next_multiple_of(2) as u64;
    let each = deals.div_ceil(threads);
    let halves = std::thread::scope(|scope| {
        let tasks: Vec<_> = (0..threads)
            .map(|i| scope.spawn(move || sample(game, strategy, each, seed.wrapping_add(i << 32))))
            .collect();
        let mut halves = [0, 1].map(|_| Half {
            extra: vec![0.0; strategy.len()],
            values: [0.0; MAX_PLAYERS],
        });
        for (i, task) in tasks.into_iter().enumerate() {
            let (part, half) = (task.join().unwrap(), &mut halves[i % 2]);
            half.extra
                .iter_mut()
                .zip(part.extra)
                .for_each(|(sum, value)| *sum += value);
            half.values
                .iter_mut()
                .zip(part.values)
                .for_each(|(sum, value)| *sum += value);
        }
        halves
    });
    let [a, b] = &halves;
    let half = (each * threads / 2) as f64;
    let all: Vec<f64> = a.extra.iter().zip(&b.extra).map(|(x, y)| x + y).collect();
    let high = gains(tree, &all, &all, 2.0 * half);
    let cross = [
        gains(tree, &a.extra, &b.extra, half),
        gains(tree, &b.extra, &a.extra, half),
    ];
    Measure {
        values: (0..tree.players)
            .map(|i| (a.values[i] + b.values[i]) / (2.0 * half))
            .collect(),
        gains: (0..tree.players)
            .map(|i| Gain {
                low: (cross[0][i] + cross[1][i]) / 2.0,
                high: high[i],
            })
            .collect(),
    }
}
