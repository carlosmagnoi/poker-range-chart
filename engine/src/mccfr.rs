//! CFR por amostragem externa (Lanctot e outros, 2009), para jogos grandes ou com mais de dois jogadores.
//!
//! Cada rodada sorteia uma distribuição de cartas. Um jogador experimenta todas as suas ações, e os
//! outros seguem a estratégia atual, por sorteio.
//!
//! Com três ou mais jogadores não existe garantia de chegar a um equilíbrio. O resultado só vale o que
//! `deviation::measure` disser dele.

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

impl<G: DealtGame> Solver<'_, G> {
    fn walk(&mut self, node: usize, deal: &G::Deal, player: usize, weight: f64) -> f64 {
        let game = self.game;
        let tree = game.tree();
        let (spot, next) = match &tree.nodes[node] {
            PublicNode::End(end) => return game.payoffs(deal, *end)[player],
            PublicNode::Choice { spot, next } => (&tree.spots[*spot], next),
        };
        let at = spot.at + game.hand(deal, spot.player) * spot.actions;
        let mut mix = [0.0; MAX_ACTIONS];
        let mix = &mut mix[..spot.actions];
        current(&self.regrets[at..at + spot.actions], mix);
        if spot.player != player {
            let mut left = self.random.fraction();
            let chosen = mix.iter().position(|p| {
                left -= p;
                left < 0.0
            });
            return self.walk(next[chosen.unwrap_or(spot.actions - 1)], deal, player, weight);
        }
        let mut values = [0.0; MAX_ACTIONS];
        for (value, &child) in values.iter_mut().zip(next) {
            *value = self.walk(child, deal, player, weight);
        }
        let mean: f64 = mix.iter().zip(&values).map(|(p, value)| p * value).sum();
        for (action, value) in values[..spot.actions].iter().enumerate() {
            self.regrets[at + action] += weight * (value - mean);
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
        let mut mixes = vec![0.0; tree.hands * spot.actions];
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
        &mut vec![vec![weight; tree.hands]; tree.players],
    );
}

/// Estratégia média depois de `rounds` rodadas. A mesma semente repete o resultado.
pub fn solve<G: DealtGame>(game: &G, rounds: u64, weighting: Weighting, seed: u64) -> Vec<f64> {
    let tree = game.tree();
    assert!(tree.spots.iter().all(|spot| spot.actions <= MAX_ACTIONS));
    let mut solver = Solver {
        game,
        regrets: vec![0.0; tree.size()],
        random: Random::new(seed),
    };
    let mut total = vec![0.0; tree.size()];
    let every = (rounds / SNAPSHOTS).max(1);
    for round in 1..=rounds {
        let weight = match weighting {
            Weighting::Uniform => 1.0,
            Weighting::Linear => round as f64 / rounds as f64,
        };
        let deal = game.deal(&mut solver.random);
        (0..tree.players).for_each(|player| {
            solver.walk(0, &deal, player, weight);
        });
        if round % every == 0 {
            snapshot(tree, &solver.regrets, &mut total, weight);
        }
    }
    normalize(tree, &total)
}

/// Transforma somas em frequências. Uma mão que nunca chega ao ponto fica uniforme.
pub fn normalize(tree: &PublicTree, total: &[f64]) -> Vec<f64> {
    let mut result = vec![0.0; total.len()];
    for spot in &tree.spots {
        for at in (0..tree.hands).map(|hand| spot.at + hand * spot.actions) {
            current(&total[at..at + spot.actions], &mut result[at..at + spot.actions]);
        }
    }
    result
}
