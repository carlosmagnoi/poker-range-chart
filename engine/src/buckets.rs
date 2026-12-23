//! Agrupa as mãos depois do flop por força, para que o pós-flop caiba na memória.
//!
//! - **Força:** em média, que fração das mãos possíveis a mão vence no river, contando metade dos empates.
//! - **Potencial:** quanto essa fração varia conforme as cartas que faltam. Separa um draw de um par médio.
//!
//! Tudo é contado em todos os bordos, sem sorteio. Os limites dos grupos são quantis: cada grupo tem
//! quase a mesma quantidade de mãos. As cartas do adversário que a própria mão bloqueia não são
//! descontadas da força, só do resultado final do pote.

use std::collections::HashMap;

use crate::cards::{Card, CardSet};
use crate::evaluator::evaluate;
use crate::hands::{COMBOS, Combo};

/// Todos os bordos de um tamanho, reduzidos aos que diferem além da troca de naipes.
pub struct Boards {
    /// Um bordo de cada tipo e quantos bordos reais ele representa.
    pub kinds: Vec<(CardSet, u32)>,
    /// Para cada bordo real: tipo e troca de naipes que leva a ele.
    location: Vec<(u32, u8)>,
}

fn orders() -> Vec<[u8; 4]> {
    let all = (0..256u32).map(|n| [n & 3, n >> 2 & 3, n >> 4 & 3, n >> 6].map(|suit| suit as u8));
    all.filter(|order| (0..4).all(|suit| order.contains(&suit)))
        .collect()
}

fn choose(n: u64, k: u64) -> u64 {
    (0..k).fold(1, |total, i| total * n.saturating_sub(i) / (i + 1))
}

/// Posição de um conjunto entre todos os do mesmo tamanho.
struct Ranking([[u32; 6]; 52]);

impl Ranking {
    fn new() -> Self {
        let mut table = [[0; 6]; 52];
        for (n, row) in table.iter_mut().enumerate() {
            row.iter_mut()
                .enumerate()
                .for_each(|(k, cell)| *cell = choose(n as u64, k as u64) as u32);
        }
        Ranking(table)
    }

    fn of(&self, set: CardSet) -> usize {
        set.positions()
            .enumerate()
            .map(|(i, card)| self.0[card][i + 1] as usize)
            .sum()
    }
}

impl Boards {
    fn new(size: usize, ranking: &Ranking, orders: &[[u8; 4]]) -> Self {
        fn add(size: usize, from: u8, set: CardSet, found: &mut Vec<CardSet>) {
            if size == 0 {
                return found.push(set);
            }
            for card in from..52 {
                add(
                    size - 1,
                    card + 1,
                    set.with(Card::from_index(card).unwrap()),
                    found,
                );
            }
        }
        let mut sets = Vec::new();
        add(size, 0, CardSet::default(), &mut sets);
        let mut ids = HashMap::new();
        let mut boards = Boards {
            kinds: vec![],
            location: vec![(0, 0); sets.len()],
        };
        for set in sets {
            let swapped = orders
                .iter()
                .enumerate()
                .map(|(i, &order)| (set.with_suits(order), i as u8));
            let (kind, order) = swapped.min().expect("24 trocas");
            let id = *ids.entry(kind).or_insert_with(|| {
                boards.kinds.push((kind, 0));
                boards.kinds.len() - 1
            });
            boards.kinds[id].1 += 1;
            boards.location[ranking.of(set)] = (id as u32, order);
        }
        boards
    }
}

/// Quantos grupos em cada rua. No river não há potencial.
#[derive(Clone, Copy, Debug)]
pub struct Detail {
    pub strength: usize,
    pub potential: usize,
    pub river: usize,
}

impl Detail {
    /// Grupos no flop, no turn e no river.
    pub fn counts(self) -> [usize; 3] {
        let early = self.strength * self.potential;
        [early, early, self.river]
    }
}

pub struct Buckets {
    ranking: Ranking,
    /// Combinação depois de cada troca de naipes.
    swapped: Vec<[u16; COMBOS]>,
    boards: [Boards; 3],
    /// Grupo de cada combinação em cada tipo de bordo.
    groups: [Vec<u8>; 3],
    pub detail: Detail,
}

/// Força e força ao quadrado, em média sobre o que falta sair. Escala de 0 a 1.
type Pair = (f32, f32);
const NONE: Pair = (-1.0, 0.0);

/// Reparte o trabalho por linhas da tabela.
fn fill<T: Copy + Send>(kinds: usize, empty: T, row: impl Fn(usize, &mut [T]) + Sync) -> Vec<T> {
    let mut table = vec![empty; kinds * COMBOS];
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get());
    let block = kinds.div_ceil(threads);
    std::thread::scope(|scope| {
        for (i, rows) in table.chunks_mut(block * COMBOS).enumerate() {
            let row = &row;
            scope.spawn(move || {
                rows.chunks_mut(COMBOS)
                    .enumerate()
                    .for_each(|(j, cells)| row(i * block + j, cells));
            });
        }
    });
    table
}

