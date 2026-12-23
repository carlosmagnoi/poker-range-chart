//! CFR por amostragem externa (Lanctot e outros, 2009), para jogos grandes ou com mais de dois jogadores.
//!
//! Cada rodada sorteia uma distribuição de cartas. Um jogador experimenta todas as suas ações, e os
//! outros seguem a estratégia atual, por sorteio.
//!
//! Com três ou mais jogadores não existe garantia de chegar a um equilíbrio. O resultado só vale o que
//! `deviation` disser dele.

use crate::public::{DealtGame, PublicNode, PublicTree};
use crate::random::Random;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Weighting {
    /// Todas as rodadas pesam igual.
    Uniform,
    /// A rodada `t` pesa `t`: o começo, quando a estratégia ainda é ruim, conta pouco.
    Linear,
}

/// Quantas fotos da estratégia formam a média.
const SNAPSHOTS: u64 = 2000;

struct Solver<'a, G: DealtGame> {
    game: &'a G,
    regrets: Vec<f64>,
    /// Soma das estratégias. No pré-flop vem das fotos e, nas outras ruas, das mãos sorteadas.
    total: Vec<f64>,
    /// Quando existe, os adversários jogam sempre isto e só um jogador aprende.
    fixed: Option<&'a [f64]>,
    /// Nesta rodada, ignora as ações que já se mostraram muito ruins.
    prune: bool,
    random: Random,
}

/// Escreve em `mix` a estratégia atual: proporcional aos arrependimentos positivos.
fn current(regrets: &[f64], mix: &mut [f64]) {
    let sum: f64 = regrets.iter().map(|regret| regret.max(0.0)).sum();
    let uniform = 1.0 / regrets.len() as f64;
    mix.iter_mut()
        .zip(regrets)
        .for_each(|(p, regret)| *p = if sum > 0.0 { regret.max(0.0) / sum } else { uniform });
}

const MAX_ACTIONS: usize = 8;

/// Uma ação com arrependimento abaixo de `PRUNE` só é experimentada em uma de cada `RETRY` rodadas. Ela
/// tem frequência zero, e pular não muda o valor das outras. Em big blinds, com o peso da rodada: bem
/// abaixo do que o acaso dos sorteios explica.
const PRUNE: f64 = -1000.0;
const RETRY: u64 = 16;

impl<G: DealtGame> Solver<'_, G> {
    /// `own` é a chance de o próprio jogador agir assim até aqui.
    fn walk(&mut self, node: usize, deal: &G::Deal, player: usize, own: f64, weight: f64) -> f64 {
        let game = self.game;
        let tree = game.tree();
        let (spot, next) = match &tree.nodes[node] {
            PublicNode::End(end) => return game.payoffs(deal, *end)[player],
            PublicNode::Choice { spot, next } => (&tree.spots[*spot], next),
        };
        let at = spot.at + game.hand(deal, spot) * spot.actions;
        if let Some(fixed) = self.fixed
            && spot.player != player
        {
            let action = self.random.pick(&fixed[at..at + spot.actions]);
            return self.walk(next[action], deal, player, own, weight);
        }
        let mut mix = [0.0; MAX_ACTIONS];
        let mix = &mut mix[..spot.actions];
        current(&self.regrets[at..at + spot.actions], mix);
        if spot.player != player {
            let action = self.random.pick(mix);
            return self.walk(next[action], deal, player, own, weight);
        }
        if spot.street > 0 || self.fixed.is_some() {
            for (sum, p) in self.total[at..].iter_mut().zip(&*mix) {
                *sum += weight * own * p;
            }
        }
        let mut values = [0.0; MAX_ACTIONS];
        let mut skipped = [false; MAX_ACTIONS];
        for (action, &child) in next.iter().enumerate() {
            skipped[action] = self.prune && self.regrets[at + action] < PRUNE;
            if !skipped[action] {
                values[action] = self.walk(child, deal, player, own * mix[action], weight);
            }
        }
        let mean: f64 = mix.iter().zip(&values).map(|(p, value)| p * value).sum();
        for (action, value) in values[..spot.actions].iter().enumerate() {
            if !skipped[action] {
                self.regrets[at + action] += weight * (value - mean);
            }
        }
        mean
    }
}

/// Soma à média a estratégia atual de todas as mãos, com o peso da chance de o próprio jogador chegar ali.
/// Usar só as mãos sorteadas daria, com três ou mais jogadores, um peso que depende também dos outros.
fn snapshot(tree: &PublicTree, regrets: &[f64], total: &mut [f64], weight: f64) {
    fn walk(tree: &PublicTree, node: usize, regrets: &[f64], total: &mut [f64], reach: &mut [Vec<f64>]) {
        let PublicNode::Choice { spot, next } = &tree.nodes[node] else {
            return;
        };
        let spot = &tree.spots[*spot];
        if spot.street > 0 {
            return;
        }
        let mut mixes = vec![0.0; spot.hands * spot.actions];
        for (hand, own) in reach[spot.player].iter().enumerate() {
            let range = hand * spot.actions..(hand + 1) * spot.actions;
            let at = spot.at + range.start..spot.at + range.end;
            current(&regrets[at.clone()], &mut mixes[range.clone()]);
            total[at]
                .iter_mut()
                .zip(&mixes[range])
                .for_each(|(sum, p)| *sum += own * p);
        }
        for (action, &child) in next.iter().enumerate() {
            if matches!(tree.nodes[child], PublicNode::End(_)) {
                continue;
            }
            let before = reach[spot.player].clone();
            for (hand, own) in reach[spot.player].iter_mut().enumerate() {
                *own *= mixes[hand * spot.actions + action];
            }
            walk(tree, child, regrets, total, reach);
            reach[spot.player] = before;
        }
    }
    walk(
        tree,
        0,
        regrets,
        total,
        &mut vec![vec![weight; tree.spots[0].hands]; tree.players],
    );
}

