//! Equity exata entre duas classes de mão, considerando todas as combinações e todos os bordos.
//!
//! Os resultados ficam em `data/equity-169.bin`, gerados por `src/bin/equity-table.rs`.

use crate::cards::{Card, CardSet};
use crate::evaluator::{Strength, evaluate};
use crate::hands::{CLASSES, Combo, HandClass};

/// Bordos possíveis com duas mãos conhecidas: C(48, 5).
pub const BOARDS: u64 = 1_712_304;

/// Um par de classes com a primeira antes ou igual à segunda: vitórias da primeira e empates, em u32.
const PAIRS: usize = CLASSES * (CLASSES + 1) / 2;
pub const TABLE_BYTES: usize = PAIRS * 8;
static TABLE: &[u8; TABLE_BYTES] = include_bytes!("../data/equity-169.bin");

/// Peso de cada classe em um range, de 0 a 1. Vale para todas as combinações dela.
pub type ClassWeights = [f64; CLASSES];

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Equity {
    /// Parte das vezes em que ganha sozinho.
    pub win: f64,
    /// Parte das vezes em que divide o pote.
    pub tie: f64,
    /// Parte do pote que lhe cabe, em média.
    pub share: f64,
    /// Erro padrão de `share`. Zero quando o cálculo é exato.
    pub error: f64,
}

/// Vitórias, empates e total, somados sobre combinações compatíveis e bordos.
#[derive(Clone, Copy, PartialEq, Eq, Default, Debug)]
pub struct Tally {
    pub win: u64,
    pub tie: u64,
    pub total: u64,
}

fn read(at: usize) -> u64 {
    u32::from_le_bytes([TABLE[at], TABLE[at + 1], TABLE[at + 2], TABLE[at + 3]]) as u64
}

/// Quantos pares de combinações das duas classes não repetem carta.
fn compatible(a: HandClass, b: HandClass) -> u64 {
    a.combos()
        .map(|x| b.combos().filter(|y| !y.conflicts(x.card_set())).count() as u64)
        .sum()
}

pub fn class_vs_class(a: HandClass, b: HandClass) -> Tally {
    let (low, high) = (a.min(b).index(), a.max(b).index());
    let at = (low * CLASSES - low * (low + 1) / 2 + high) * 8;
    let (first, tie, total) = (read(at), read(at + 4), compatible(a, b) * BOARDS);
    Tally {
        win: if a <= b { first } else { total - first - tie },
        tie,
        total,
    }
}

/// Uma mão contra um range. `None` quando nenhuma mão do range é possível.
pub fn class_vs_range(hand: HandClass, range: &ClassWeights) -> Option<Equity> {
    let (mut win, mut tie, mut total) = (0.0, 0.0, 0.0);
    for (class, &weight) in HandClass::all().zip(range).filter(|&(_, &weight)| weight > 0.0) {
        let tally = class_vs_class(hand, class);
        win += weight * tally.win as f64;
        tie += weight * tally.tie as f64;
        total += weight * tally.total as f64;
    }
    (total > 0.0).then(|| Equity {
        win: win / total,
        tie: tie / total,
        share: (win + tie / 2.0) / total,
        error: 0.0,
    })
}

type Counts = Vec<[u32; CLASSES]>;

/// Bordos que só diferem pela troca de naipes dão o mesmo resultado por classe.
/// Devolve um de cada grupo e o tamanho do grupo.
fn distinct_boards() -> Vec<(CardSet, u32)> {
    let mut orders = Vec::new();
    for code in 0..256u32 {
        let order = [0, 2, 4, 6].map(|shift| (code >> shift & 3) as u8);
        if (0..4).all(|suit| order.contains(&suit)) {
            orders.push(order);
        }
    }
    let below = |limit: Card| Card::all().take_while(move |&card| card < limit);
    let mut boards = Vec::new();
    for a in Card::all() {
        for b in below(a) {
            for c in below(b) {
                for d in below(c) {
                    for e in below(d) {
                        let board: CardSet = [a, b, c, d, e].into_iter().collect();
                        let swapped = orders.iter().map(|&order| board.with_suits(order));
                        let (mut first, mut same) = (true, 0);
                        for other in swapped {
                            first &= other >= board;
                            same += (other == board) as u32;
                        }
                        if first {
                            boards.push((board, 24 / same));
                        }
                    }
                }
            }
        }
    }
    boards
}

