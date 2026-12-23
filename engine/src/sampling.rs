//! Equity por sorteio, para potes com vários oponentes, onde a contagem exata não é viável.

use crate::cards::{Card, CardSet};
use crate::equity::{ClassWeights, Equity};
use crate::evaluator::evaluate;
use crate::hands::{COMBOS, Combo, HandClass};
use crate::random::Random;

/// Cartas tão disputadas que quase nenhum sorteio serve: desiste depois deste múltiplo.
const MAX_ATTEMPTS: u32 = 100;
/// Com menos sorteios aproveitados, a margem de erro deixaria de ser confiável.
const MIN_DEALS: u32 = 1000;

/// Sorteia combinações na proporção do peso, em tempo constante (método de Walker).
struct RangeSampler {
    combos: Vec<CardSet>,
    slots: Vec<(f64, usize)>,
}

impl RangeSampler {
    fn new(range: &ClassWeights) -> Option<Self> {
        let weighted: Vec<_> = Combo::all()
            .map(|combo| (combo.card_set(), range[combo.class().index()]))
            .filter(|&(_, weight)| weight > 0.0)
            .collect();
        debug_assert!(weighted.len() <= COMBOS);
        let total: f64 = weighted.iter().map(|(_, weight)| weight).sum();
        let mut left: Vec<f64> = weighted
            .iter()
            .map(|(_, weight)| weight * weighted.len() as f64 / total)
            .collect();
        let mut slots: Vec<_> = (0..left.len()).map(|i| (1.0, i)).collect();
        let (mut small, mut large): (Vec<_>, Vec<_>) = (0..left.len()).partition(|&i| left[i] < 1.0);
        while let (Some(&from), Some(to)) = (large.last(), small.pop()) {
            slots[to] = (left[to], from);
            left[from] -= 1.0 - left[to];
            if left[from] < 1.0 {
                large.pop();
                small.push(from);
            }
        }
        (!weighted.is_empty()).then(|| RangeSampler {
            combos: weighted.into_iter().map(|(set, _)| set).collect(),
            slots,
        })
    }

    fn sample(&self, random: &mut Random) -> CardSet {
        let slot = random.below(self.slots.len() as u32) as usize;
        let (keep, other) = self.slots[slot];
        self.combos[if random.fraction() < keep { slot } else { other }]
    }
}

