//! Motor do Poker Range Chart. Sem dependências externas.
//!
//! O mesmo código roda offline e dentro do app, compilado para WebAssembly (`wasm.rs`).

pub mod best_response;
pub mod betting;
pub mod buckets;
pub mod cards;
pub mod cfr;
pub mod deviation;
pub mod equity;
pub mod evaluator;
pub mod game;
pub mod hands;
pub mod kuhn;
pub mod mccfr;
pub mod multiway;
pub mod preflop;
pub mod public;
pub mod random;
pub mod runouts;
pub mod sampling;
pub mod table;
pub mod toy_games;
mod wasm;