impl Weighting {
    fn of(self, round: u64, rounds: u64) -> f64 {
        match self {
            Weighting::Uniform => 1.0,
            Weighting::Linear => round as f64 / rounds as f64,
        }
    }
}

impl<'a, G: DealtGame> Solver<'a, G> {
    fn new(game: &'a G, fixed: Option<&'a [f64]>, seed: u64) -> Self {
        let tree = game.tree();
        assert!(tree.spots.iter().all(|spot| spot.actions <= MAX_ACTIONS));
        let zeros = || vec![0.0; tree.size()];
        Solver {
            game,
            regrets: zeros(),
            total: zeros(),
            fixed,
            prune: false,
            random: Random::new(seed),
        }
    }
}

/// Estratégia média depois de `rounds` rodadas. A mesma semente repete o resultado.
pub fn solve<G: DealtGame>(game: &G, rounds: u64, weighting: Weighting, seed: u64) -> Vec<f64> {
    normalize(game.tree(), &learn(game, rounds, weighting, seed))
}

/// Resolve o jogo uma vez por semente, em paralelo, e junta as médias. Cada parte pesa em uma mão o quanto
/// o próprio jogador chega a ela. Com dois jogadores, o erro da junção nunca passa da média dos erros das
/// partes. Com mais, isso não é garantido e precisa ser medido.
pub fn solve_parts<G>(game: &G, rounds: u64, weighting: Weighting, seeds: &[u64]) -> Vec<f64>
where
    G: DealtGame + Sync,
{
    let mut parts = std::thread::scope(|scope| {
        let tasks: Vec<_> = seeds
            .iter()
            .map(|&seed| scope.spawn(move || learn(game, rounds, weighting, seed)))
            .collect();
        tasks
            .into_iter()
            .map(|task| task.join().unwrap())
            .collect::<Vec<_>>()
    });
    let mut total = parts.pop().expect("ao menos uma semente");
    for part in parts {
        total.iter_mut().zip(part).for_each(|(sum, value)| *sum += value);
    }
    normalize(game.tree(), &total)
}

/// Soma das estratégias de todas as rodadas, ainda sem virar frequência.
fn learn<G: DealtGame>(game: &G, rounds: u64, weighting: Weighting, seed: u64) -> Vec<f64> {
    let tree = game.tree();
    let mut solver = Solver::new(game, None, seed);
    let every = (rounds / SNAPSHOTS).max(1);
    for round in 1..=rounds {
        let weight = weighting.of(round, rounds);
        let deal = game.deal(&mut solver.random);
        solver.prune = round % RETRY != 0;
        (0..tree.players).for_each(|player| {
            solver.walk(0, &deal, player, 1.0, weight);
        });
        if round % every == 0 {
            snapshot(tree, &solver.regrets, &mut solver.total, weight);
        }
    }
    solver.total
}

/// Em big blinds.
const PRIOR: f64 = 30.0;

/// Treina um jogador contra os outros, que jogam sempre `strategy`. Devolve a estratégia com a parte
/// dele trocada. Onde ele nunca chegou, fica a original.
pub fn exploit<G: DealtGame>(game: &G, strategy: &[f64], player: usize, rounds: u64, seed: u64) -> Vec<f64> {
    let mut solver = Solver::new(game, Some(strategy), seed);
    // Parte da estratégia atual, com o peso de algumas dezenas de mãos: aprender do zero levaria muito mais.
    solver
        .regrets
        .iter_mut()
        .zip(strategy)
        .for_each(|(regret, p)| *regret = PRIOR * p);
    for round in 1..=rounds {
        let deal = game.deal(&mut solver.random);
        solver.prune = round % RETRY != 0;
        solver.walk(0, &deal, player, 1.0, Weighting::Linear.of(round, rounds));
    }
    let mut result = strategy.to_vec();
    for spot in game.tree().spots.iter().filter(|spot| spot.player == player) {
        for at in (0..spot.hands).map(|hand| spot.at + hand * spot.actions) {
            let range = at..at + spot.actions;
            if solver.total[range.clone()].iter().any(|&sum| sum > 0.0) {
                current(&solver.total[range.clone()], &mut result[range]);
            }
        }
    }
    result
}

/// Transforma somas em frequências. Uma mão que nunca chega ao ponto fica uniforme.
pub fn normalize(tree: &PublicTree, total: &[f64]) -> Vec<f64> {
    let mut result = vec![0.0; total.len()];
    for spot in &tree.spots {
        for at in (0..spot.hands).map(|hand| spot.at + hand * spot.actions) {
            current(&total[at..at + spot.actions], &mut result[at..at + spot.actions]);
        }
    }
    result
}
