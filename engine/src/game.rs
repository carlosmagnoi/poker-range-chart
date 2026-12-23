//! Jogos em forma extensiva: a árvore de decisões que o CFR resolve.

use std::collections::HashMap;

/// O que acontece em um ponto do jogo.
pub enum Step<S> {
    /// Fim: o resultado de cada jogador.
    End(Vec<f64>),
    /// Sorteio: probabilidade e continuação de cada caso.
    Chance(Vec<(f64, S)>),
    /// Escolha de um jogador. `view` descreve tudo o que ele sabe: pontos com a mesma
    /// descrição são indistinguíveis para ele e recebem a mesma estratégia.
    Choice {
        player: usize,
        view: String,
        next: Vec<S>,
    },
}

pub trait Game {
    type State;
    fn players(&self) -> usize;
    fn start(&self) -> Self::State;
    fn step(&self, state: &Self::State) -> Step<Self::State>;
}

pub(crate) enum Node {
    /// Posição do resultado em `results`.
    End(usize),
    Chance(Vec<(f64, usize)>),
    Choice {
        set: usize,
        next: Vec<usize>,
    },
}

/// Conjunto de informação: os pontos que um jogador não consegue distinguir.
pub struct InfoSet {
    pub view: String,
    pub player: usize,
    pub actions: usize,
    /// Onde começam as ações deste conjunto nos vetores de estratégia.
    pub at: usize,
    pub(crate) nodes: Vec<usize>,
}

/// Árvore completa. Cada nó vem antes dos seus filhos.
pub struct Tree {
    pub(crate) players: usize,
    pub(crate) nodes: Vec<Node>,
    pub(crate) results: Vec<f64>,
    pub sets: Vec<InfoSet>,
    /// Total de ações, somando todos os conjuntos.
    pub actions: usize,
}

impl Tree {
    pub fn build<G: Game>(game: &G) -> Self {
        let mut tree = Tree {
            players: game.players(),
            nodes: vec![],
            results: vec![],
            sets: vec![],
            actions: 0,
        };
        tree.add(game, &game.start(), &mut HashMap::new());
        tree
    }

    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    fn add<G: Game>(&mut self, game: &G, state: &G::State, known: &mut HashMap<String, usize>) -> usize {
        let id = self.nodes.len();
        match game.step(state) {
            Step::End(result) => {
                assert_eq!(result.len(), self.players, "um resultado por jogador");
                self.nodes.push(Node::End(self.results.len()));
                self.results.extend(result);
            }
            Step::Chance(cases) => {
                let total: f64 = cases.iter().map(|(chance, _)| chance).sum();
                assert!((total - 1.0).abs() < 1e-9, "as probabilidades somam {total}");
                self.nodes.push(Node::Chance(vec![]));
                let next = cases
                    .iter()
                    .map(|(chance, state)| (*chance, self.add(game, state, known)))
                    .collect();
                self.nodes[id] = Node::Chance(next);
            }
            Step::Choice { player, view, next } => {
                let set = *known.entry(view).or_insert_with_key(|view| {
                    let set = InfoSet {
                        view: view.clone(),
                        player,
                        actions: next.len(),
                        at: self.actions,
                        nodes: vec![],
                    };
                    self.actions += next.len();
                    self.sets.push(set);
                    self.sets.len() - 1
                });
                assert_eq!(
                    (self.sets[set].player, self.sets[set].actions),
                    (player, next.len()),
                    "visões conflitantes"
                );
                self.sets[set].nodes.push(id);
                self.nodes.push(Node::Choice { set, next: vec![] });
                let next = next.iter().map(|state| self.add(game, state, known)).collect();
                self.nodes[id] = Node::Choice { set, next };
            }
        }
        id
    }
}

/// Probabilidade de cada ação em cada conjunto, na ordem de `InfoSet::at`.
#[derive(Clone, PartialEq, Debug)]
pub struct Strategy(pub Vec<f64>);

impl Strategy {
    pub fn uniform(tree: &Tree) -> Self {
        Strategy(
            tree.sets
                .iter()
                .flat_map(|set| vec![1.0 / set.actions as f64; set.actions])
                .collect(),
        )
    }

    pub fn of(&self, set: &InfoSet) -> &[f64] {
        &self.0[set.at..set.at + set.actions]
    }
}
