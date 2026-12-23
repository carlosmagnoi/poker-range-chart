//! Jogos em que todas as cartas são dadas no começo e as ações são públicas, como o pôquer.
//!
//! A árvore guarda só as ações. As cartas entram por sorteio, o que torna viáveis mesas com
//! muitos jogadores, onde a árvore completa de `game` não cabe na memória.

use crate::game::{Game, Step, Strategy, Tree};
use crate::random::Random;

pub const MAX_PLAYERS: usize = 9;
pub type Payoffs = [f64; MAX_PLAYERS];

pub enum PublicNode {
    /// Número do fim, na ordem da árvore.
    End(usize),
    Choice {
        spot: usize,
        next: Vec<usize>,
    },
}

/// Um ponto de decisão. Cada mão que o jogador pode ter é um conjunto de informação.
pub struct Spot {
    pub player: usize,
    pub actions: usize,
    /// Onde começam as frequências deste ponto: `at + mão * ações + ação`.
    pub at: usize,
    /// Decisão anterior do mesmo jogador e a ação que ele escolheu.
    pub previous: Option<(usize, usize)>,
    /// Mãos distintas que o jogador pode ter aqui.
    pub hands: usize,
    /// 0 enquanto a mão de cada um não muda. Nas ruas seguintes, `hand` pode devolver outro grupo.
    pub street: usize,
}

/// Cada nó vem antes dos seus filhos.
pub struct PublicTree {
    pub players: usize,
    pub nodes: Vec<PublicNode>,
    pub spots: Vec<Spot>,
    pub ends: usize,
}

impl PublicTree {
    /// `step` devolve o jogador da vez e a continuação de cada ação, ou `None` no fim.
    /// `hands` traz as mãos distintas de cada rua.
    /// Devolve a árvore e a situação em cada final e em cada decisão, na ordem dela.
    pub fn build<S>(
        players: usize,
        hands: &[usize],
        start: S,
        street: impl Fn(&S) -> usize,
        step: impl Fn(&S) -> Option<(usize, Vec<S>)>,
    ) -> (Self, Vec<S>, Vec<S>) {
        fn add<S>(
            tree: &mut PublicTree,
            states: &mut [Vec<S>; 2],
            state: S,
            last: [Option<(usize, usize)>; MAX_PLAYERS],
            hands: &impl Fn(&S) -> (usize, usize),
            step: &impl Fn(&S) -> Option<(usize, Vec<S>)>,
        ) -> usize {
            let id = tree.nodes.len();
            let Some((player, next)) = step(&state) else {
                tree.nodes.push(PublicNode::End(states[0].len()));
                states[0].push(state);
                return id;
            };
            let spot = tree.spots.len();
            let (street, count) = hands(&state);
            tree.spots.push(Spot {
                player,
                actions: next.len(),
                at: tree.size(),
                previous: last[player],
                hands: count,
                street,
            });
            states[1].push(state);
            tree.nodes.push(PublicNode::Choice { spot, next: vec![] });
            let next = next
                .into_iter()
                .enumerate()
                .map(|(action, state)| {
                    let mut last = last;
                    last[player] = Some((spot, action));
                    add(tree, states, state, last, hands, step)
                })
                .collect();
            tree.nodes[id] = PublicNode::Choice { spot, next };
            id
        }
        assert!((2..=MAX_PLAYERS).contains(&players));
        let mut tree = PublicTree {
            players,
            nodes: vec![],
            spots: vec![],
            ends: 0,
        };
        let mut states = [vec![], vec![]];
        let hands = |state: &S| (street(state), hands[street(state)]);
        add(&mut tree, &mut states, start, [None; MAX_PLAYERS], &hands, &step);
        let [ends, choices] = states;
        tree.ends = ends.len();
        (tree, ends, choices)
    }

    /// Total de frequências de uma estratégia.
    pub fn size(&self) -> usize {
        self.spots
            .last()
            .map_or(0, |spot| spot.at + spot.actions * spot.hands)
    }
}

pub trait DealtGame: Sync {
    type Deal;
    fn tree(&self) -> &PublicTree;
    fn deal(&self, random: &mut Random) -> Self::Deal;
    /// Mão do jogador na rua, de 0 a `spot.hands - 1`.
    fn hand(&self, deal: &Self::Deal, player: usize, street: usize) -> usize;
    fn payoffs(&self, deal: &Self::Deal, end: usize) -> Payoffs;
    /// O resultado de um só jogador.
    fn payoff(&self, deal: &Self::Deal, end: usize, player: usize) -> f64 {
        self.payoffs(deal, end)[player]
    }
}

/// Um jogo pequeno, com todas as distribuições listadas, para medir o erro de forma exata.
pub struct Listed<'a, G: DealtGame> {
    pub game: &'a G,
    pub deals: Vec<(f64, G::Deal)>,
}

impl<G: DealtGame> Game for Listed<'_, G> {
    /// Distribuição, se já houve, e nó da árvore pública.
    type State = (Option<usize>, usize);

    fn players(&self) -> usize {
        self.game.tree().players
    }

    fn start(&self) -> Self::State {
        (None, 0)
    }

    fn step(&self, &(deal, node): &Self::State) -> Step<Self::State> {
        let Some(at) = deal else {
            return Step::Chance(
                self.deals
                    .iter()
                    .enumerate()
                    .map(|(i, (p, _))| (*p, (Some(i), 0)))
                    .collect(),
            );
        };
        let (tree, deal) = (self.game.tree(), &self.deals[at].1);
        match &tree.nodes[node] {
            PublicNode::End(end) => Step::End(self.game.payoffs(deal, *end)[..tree.players].to_vec()),
            PublicNode::Choice { spot, next } => {
                let player = tree.spots[*spot].player;
                let view = format!(
                    "{spot}:{}",
                    self.game
                        .hand(deal, tree.spots[*spot].player, tree.spots[*spot].street)
                );
                Step::Choice {
                    player,
                    view,
                    next: next.iter().map(|&child| (Some(at), child)).collect(),
                }
            }
        }
    }
}

/// Passa uma estratégia da árvore pública para a árvore completa do mesmo jogo.
pub fn to_full(public: &PublicTree, full: &Tree, frequencies: &[f64]) -> Strategy {
    let of = |view: &str| {
        let (spot, hand) = view.split_once(':').expect("visão de Listed");
        let (spot, hand): (usize, usize) = (spot.parse().unwrap(), hand.parse().unwrap());
        let spot = &public.spots[spot];
        let at = spot.at + hand * spot.actions;
        frequencies[at..at + spot.actions].to_vec()
    };
    Strategy(full.sets.iter().flat_map(|set| of(&set.view)).collect())
}
