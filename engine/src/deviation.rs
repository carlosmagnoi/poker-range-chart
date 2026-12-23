//! Quanto cada jogador ganharia mudando sozinho, medido por sorteio.
//!
//! Para cada distribuição, um jogador experimenta todas as suas ações e os outros seguem a estratégia,
//! por sorteio. Depois, de trás para a frente, a melhor ação de cada mão em cada ponto forma a melhor
//! resposta, mesmo quando o jogador decide mais de uma vez.
//!
//! Depois do flop as mãos são agrupadas, e essa conta não vale mais. Ali `measure` mantém a estratégia de
//! todos, e o ganho é o de mudar só o pré-flop. `compare` avalia uma mudança em todas as ruas, como a que
//! `mccfr::exploit` encontra.

use crate::public::{DealtGame, MAX_PLAYERS, Payoffs, PublicNode, PublicTree};
use crate::random::Random;

/// Ganho possível de um jogador, por mão.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Gain {
    /// Mudança escolhida com metade dos sorteios e avaliada na outra: em média, nunca passa do ganho real.
    pub low: f64,
    /// Mudança escolhida e avaliada nos mesmos sorteios: em média, nunca fica abaixo do ganho real.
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

struct Sums {
    /// Por ação: soma dos resultados das mãos que terminam sem outra decisão do mesmo jogador.
    ended: Vec<f64>,
    /// O mesmo, para mãos que terminam antes de o jogador decidir.
    before: Payoffs,
    deals: f64,
}

impl Sums {
    fn new(size: usize) -> Self {
        Sums {
            ended: vec![0.0; size],
            before: [0.0; MAX_PLAYERS],
            deals: 0.0,
        }
    }

    fn add(&mut self, other: &Sums) {
        self.ended
            .iter_mut()
            .zip(&other.ended)
            .for_each(|(sum, value)| *sum += value);
        self.before
            .iter_mut()
            .zip(other.before)
            .for_each(|(sum, value)| *sum += value);
        self.deals += other.deals;
    }
}

struct Sampler<'a, G: DealtGame> {
    game: &'a G,
    strategy: &'a [f64],
    random: Random,
    sums: Sums,
}

impl<G: DealtGame> Sampler<'_, G> {
    /// `last` é a última ação do jogador medido.
    fn walk(&mut self, node: usize, deal: &G::Deal, player: usize, last: Option<usize>) {
        let tree = self.game.tree();
        let (spot, next) = match &tree.nodes[node] {
            PublicNode::End(end) => {
                let value = self.game.payoff(deal, *end, player);
                match last {
                    Some(at) => self.sums.ended[at] += value,
                    None => self.sums.before[player] += value,
                }
                return;
            }
            PublicNode::Choice { spot, next } => (&tree.spots[*spot], next),
        };
        let at = spot.at + self.game.hand(deal, spot.player, spot.street) * spot.actions;
        if spot.player == player && spot.street == 0 {
            for (action, &child) in next.iter().enumerate() {
                self.walk(child, deal, player, Some(at + action));
            }
        } else {
            let action = self.random.pick(&self.strategy[at..at + spot.actions]);
            self.walk(next[action], deal, player, last);
        }
    }
}

/// Resultado de cada jogador quando `choose` decide a ação. Recebe o ponto inicial da mão nas
/// frequências e o valor somado de cada ação, e devolve o peso de cada uma.
fn play(tree: &PublicTree, sums: &Sums, mut choose: impl FnMut(usize, &[f64], &mut [f64])) -> Payoffs {
    let mut values = sums.ended.clone();
    let mut result = sums.before;
    // Os filhos vêm depois dos pais: de trás para a frente, tudo abaixo já está somado.
    for spot in tree.spots.iter().rev().filter(|spot| spot.street == 0) {
        let mut weights = [0.0; 8];
        let weights = &mut weights[..spot.actions];
        for hand in 0..spot.hands {
            let at = spot.at + hand * spot.actions;
            let options = &values[at..at + spot.actions];
            choose(at, options, weights);
            let value: f64 = weights.iter().zip(options).map(|(p, value)| p * value).sum();
            match spot.previous {
                Some((previous, action)) => {
                    let previous = &tree.spots[previous];
                    values[previous.at + hand * previous.actions + action] += value;
                }
                None => result[spot.player] += value,
            }
        }
    }
    result.map(|value| value / sums.deals)
}