/// Mãos mais fracas (ou de força até igual) já vistas, no total e por carta que contêm.
struct Seen {
    all: [u32; CLASSES],
    with: Vec<[u32; CLASSES]>,
}

impl Seen {
    fn add(&mut self, combo: Combo, class: usize) {
        self.all[class] += 1;
        for card in combo.cards() {
            self.with[card.index() as usize][class] += 1;
        }
    }

    /// Soma em `row` as mãos já vistas que não repetem nenhuma das duas cartas, vezes `times`.
    fn add_to(&self, row: &mut [u32; CLASSES], combo: Combo, times: u32) {
        let [x, y] = combo.cards().map(|card| &self.with[card.index() as usize]);
        for class in 0..CLASSES {
            let live = self.all[class].wrapping_sub(x[class]).wrapping_sub(y[class]);
            row[class] = row[class].wrapping_add(live.wrapping_mul(times));
        }
    }
}

/// As contas são feitas módulo 2³²; os totais finais cabem em u32 (no máximo 144 × `BOARDS`).
fn count_board(board: CardSet, times: u32, combos: &[(Combo, usize)], win: &mut Counts, tie: &mut Counts) {
    let mut live: Vec<(Strength, Combo, usize)> = combos
        .iter()
        .filter(|(combo, _)| !combo.conflicts(board))
        .map(|&(combo, class)| (evaluate(board.union(combo.card_set())), combo, class))
        .collect();
    live.sort_unstable_by_key(|&(strength, ..)| strength);

    let mut seen = Seen {
        all: [0; CLASSES],
        with: vec![[0; CLASSES]; 52],
    };
    for equal in live.chunk_by(|a, b| a.0 == b.0) {
        for &(_, combo, class) in equal {
            seen.add_to(&mut win[class], combo, times);
            seen.add_to(&mut tie[class], combo, times.wrapping_neg());
        }
        equal.iter().for_each(|&(_, combo, class)| seen.add(combo, class));
        for &(_, combo, class) in equal {
            seen.add_to(&mut tie[class], combo, times);
            // A própria mão foi somada uma vez e retirada duas, uma por carta.
            tie[class][class] = tie[class][class].wrapping_add(times);
        }
    }
}

