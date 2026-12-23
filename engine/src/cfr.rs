//! Counterfactual Regret Minimization: a forma original (Zinkevich e outros, 2007) e o CFR+ (Tammelin, 2014).
//!
//! Com dois jogadores e soma zero, a estratégia média converge para um equilíbrio de Nash.
//! Fora disso não há essa garantia. Em qualquer caso, só `best_response::nash_conv` diz a que distância se está.

use crate::game::{Node, Strategy, Tree};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Method {
    /// Todos os jogadores são atualizados ao mesmo tempo, e todas as rodadas pesam igual na média.
    Original,
    /// Arrependimentos nunca ficam negativos, um jogador é atualizado por vez, e a rodada `t` pesa `t` na média.
    Plus,
}

pub struct Cfr<'a> {
    tree: &'a Tree,
    method: Method,
    /// Quanto cada ação teria rendido a mais que a estratégia usada, somado nas rodadas.
    regrets: Vec<f64>,
    /// Estratégias usadas, com o peso da chance de o próprio jogador chegar ali.
    total: Vec<f64>,
    /// Por nó: probabilidade de cada jogador permitir a chegada e, no fim, a do sorteio.
    reach: Vec<f64>,
    /// Por nó: resultado esperado de cada jogador.
    values: Vec<f64>,
    pub rounds: u32,
}

/// Proporcional aos valores positivos, ou uniforme se não houver nenhum.
fn normalize(tree: &Tree, amounts: &[f64]) -> Strategy {
    let mut strategy = Strategy::uniform(tree);
    for set in &tree.sets {
        let range = set.at..set.at + set.actions;
        let sum: f64 = amounts[range.clone()].iter().map(|amount| amount.max(0.0)).sum();
        if sum > 0.0 {
            strategy.0[range.clone()]
                .iter_mut()
                .zip(&amounts[range])
                .for_each(|(p, amount)| *p = amount.max(0.0) / sum);
        }
    }
    strategy
}

impl<'a> Cfr<'a> {
    pub fn new(tree: &'a Tree, method: Method) -> Self {
        let (nodes, players) = (tree.nodes.len(), tree.players);
        Cfr {
            tree,
            method,
            regrets: vec![0.0; tree.actions],
            total: vec![0.0; tree.actions],
            reach: vec![0.0; nodes * (players + 1)],
            values: vec![0.0; nodes * players],
            rounds: 0,
        }
    }

    pub fn run(&mut self, rounds: u32) {
        for _ in 0..rounds {
            self.round();
        }
    }

    /// A média das rodadas é a solução. A estratégia da última rodada pode oscilar para sempre.
    pub fn average(&self) -> Strategy {
        normalize(self.tree, &self.total)
    }

    fn round(&mut self) {
        self.rounds += 1;
        match self.method {
            Method::Original => self.update(None, 1.0),
            Method::Plus => {
                (0..self.tree.players).for_each(|player| self.update(Some(player), f64::from(self.rounds)));
            }
        }
    }

    /// Atualiza um jogador, ou todos, contra as estratégias atuais. `weight` é o peso da rodada na média.
    fn update(&mut self, only: Option<usize>, weight: f64) {
        let (tree, players, width) = (self.tree, self.tree.players, self.tree.players + 1);
        let strategy = normalize(tree, &self.regrets);
        fill_reach(tree, &strategy, &mut self.reach);
        fill_values(tree, &strategy, &mut self.values);
        for (id, node) in tree.nodes.iter().enumerate() {
            let Node::Choice { set, next } = node else {
                continue;
            };
            let set = &tree.sets[*set];
            if only.is_some_and(|player| player != set.player) {
                continue;
            }
            let reach = &self.reach[id * width..(id + 1) * width];
            // Chance de chegar aqui se o jogador fizesse de tudo para isso.
            let others: f64 = reach
                .iter()
                .enumerate()
                .filter(|&(i, _)| i != set.player)
                .map(|(_, p)| p)
                .product();
            let value = self.values[id * players + set.player];
            for (action, &child) in next.iter().enumerate() {
                self.regrets[set.at + action] += others * (self.values[child * players + set.player] - value);
                self.total[set.at + action] += weight * reach[set.player] * strategy.0[set.at + action];
            }
        }
        // Só depois de somar todos os pontos do conjunto.
        if self.method == Method::Plus {
            self.regrets
                .iter_mut()
                .for_each(|regret| *regret = regret.max(0.0));
        }
    }
}

pub(crate) fn fill_reach(tree: &Tree, strategy: &Strategy, reach: &mut [f64]) {
    let width = tree.players + 1;
    reach[..width].fill(1.0);
    let mut pass = |from: usize, to: usize, who: usize, chance: f64| {
        reach.copy_within(from * width..(from + 1) * width, to * width);
        reach[to * width + who] *= chance;
    };
    for (id, node) in tree.nodes.iter().enumerate() {
        match node {
            Node::End(_) => {}
            Node::Chance(next) => next
                .iter()
                .for_each(|&(chance, child)| pass(id, child, tree.players, chance)),
            Node::Choice { set, next } => {
                let set = &tree.sets[*set];
                next.iter()
                    .zip(strategy.of(set))
                    .for_each(|(&child, &p)| pass(id, child, set.player, p));
            }
        }
    }
}

/// Dos fins para o começo: os filhos sempre vêm depois do pai.
pub(crate) fn fill_values(tree: &Tree, strategy: &Strategy, values: &mut [f64]) {
    let players = tree.players;
    for (id, node) in tree.nodes.iter().enumerate().rev() {
        let mut value = [0.0; 9];
        let mut add = |child: usize, p: f64| {
            for (sum, v) in value
                .iter_mut()
                .zip(&values[child * players..(child + 1) * players])
            {
                *sum += p * v;
            }
        };
        match node {
            Node::End(at) => value[..players].copy_from_slice(&tree.results[*at..at + players]),
            Node::Chance(next) => next.iter().for_each(|&(chance, child)| add(child, chance)),
            Node::Choice { set, next } => {
                next.iter()
                    .zip(strategy.of(&tree.sets[*set]))
                    .for_each(|(&child, &p)| add(child, p));
            }
        }
        values[id * players..(id + 1) * players].copy_from_slice(&value[..players]);
    }
}
