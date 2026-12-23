//! Motor do Poker Range Chart. Sem dependências externas.
//!
//! O mesmo código roda offline e dentro do app, compilado para WebAssembly (`wasm.rs`).

pub mod cards;
pub mod equity;
pub mod evaluator;
pub mod hands;
pub mod random;
pub mod runouts;
pub mod sampling;
mod wasm;