/// Melhor ação de cada mão. Sem nenhum sorteio que chegue ali, mantém a estratégia.
fn best_response(tree: &PublicTree, sums: &Sums, strategy: &[f64]) -> (Vec<f64>, Payoffs) {
    let mut policy = strategy.to_vec();
    let result = play(tree, sums, |at, options, weights| {
        if options.iter().all(|&value| value == 0.0) {
            weights.copy_from_slice(&strategy[at..at + weights.len()]);
        } else {
            let best =
                (0..options.len()).fold(0, |best, i| if options[i] > options[best] { i } else { best });
            weights.fill(0.0);
            weights[best] = 1.0;
        }
        policy[at..at + weights.len()].copy_from_slice(weights);
    });
    (policy, result)
}

fn follow(tree: &PublicTree, sums: &Sums, policy: &[f64]) -> Payoffs {
    play(tree, sums, |at, _, weights| {
        weights.copy_from_slice(&policy[at..at + weights.len()])
    })
}

/// Mede uma estratégia em `deals` distribuições, repartidas entre os núcleos disponíveis.
pub fn measure<G: DealtGame>(game: &G, strategy: &[f64], deals: u64, seed: u64) -> Measure {
    let tree = game.tree();
    let threads = std::thread::available_parallelism()
        .map_or(1, |n| n.get())
        .next_multiple_of(2) as u64;
    let each = deals.div_ceil(threads);
    let halves = std::thread::scope(|scope| {
        let sample = |i: u64| {
            let random = Random::new(seed.wrapping_add(i << 32));
            let mut sampler = Sampler {
                game,
                strategy,
                random,
                sums: Sums::new(strategy.len()),
            };
            for _ in 0..each {
                let deal = game.deal(&mut sampler.random);
                (0..tree.players).for_each(|player| sampler.walk(0, &deal, player, None));
            }
            sampler.sums.deals = each as f64;
            sampler.sums
        };
        let tasks: Vec<_> = (0..threads).map(|i| scope.spawn(move || sample(i))).collect();
        let mut halves = [0, 1].map(|_| Sums::new(strategy.len()));
        for (i, task) in tasks.into_iter().enumerate() {
            halves[i % 2].add(&task.join().unwrap());
        }
        halves
    });
    let [a, b] = &halves;
    let mut all = Sums::new(strategy.len());
    [a, b].into_iter().for_each(|half| all.add(half));
    let values = follow(tree, &all, strategy);
    let high = best_response(tree, &all, strategy).1;
    // Escolhe em uma metade e avalia na outra, nos dois sentidos.
    let cross = [(a, b), (b, a)].map(|(choose, test)| {
        let policy = best_response(tree, choose, strategy).0;
        let (changed, kept) = (follow(tree, test, &policy), follow(tree, test, strategy));
        [0, 1, 2, 3, 4, 5, 6, 7, 8].map(|i| changed[i] - kept[i])
    });
    let gain = |i: usize| Gain {
        low: (cross[0][i] + cross[1][i]) / 2.0,
        high: high[i] - values[i],
    };
    Measure {
        values: values[..tree.players].to_vec(),
        gains: (0..tree.players).map(gain).collect(),
    }
}

/// Resultado de um jogador contra os outros, com as ações dele ponderadas e as deles sorteadas.
fn value<G: DealtGame>(
    game: &G,
    deal: &G::Deal,
    (own, others): (&[f64], &[f64]),
    node: usize,
    player: usize,
    random: &mut Random,
) -> f64 {
    let tree = game.tree();
    let (spot, next) = match &tree.nodes[node] {
        PublicNode::End(end) => return game.payoff(deal, *end, player),
        PublicNode::Choice { spot, next } => (&tree.spots[*spot], next),
    };
    let at = spot.at + game.hand(deal, spot.player, spot.street) * spot.actions;
    if spot.player != player {
        let action = random.pick(&others[at..at + spot.actions]);
        return value(game, deal, (own, others), next[action], player, random);
    }
    let mix = &own[at..at + spot.actions];
    let played = mix.iter().zip(next).filter(|(p, _)| **p > 0.0);
    played
        .map(|(p, &child)| p * value(game, deal, (own, others), child, player, random))
        .sum()
}

/// Quanto o jogador ganha trocando `strategy` por `changed`, em média, e o erro padrão.
/// As duas são medidas nas mesmas distribuições.
pub fn compare<G: DealtGame>(
    game: &G,
    strategy: &[f64],
    changed: &[f64],
    player: usize,
    deals: u64,
    seed: u64,
) -> (f64, f64) {
    let mut random = Random::new(seed);
    let (mut sum, mut squares) = (0.0, 0.0);
    for _ in 0..deals {
        let deal = game.deal(&mut random);
        let start = random.next_u64();
        let [new, old] = [changed, strategy]
            .map(|own| value(game, &deal, (own, strategy), 0, player, &mut Random::new(start)));
        sum += new - old;
        squares += (new - old).powi(2);
    }
    let n = deals as f64;
    let mean = sum / n;
    (mean, ((squares / n - mean * mean) / n).sqrt())
}
