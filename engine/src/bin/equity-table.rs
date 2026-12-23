//! Recalcula `data/equity-169.bin`. Uso, dentro de `engine/`: cargo run --release --bin equity-table

fn main() -> std::io::Result<()> {
    std::fs::write("data/equity-169.bin", poker_engine::equity::build_table())
}
