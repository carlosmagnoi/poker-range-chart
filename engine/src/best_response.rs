//! Validação: quanto cada jogador ganharia se só ele mudasse para a melhor resposta possível.

use crate::cfr::{fill_reach, fill_values};
use crate::game::{Node, Strategy, Tree};

/// Resultado esperado de cada jogador quando todos seguem a estratégia.
pub fn expected_values(tree: &Tree, strategy: &Strategy) -> Vec<f64> {
    let mut values = vec![0.0; tree.nodes.len() * tree.players];
    fill_values(tree, strategy, &mut values);
    values.truncate(tree.players);
    values
}

/// Ganho de cada jogador ao trocar, sozinho, para a melhor resposta. Zero para todos é um equilíbrio de Nash.
pub fn gains(tree: &Tree, strategy: &Strategy) -> Vec<f64> {
    let width = tree.players + 1;
    let mut reach = vec![0.0; tree.nodes.len() * width];
    fill_reach(tree, strategy, &mut reach);
    let current = expected_values(tree, strategy);
    (0..tree.players)
        .map(|player| {
            let others = |id: usize| -> f64 {
                let reach = &reach[id * width..(id + 1) * width];
                reach
                    .iter()
                    .enumerate()
                    .filter(|&(i, _)| i != player)
                    .map(|(_, p)| p)
                    .product()
            };
            let mut search = Search {
                tree,
                strategy,
                player,
                others: &others,
                best: vec![None; tree.sets.len()],
            };
            search.value(0) - current[player]
        })
        .collect()
}

/// Soma dos ganhos. Com dois jogadores e soma zero, a exploitability é a metade disto.
pub fn nash_conv(tree: &Tree, strategy: &Strategy) -> f64 {
    gains(tree, strategy).iter().sum()
}

struct Search<'a, F: Fn(usize) -> f64> {
    tree: &'a Tree,
    strategy: &'a Strategy,
    player: usize,
    others: &'a F,
    best: Vec<Option<usize>>,
}

impl<F: Fn(usize) -> f64> Search<'_, F> {
    fn value(&mut self, id: usize) -> f64 {
        let (tree, strategy) = (self.tree, self.strategy);
        match &tree.nodes[id] {
            Node::End(at) => tree.results[at + self.player],
            Node::Chance(next) => next
                .iter()
                .map(|&(chance, child)| chance * self.value(child))
                .sum(),
            Node::Choice { set, next } if tree.sets[*set].player != self.player => {
                let mix = strategy.of(&tree.sets[*set]);
                next.iter()
                    .zip(mix)
                    .map(|(&child, &p)| if p > 0.0 { p * self.value(child) } else { 0.0 })
                    .sum()
            }
            Node::Choice { set, next } => {
                let action = self.best_action(*set);
                self.value(next[action])
            }
        }
    }

    /// Uma só ação para o conjunto inteiro: o jogador não sabe em qual dos pontos está.
    fn best_action(&mut self, set: usize) -> usize {
        if let Some(action) = self.best[set] {
            return action;
        }
        let tree = self.tree;
        let mut totals = vec![0.0; tree.sets[set].actions];
        for &id in &tree.sets[set].nodes {
            let Node::Choice { next, .. } = &tree.nodes[id] else {
                unreachable!()
            };
            let weight = (self.others)(id);
            if weight > 0.0 {
                next.iter()
                    .zip(&mut totals)
                    .for_each(|(&child, total)| *total += weight * self.value(child));
            }
        }
        let action = (0..totals.len()).fold(0, |best, action| {
            if totals[action] > totals[best] {
                action
            } else {
                best
            }
        });
        self.best[set] = Some(action);
        action
    }
}