/// Fração das 1.081 mãos possíveis que cada uma vence, com metade dos empates.
fn river_row(board: CardSet, combos: &[Combo], cells: &mut [Pair]) {
    let mut order: Vec<_> = combos
        .iter()
        .enumerate()
        .filter(|(_, combo)| !combo.conflicts(board))
        .map(|(i, combo)| (evaluate(board.union(combo.card_set())), i))
        .collect();
    order.sort_unstable();
    let total = order.len() as f32;
    let mut below = 0;
    for tied in order.chunk_by(|a, b| a.0 == b.0) {
        let share = (below as f32 + tied.len() as f32 / 2.0) / total;
        tied.iter().for_each(|&(_, i)| cells[i] = (share, share * share));
        below += tied.len();
    }
}

/// Limites que repartem os valores em `parts` grupos de peso igual.
fn cuts(values: &mut [(f32, u32)], parts: usize) -> Vec<f32> {
    values.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
    let total: u64 = values.iter().map(|&(_, weight)| weight as u64).sum();
    let (mut sum, mut limits) = (0, Vec::new());
    for &(value, weight) in values.iter() {
        while limits.len() + 1 < parts && sum * parts as u64 >= total * (limits.len() as u64 + 1) {
            limits.push(value);
        }
        sum += weight as u64;
    }
    limits
}

/// Primeiro separa por força e depois, dentro de cada grupo, por potencial.
fn group(kinds: &[(CardSet, u32)], table: &[Pair], strength: usize, potential: usize) -> Vec<u8> {
    // Uma parte dos tipos de bordo basta para achar os limites.
    let step = (kinds.len() / 1755).max(1);
    let sample = || {
        let rows = table.chunks(COMBOS).zip(kinds).step_by(step);
        rows.flat_map(|(cells, &(_, weight))| cells.iter().map(move |&cell| (cell, weight)))
            .filter(|(cell, _)| *cell != NONE)
    };
    let spread = |(mean, square): Pair| square - mean * mean;
    let limits = cuts(
        &mut sample()
            .map(|((mean, _), weight)| (mean, weight))
            .collect::<Vec<_>>(),
        strength,
    );
    let level = |(mean, _): Pair| limits.partition_point(|&limit| limit <= mean);
    let mut spreads = vec![Vec::new(); strength];
    if potential > 1 {
        sample().for_each(|(cell, weight)| spreads[level(cell)].push((spread(cell), weight)));
    }
    let inner: Vec<Vec<f32>> = spreads.iter_mut().map(|values| cuts(values, potential)).collect();
    let of = |&cell: &Pair| {
        if cell == NONE {
            return u8::MAX;
        }
        let level = level(cell);
        (level * potential + inner[level].partition_point(|&limit| limit <= spread(cell))) as u8
    };
    table.iter().map(of).collect()
}

impl Buckets {
    /// Leva alguns segundos e cerca de 1,5 GB enquanto calcula.
    pub fn new(detail: Detail) -> Self {
        assert!(detail.counts().iter().all(|&count| (1..255).contains(&count)));
        let (ranking, orders) = (Ranking::new(), orders());
        let combos: Vec<Combo> = Combo::all().collect();
        let swapped: Vec<[u16; COMBOS]> = orders
            .iter()
            .map(|order| {
                let swap = |card: Card| Card::new(card.rank(), order[card.suit() as usize]);
                std::array::from_fn(|i| {
                    let [a, b] = combos[i].cards().map(swap);
                    Combo::new(a, b).expect("cartas diferentes").index() as u16
                })
            })
            .collect();
        let boards = [3, 4, 5].map(|size| Boards::new(size, &ranking, &orders));
        let river = fill(boards[2].kinds.len(), NONE, |i, cells| {
            river_row(boards[2].kinds[i].0, &combos, cells)
        });
        // Cada rua é a média da seguinte sobre a próxima carta.
        let average = |kinds: &Boards, next: &Boards, table: &[Pair]| {
            fill(kinds.kinds.len(), NONE, |i, cells| {
                let board = kinds.kinds[i].0;
                let mut sums = [(0.0f32, 0.0f32); COMBOS];
                for card in Card::all().filter(|&card| !board.contains(card)) {
                    let (kind, order) = next.location[ranking.of(board.with(card))];
                    let row = &table[kind as usize * COMBOS..][..COMBOS];
                    for (sum, &at) in sums.iter_mut().zip(&swapped[order as usize]) {
                        // Sem valor quando a carta que saiu está na mão.
                        let (mean, square) = row[at as usize];
                        if mean >= 0.0 {
                            *sum = (sum.0 + mean, sum.1 + square);
                        }
                    }
                }
                let left = (50 - board.len()) as f32;
                for (i, combo) in combos
                    .iter()
                    .enumerate()
                    .filter(|(_, combo)| !combo.conflicts(board))
                {
                    debug_assert!(combo.card_set().len() == 2);
                    cells[i] = (sums[i].0 / left, sums[i].1 / left);
                }
            })
        };
        let turn = average(&boards[1], &boards[2], &river);
        let flop = average(&boards[0], &boards[1], &turn);
        let groups = [
            group(&boards[0].kinds, &flop, detail.strength, detail.potential),
            group(&boards[1].kinds, &turn, detail.strength, detail.potential),
            group(&boards[2].kinds, &river, detail.river, 1),
        ];
        Buckets {
            ranking,
            swapped,
            boards,
            groups,
            detail,
        }
    }

