//! Dinheiro na mesa: stacks, blinds, ante e a divisão do pote.

/// Milésimos de big blind. Inteiros, para que o pote feche sem arredondamento.
pub type Chips = i64;
pub const BIG_BLIND: Chips = 1000;

pub fn to_blinds(chips: Chips) -> f64 {
    chips as f64 / BIG_BLIND as f64
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Ante {
    None,
    /// O BB paga por todos.
    BigBlind(Chips),
    PerPlayer(Chips),
}

/// Antes das cartas. Os assentos seguem a ordem de ação pré-flop: os dois últimos são SB e BB.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Table {
    pub stacks: Vec<Chips>,
    pub small_blind: Chips,
    pub ante: Ante,
}

impl Table {
    pub fn players(&self) -> usize {
        self.stacks.len()
    }

    /// Ante pago por um assento. Vai para o pote, mas não conta como aposta.
    pub fn ante_of(&self, seat: usize) -> Chips {
        match self.ante {
            Ante::None => 0,
            Ante::BigBlind(amount) if seat + 1 == self.players() => amount,
            Ante::BigBlind(_) => 0,
            Ante::PerPlayer(amount) => amount,
        }
    }

    pub fn blind_of(&self, seat: usize) -> Chips {
        match self.players() - seat {
            1 => BIG_BLIND,
            2 => self.small_blind,
            _ => 0,
        }
    }

    /// O máximo que um assento pode apostar depois do ante.
    pub fn most(&self, seat: usize) -> Chips {
        self.stacks[seat] - self.ante_of(seat)
    }

    pub fn check(&self) -> Result<(), String> {
        if !(2..=9).contains(&self.players()) {
            return Err("são de 2 a 9 jogadores".into());
        }
        if !(0..=BIG_BLIND).contains(&self.small_blind)
            || (0..self.players()).any(|seat| self.ante_of(seat) < 0)
        {
            return Err("blind ou ante inválido".into());
        }
        match (0..self.players()).find(|&seat| self.most(seat) < self.blind_of(seat).max(1)) {
            Some(seat) => Err(format!("o assento {seat} não cobre o blind e o ante")),
            None => Ok(()),
        }
    }
}

/// Uma parte do pote e quem pode ganhá-la.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Layer {
    pub amount: Chips,
    pub eligible: Vec<usize>,
}

/// Divide o pote em principal e laterais. Os antes entram no principal.
/// Uma aposta que ninguém cobriu forma uma camada com um só candidato: volta para ele.
pub fn layers(bets: &[Chips], antes: Chips, folded: &[bool]) -> Vec<Layer> {
    let mut levels: Vec<Chips> = (0..bets.len()).filter(|&i| !folded[i]).map(|i| bets[i]).collect();
    levels.sort_unstable();
    levels.dedup();
    let mut below = 0;
    let mut pots: Vec<Layer> = Vec::new();
    for (i, &level) in levels.iter().enumerate() {
        // Quem desistiu pode ter apostado acima do último nível: o excesso fica no último pote.
        let top = if i + 1 == levels.len() { Chips::MAX } else { level };
        let amount: Chips = bets.iter().map(|&bet| bet.min(top) - bet.min(below)).sum();
        let eligible = (0..bets.len())
            .filter(|&i| !folded[i] && bets[i] >= level)
            .collect();
        pots.push(Layer { amount, eligible });
        below = level;
    }
    if let Some(main) = pots.first_mut() {
        main.amount += antes;
    }
    pots
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separa_potes_laterais_e_devolve_o_excesso() {
        let pots = layers(&[3000, 10000, 7000, 500], 1000, &[false, false, false, true]);
        let expected = [
            (3 * 3000 + 500 + 1000, vec![0, 1, 2]),
            (2 * 4000, vec![1, 2]),
            (3000, vec![1]),
        ];
        assert_eq!(
            pots,
            expected.map(|(amount, eligible)| Layer { amount, eligible })
        );
        assert_eq!(
            pots.iter().map(|pot| pot.amount).sum::<Chips>(),
            3000 + 10000 + 7000 + 500 + 1000
        );
    }

    #[test]
    fn so_um_na_mao_leva_tudo() {
        let pots = layers(&[0, 500, 1000], 1000, &[true, true, false]);
        assert_eq!(
            pots,
            [Layer {
                amount: 2500,
                eligible: vec![2]
            }]
        );
        // Quem apostou mais e desistiu também perde o excesso.
        assert_eq!(
            layers(&[2200, 1000], 0, &[true, false]),
            [Layer {
                amount: 3200,
                eligible: vec![1]
            }]
        );
    }

    #[test]
    fn cobra_cada_tipo_de_ante_de_quem_deve() {
        let table = |ante| Table {
            stacks: vec![10_000; 3],
            small_blind: 500,
            ante,
        };
        let antes = |ante| [0, 1, 2].map(|seat| table(ante).ante_of(seat));
        assert_eq!(antes(Ante::None), [0, 0, 0]);
        assert_eq!(antes(Ante::BigBlind(1000)), [0, 0, 1000]);
        assert_eq!(antes(Ante::PerPlayer(125)), [125, 125, 125]);
        assert!(table(Ante::BigBlind(9001)).check().is_err());
        assert!(table(Ante::BigBlind(9000)).check().is_ok());
    }
}
