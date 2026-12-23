//! Sorteio determinístico: a mesma semente produz sempre o mesmo resultado.

/// SplitMix64.
pub struct Random(u64);

impl Random {
    pub fn new(seed: u64) -> Self {
        Random(seed)
    }

    pub fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Inteiro de 0 a `limit - 1`.
    pub fn below(&mut self, limit: u32) -> u32 {
        (((self.next_u64() >> 32) * limit as u64) >> 32) as u32
    }

    /// Índice sorteado conforme os pesos, que somam 1.
    pub fn pick(&mut self, weights: &[f64]) -> usize {
        let mut left = self.fraction();
        let chosen = weights.iter().position(|p| {
            left -= p;
            left < 0.0
        });
        // A soma pode ficar um arredondamento abaixo de 1.
        chosen.unwrap_or(weights.len() - 1)
    }

    /// Fração de 0, inclusive, a 1, exclusive.
    pub fn fraction(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }
}