/// Uma mão contra vários oponentes, cada um com seu range. A distribuição respeita as cartas de todos.
/// `None` quando os ranges não cabem no mesmo baralho, ou cabem tão raramente que não dá para estimar.
pub fn against_ranges(hand: HandClass, opponents: &[&ClassWeights], deals: u32, seed: u64) -> Option<Equity> {
    assert!((1..=8).contains(&opponents.len()), "de 1 a 8 oponentes");
    let samplers = opponents
        .iter()
        .map(|range| RangeSampler::new(range))
        .collect::<Option<Vec<_>>>()?;
    // Trocar os naipes leva qualquer combinação da classe à primeira.
    let hero = hand.combos().next()?.card_set();
    let mut random = Random::new(seed);
    let (mut valid, mut wins, mut ties) = (0u32, 0u32, 0u32);
    let (mut sum, mut squares) = (0.0, 0.0);

    'deal: for _ in 0..deals.saturating_mul(MAX_ATTEMPTS) {
        if valid == deals {
            break;
        }
        // Uma carta repetida descarta o sorteio inteiro. Trocar só a última mão distorceria os pesos.
        let mut used = hero;
        let mut villains = [CardSet::default(); 8];
        for (villain, sampler) in villains.iter_mut().zip(&samplers) {
            *villain = sampler.sample(&mut random);
            if used.overlaps(*villain) {
                continue 'deal;
            }
            used = used.union(*villain);
        }
        let mut board = CardSet::default();
        while board.len() < 5 {
            let card = Card::from_index(random.below(52) as u8)?;
            if !used.contains(card) {
                board = board.with(card);
            }
        }
        valid += 1;
        let ours = evaluate(board.union(hero));
        let mut sharing = 1;
        for &villain in &villains[..samplers.len()] {
            let theirs = evaluate(board.union(villain));
            if theirs > ours {
                continue 'deal;
            }
            sharing += (theirs == ours) as u32;
        }
        if sharing == 1 {
            wins += 1;
        } else {
            ties += 1;
        }
        let share = 1.0 / sharing as f64;
        sum += share;
        squares += share * share;
    }

    if valid < MIN_DEALS.min(deals) {
        return None;
    }
    let n = valid as f64;
    let share = sum / n;
    // Nunca zero: sem nenhuma derrota observada, ainda existe incerteza.
    let variance = (squares / n - share * share).max(1.0 / n);
    Some(Equity {
        win: wins as f64 / n,
        tie: ties as f64 / n,
        share,
        error: (variance / n).sqrt(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::equity::{class_vs_range, tests::class};
    use crate::hands::CLASSES;

    fn only(hands: &[(&str, f64)]) -> ClassWeights {
        let mut range = [0.0; CLASSES];
        hands
            .iter()
            .for_each(|&(hand, weight)| range[class(hand).index()] = weight);
        range
    }

    #[test]
    fn contra_um_oponente_o_sorteio_concorda_com_o_exato() {
        let mixed = only(&[
            ("AA", 1.0),
            ("AKs", 0.5),
            ("76s", 0.25),
            ("QJo", 0.1),
            ("22", 1.0),
        ]);
        let any = [1.0; CLASSES];
        let mut squares = 0.0;
        let mut count = 0;
        for (i, hand) in HandClass::all().enumerate() {
            for range in [&mixed, &any] {
                let exact = class_vs_range(hand, range).unwrap();
                let sampled = against_ranges(hand, &[range], 100_000, i as u64).unwrap();
                let distance = (sampled.share - exact.share) / sampled.error;
                assert!(distance.abs() < 5.0, "{hand:?}: {sampled:?} {exact:?}");
                assert!((sampled.tie - exact.tie).abs() < 0.01);
                squares += distance * distance;
                count += 1;
            }
        }
        // Se o erro informado está certo, a média dos desvios ao quadrado fica perto de 1.
        assert!(
            (0.75..1.25).contains(&(squares / count as f64)),
            "{}",
            squares / count as f64
        );
    }

    #[test]
    fn com_varios_oponentes_cada_um_recebe_a_sua_parte() {
        // Quatro mãos disputam o pote: as partes de todas somam um.
        let names = ["AA", "KQs", "87o", "55"];
        let ranges = names.map(|name| only(&[(name, 1.0)]));
        let (mut total, mut variance) = (0.0, 0.0);
        for (i, name) in names.iter().enumerate() {
            let others: Vec<_> = (0..4).filter(|&j| j != i).map(|j| &ranges[j]).collect();
            let equity = against_ranges(class(name), &others, 400_000, i as u64).unwrap();
            total += equity.share;
            variance += equity.error * equity.error;
        }
        assert!((total - 1.0f64).abs() < 4.0 * f64::sqrt(variance), "{total}");
    }

    #[test]
    fn nove_maos_iguais_em_media_dividem_por_nove() {
        let any = [1.0; CLASSES];
        let (mut total, mut variance) = (0.0, 0.0);
        for hand in HandClass::all() {
            let weight = hand.combos().count() as f64 / COMBOS as f64;
            let equity = against_ranges(hand, &[&any; 8], 8_000, hand.index() as u64).unwrap();
            total += weight * equity.share;
            variance += (weight * equity.error).powi(2);
        }
        assert!((total - 1.0 / 9.0).abs() < 4.0 * f64::sqrt(variance), "{total}");
    }

    #[test]
    fn repete_o_resultado_e_reconhece_o_impossivel() {
        let aces = only(&[("AA", 1.0)]);
        let run = |seed| against_ranges(class("KK"), &[&aces, &aces], 20_000, seed);
        assert_eq!(run(7), run(7));
        assert_ne!(run(7), run(8));
        // Só há quatro ases.
        assert_eq!(against_ranges(class("AA"), &[&aces, &aces], 5_000, 1), None);
        assert_eq!(against_ranges(class("AA"), &[&[0.0; CLASSES]], 5_000, 1), None);
    }
}
