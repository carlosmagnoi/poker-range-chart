//! Interface com o app. Só números inteiros: o lado TypeScript fica em `src/engine/bindings.ts`.

use crate::equity::class_vs_range;
use crate::hands::{CLASSES, HandClass};
use crate::runouts::final_hands;
use crate::sampling::against_ranges;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};

/// Área lida pelo app depois de cada chamada. Cabe o maior resultado: 12 combinações de duas cartas.
static OUTPUT: [AtomicU32; 24] = [const { AtomicU32::new(0) }; 24];

/// Copia o resultado e devolve quantos números escreveu.
fn write(values: impl IntoIterator<Item = u32>) -> u32 {
    values
        .into_iter()
        .zip(&OUTPUT)
        .map(|(value, slot)| slot.store(value, Ordering::Relaxed))
        .count() as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u32 {
    OUTPUT.as_ptr().cast()
}

/// Cartas de cada combinação da classe, duas a duas. Zero números para uma classe inexistente.
#[unsafe(no_mangle)]
pub extern "C" fn class_combos(class: u32) -> u32 {
    let combos = HandClass::from_index(class as usize)
        .into_iter()
        .flat_map(HandClass::combos);
    write(
        combos
            .flat_map(|combo| combo.cards())
            .map(|card| card.index() as u32),
    )
}

/// Bordos que terminam em cada categoria, da carta alta ao straight flush.
#[unsafe(no_mangle)]
pub extern "C" fn class_final_hands(class: u32) -> u32 {
    HandClass::from_index(class as usize).map_or(0, |class| write(final_hands(class)))
}

/// Peso de cada classe no range dos oponentes, escrito pelo app como `f64` antes de `class_equity`.
static WEIGHTS: [AtomicU64; CLASSES] = [const { AtomicU64::new(0) }; CLASSES];
/// Vitória, empate, parte do pote e erro padrão, como `f64`.
static EQUITY: [AtomicU64; 4] = [const { AtomicU64::new(0) }; 4];

#[unsafe(no_mangle)]
pub extern "C" fn weights() -> *mut u64 {
    WEIGHTS.as_ptr().cast_mut().cast()
}

#[unsafe(no_mangle)]
pub extern "C" fn equity() -> *const u64 {
    EQUITY.as_ptr().cast()
}

/// Equity contra 1 a 8 oponentes com o mesmo range: exata contra um, por sorteio contra mais.
/// Devolve 1 se calculou e 0 se a situação é impossível ou inválida.
#[unsafe(no_mangle)]
pub extern "C" fn class_equity(class: u32, opponents: u32, deals: u32) -> u32 {
    let range = std::array::from_fn(|i| f64::from_bits(WEIGHTS[i].load(Ordering::Relaxed)));
    let result = HandClass::from_index(class as usize).and_then(|hand| match opponents {
        1 => class_vs_range(hand, &range),
        2..=8 => against_ranges(hand, &vec![&range; opponents as usize], deals, class as u64),
        _ => None,
    });
    let Some(equity) = result else { return 0 };
    for (slot, value) in EQUITY
        .iter()
        .zip([equity.win, equity.tie, equity.share, equity.error])
    {
        slot.store(value.to_bits(), Ordering::Relaxed);
    }
    1
}