    /// Onde está um bordo de 3, 4 ou 5 cartas.
    pub fn locate(&self, board: CardSet) -> (u32, u8) {
        self.boards[board.len() as usize - 3].location[self.ranking.of(board)]
    }

    /// Grupo de uma combinação. `street` é 0 no flop, 1 no turn e 2 no river.
    pub fn of(&self, street: usize, (kind, order): (u32, u8), combo: usize) -> usize {
        let at = self.swapped[order as usize][combo] as usize;
        self.groups[street][kind as usize * COMBOS + at] as usize
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn set(text: &str) -> CardSet {
        text.split(' ')
            .map(|card| card.parse::<Card>().unwrap())
            .collect()
    }

    fn combo(text: &str) -> usize {
        let cards: Vec<Card> = text.split(' ').map(|card| card.parse().unwrap()).collect();
        Combo::new(cards[0], cards[1]).unwrap().index()
    }

    #[test]
    fn os_bordos_se_reduzem_as_quantidades_conhecidas() {
        let (ranking, orders) = (Ranking::new(), orders());
        for (size, kinds, total) in [(3, 1_755, 22_100), (4, 16_432, 270_725)] {
            let boards = Boards::new(size, &ranking, &orders);
            assert_eq!((boards.kinds.len(), boards.location.len()), (kinds, total));
            assert_eq!(
                boards
                    .kinds
                    .iter()
                    .map(|&(_, count)| count as usize)
                    .sum::<usize>(),
                total
            );
        }
    }

    #[test]
    fn a_forca_no_river_conta_vitorias_e_empates() {
        let combos: Vec<Combo> = Combo::all().collect();
        let mut cells = vec![NONE; COMBOS];
        // Royal flush no bordo: todos empatam.
        river_row(set("As Ks Qs Js Ts"), &combos, &mut cells);
        assert!(
            cells
                .iter()
                .filter(|cell| **cell != NONE)
                .all(|cell| (cell.0 - 0.5).abs() < 1e-6)
        );
        // Quadra de ases é imbatível aqui, e só essa combinação a tem.
        river_row(set("As Ah Kd 7c 2s"), &combos, &mut cells);
        assert!((cells[combo("Ad Ac")].0 - 1080.5 / 1081.0).abs() < 1e-6);
        assert!(cells[combo("As Ad")] == NONE, "a carta está no bordo");
    }

    #[test]
    fn os_grupos_separam_forca_e_potencial_e_ignoram_os_naipes() {
        let detail = Detail {
            strength: 10,
            potential: 3,
            river: 20,
        };
        let buckets = Buckets::new(detail);
        let of = |board: &str, hand: &str| {
            let board = set(board);
            buckets.of(board.len() as usize - 3, buckets.locate(board), combo(hand))
        };
        assert_eq!(buckets.boards[2].kinds.len(), 134_459);
        let flop = "Ks 7s 2h";
        // Trinca acima de par médio, que fica acima de carta alta.
        assert_eq!(of(flop, "Kd Kc") / 3, 9);
        assert!(of(flop, "Kd Kc") > of(flop, "7d 6d") && of(flop, "7d 6d") > of(flop, "4c 3d"));
        // O flush draw varia mais que um par de força parecida.
        let (draw, pair) = (of(flop, "6s 5s"), of(flop, "3c 3d"));
        assert_eq!(draw % 3, 2, "{draw} {pair}");
        assert!(pair % 3 < 2, "{draw} {pair}");
        assert_eq!(of(flop, "6s 5s"), of("Kc 7c 2d", "6c 5c"));
        assert_eq!(of("Ks 7s 2h 9d", "As Qs"), of("9c Kh 2d 7h", "Ah Qh"));
        assert_eq!(of("As Ah Kd 7c 2s", "Ad Ac"), 19);
        // Cada grupo de força tem perto de um décimo das mãos.
        let mut count = vec![0u64; 30];
        for (cells, (_, weight)) in buckets.groups[0].chunks(COMBOS).zip(&buckets.boards[0].kinds) {
            cells
                .iter()
                .filter(|&&group| group != u8::MAX)
                .for_each(|&g| count[g as usize] += *weight as u64);
        }
        let total: u64 = count.iter().sum();
        assert_eq!(total, 22_100 * 1_176);
        assert!(
            count
                .iter()
                .all(|&n| (n as f64 / total as f64 * 30.0 - 1.0).abs() < 0.05),
            "{count:?}"
        );
    }
}
