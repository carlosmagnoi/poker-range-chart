//! O que cada mão inicial forma quando o bordo chega ao river.

use crate::cards::{Card, CardSet};
use crate::evaluator::{CATEGORIES, evaluate};
use crate::hands::HandClass;

/// Bordos possíveis para quem conhece só as próprias cartas: C(50, 5).
pub const BOARDS: u32 = 2_118_760;

/// Quantos dos bordos terminam em cada categoria. Contagem exata, sem sorteio.
/// Uma combinação basta: as outras da classe só trocam os naipes de nome.
pub fn final_hands(class: HandClass) -> [u32; CATEGORIES] {
    let hand: CardSet = class
        .combos()
        .next()
        .into_iter()
        .flat_map(|combo| combo.cards())
        .collect();
    let deck: Vec<Card> = Card::all().filter(|&card| !hand.contains(card)).collect();
    let mut counts = [0; CATEGORIES];
    for a in 4..deck.len() {
        for b in 3..a {
            for c in 2..b {
                let flop = hand.with(deck[a]).with(deck[b]).with(deck[c]);
                for d in 1..c {
                    let turn = flop.with(deck[d]);
                    for &river in &deck[..d] {
                        counts[evaluate(turn.with(river)).category() as usize] += 1;
                    }
                }
            }
        }
    }
    counts
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn as_169_classes_somadas_reproduzem_todas_as_maos_de_7_cartas() {
        let classes: Vec<_> = HandClass::all().collect();
        let mut total = [0u64; CATEGORIES];
        std::thread::scope(|scope| {
            let tasks: Vec<_> = classes
                .chunks(22)
                .map(|part| {
                    scope.spawn(move || {
                        part.iter()
                            .map(|&class| (class, final_hands(class)))
                            .collect::<Vec<_>>()
                    })
                })
                .collect();
            for (class, counts) in tasks.into_iter().flat_map(|task| task.join().unwrap()) {
                assert_eq!(counts.iter().sum::<u32>(), BOARDS);
                let combos = class.combos().count() as u64;
                total
                    .iter_mut()
                    .zip(counts)
                    .for_each(|(sum, n)| *sum += n as u64 * combos);
            }
        });
        // Cada mão de 7 cartas aparece uma vez para cada par de cartas próprias: C(7, 2) = 21.
        let seven = [
            23294460u64,
            58627800,
            31433400,
            6461620,
            6180020,
            4047644,
            3473184,
            224848,
            41584,
        ];
        assert_eq!(total, seven.map(|n| n * 21));
    }
}