/// Calcula a tabela inteira. Leva poucos segundos em quatro núcleos.
pub fn build_table() -> Vec<u8> {
    let combos: Vec<_> = Combo::all().map(|combo| (combo, combo.class().index())).collect();
    let boards = distinct_boards();
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get());
    let empty = || vec![[0u32; CLASSES]; CLASSES];
    let (mut win, mut tie) = (empty(), empty());
    std::thread::scope(|scope| {
        let tasks: Vec<_> = boards
            .chunks(boards.len().div_ceil(threads))
            .map(|part| {
                let combos = &combos;
                scope.spawn(move || {
                    let (mut win, mut tie) = (empty(), empty());
                    part.iter()
                        .for_each(|&(board, times)| count_board(board, times, combos, &mut win, &mut tie));
                    (win, tie)
                })
            })
            .collect();
        for task in tasks {
            let part = task.join().unwrap();
            for (sum, counts) in [(&mut win, part.0), (&mut tie, part.1)] {
                for (total, n) in sum.iter_mut().flatten().zip(counts.into_iter().flatten()) {
                    *total = total.wrapping_add(n);
                }
            }
        }
    });
    let mut bytes = Vec::with_capacity(TABLE_BYTES);
    for a in 0..CLASSES {
        for b in a..CLASSES {
            bytes.extend(win[a][b].to_le_bytes());
            bytes.extend(tie[a][b].to_le_bytes());
        }
    }
    bytes
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub fn class(name: &str) -> HandClass {
        let ranks = "AKQJT98765432";
        let at = |i: usize| ranks.find(name.as_bytes()[i] as char).unwrap();
        let (high, low) = (at(0), at(1));
        HandClass::from_index(if name.ends_with('s') {
            high * 13 + low
        } else {
            low * 13 + high
        })
        .unwrap()
    }

    /// Percorre os bordos um a um, sem nada em comum com o método da tabela.
    fn enumerate(a: HandClass, b: HandClass) -> Tally {
        let mut tally = Tally::default();
        // Trocar os naipes leva qualquer combinação de `a` à primeira: basta ela, com peso.
        let (hero, times) = (a.combos().next().unwrap(), a.combos().count() as u64);
        for villain in b.combos().filter(|combo| !combo.conflicts(hero.card_set())) {
            let used = hero.card_set().union(villain.card_set());
            let deck: Vec<Card> = Card::all().filter(|&card| !used.contains(card)).collect();
            for i in 4..deck.len() {
                for j in 3..i {
                    for k in 2..j {
                        for l in 1..k {
                            for m in 0..l {
                                let board = [i, j, k, l, m]
                                    .map(|at| deck[at])
                                    .into_iter()
                                    .collect::<CardSet>();
                                let ours = evaluate(board.union(hero.card_set()));
                                let theirs = evaluate(board.union(villain.card_set()));
                                tally.win += (ours > theirs) as u64 * times;
                                tally.tie += (ours == theirs) as u64 * times;
                                tally.total += times;
                            }
                        }
                    }
                }
            }
        }
        tally
    }

    #[test]
    fn a_tabela_publicada_e_a_que_o_codigo_calcula() {
        assert!(build_table() == TABLE, "rode: npm run engine:table");
    }

    #[test]
    fn a_tabela_confere_com_a_contagem_bordo_a_bordo() {
        let pairs = [
            ("AA", "KK"),
            ("AKs", "AKs"),
            ("AKs", "AKo"),
            ("AKo", "AKo"),
            ("QQ", "QQ"),
            ("A5s", "55"),
            ("72o", "AA"),
            ("T9s", "98s"),
            ("KQo", "QJs"),
            ("32o", "32s"),
            ("JTo", "22"),
            ("A2o", "K2s"),
        ];
        std::thread::scope(|scope| {
            for (a, b) in pairs {
                scope.spawn(move || {
                    let (a, b) = (class(a), class(b));
                    assert_eq!(class_vs_class(a, b), enumerate(a, b), "{a:?} {b:?}");
                });
            }
        });
    }

    #[test]
    fn os_dois_lados_somam_o_pote_inteiro() {
        for a in HandClass::all() {
            for b in HandClass::all() {
                let (ours, theirs) = (class_vs_class(a, b), class_vs_class(b, a));
                assert_eq!(ours.win + theirs.win + ours.tie, ours.total);
                assert_eq!((ours.tie, ours.total), (theirs.tie, theirs.total));
            }
            let own = class_vs_class(a, a);
            assert_eq!(own.win * 2 + own.tie, own.total);
        }
    }

    #[test]
    fn contra_qualquer_mao_da_os_valores_publicados() {
        // Percentuais conhecidos, com duas casas, contra uma mão aleatória.
        for (hand, expected) in [
            ("AA", 85.20),
            ("KK", 82.40),
            ("AKs", 67.04),
            ("72o", 34.58),
            ("32o", 32.30),
        ] {
            let equity = class_vs_range(class(hand), &[1.0; CLASSES]).unwrap();
            assert!(
                (equity.share * 100.0 - expected).abs() < 0.0051,
                "{hand}: {}",
                equity.share
            );
        }
        // A média de todas as mãos, com seus pesos, é metade do pote.
        let mean: f64 = HandClass::all()
            .map(|hand| hand.combos().count() as f64 * class_vs_range(hand, &[1.0; CLASSES]).unwrap().share)
            .sum();
        assert!((mean / 1326.0 - 0.5).abs() < 1e-12);
    }

    #[test]
    fn range_vazio_nao_tem_equity() {
        assert_eq!(class_vs_range(class("AA"), &[0.0; CLASSES]), None);
    }
}
