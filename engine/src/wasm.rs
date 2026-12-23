//! Interface com o app. Só números inteiros: o lado TypeScript fica em `src/engine/bindings.ts`.

use crate::hands::HandClass;
use crate::runouts::final_hands;
use std::sync::atomic::{AtomicU32, Ordering};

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
