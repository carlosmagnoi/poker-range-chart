//! As 1.326 combinações de duas cartas e as 169 classes da matriz 13×13.

use crate::cards::{Card, CardSet};

pub const COMBOS: usize = 1326;
pub const CLASSES: usize = 169;

/// Duas cartas específicas, sempre com a maior primeiro.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct Combo(Card, Card);

impl Combo {
    /// `None` quando as duas são a mesma carta.
    pub fn new(a: Card, b: Card) -> Option<Self> {
        (a != b).then(|| Combo(a.max(b), a.min(b)))
    }

    pub fn all() -> impl Iterator<Item = Combo> {
        Card::all().flat_map(|high| {
            Card::all()
                .take_while(move |&low| low < high)
                .map(move |low| Combo(high, low))
        })
    }

    /// Posição em `Combo::all`, de 0 a 1.325.
    pub fn index(self) -> usize {
        let high = self.0.index() as usize;
        high * (high - 1) / 2 + self.1.index() as usize
    }

    pub fn cards(self) -> [Card; 2] {
        [self.0, self.1]
    }

    pub fn card_set(self) -> CardSet {
        CardSet::default().with(self.0).with(self.1)
    }

    pub fn conflicts(self, dead: CardSet) -> bool {
        dead.contains(self.0) || dead.contains(self.1)
    }

    pub fn class(self) -> HandClass {
        let (high, low) = (12 - self.0.rank(), 12 - self.1.rank());
        // Suited acima da diagonal, offsuit abaixo.
        HandClass(if self.0.suit() == self.1.suit() {
            high * 13 + low
        } else {
            low * 13 + high
        })
    }
}

/// Célula da matriz, de 0 a 168: linha por linha, com ranks de A a 2, como no app.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug)]
pub struct HandClass(u8);

impl HandClass {
    pub fn from_index(index: usize) -> Option<Self> {
        (index < CLASSES).then_some(HandClass(index as u8))
    }

    pub fn all() -> impl Iterator<Item = HandClass> {
        (0..CLASSES as u8).map(HandClass)
    }

    pub fn index(self) -> usize {
        self.0 as usize
    }

    /// 6 por par, 4 por suited e 12 por offsuit.
    pub fn combos(self) -> impl Iterator<Item = Combo> {
        let (row, col) = (self.0 / 13, self.0 % 13);
        let (high, low) = (12 - row.min(col), 12 - row.max(col));
        (0..16u8).filter_map(move |suits| {
            let (a, b) = (suits / 4, suits % 4);
            let exists = if row == col {
                a < b
            } else {
                (col > row) == (a == b)
            };
            exists
                .then(|| Combo::new(Card::new(high, a), Card::new(low, b)))
                .flatten()
        })
    }
}

/// Resume um valor por combinação em um por classe: média ponderada pelo peso de cada combinação.
/// `None` quando nenhuma combinação da classe tem peso, por exemplo se todas estão bloqueadas.
pub fn average_by_class(values: &[f64; COMBOS], weights: &[f64; COMBOS]) -> [Option<f64>; CLASSES] {
    let mut sums = [(0.0, 0.0); CLASSES];
    for combo in Combo::all() {
        let (i, sum) = (combo.index(), &mut sums[combo.class().index()]);
        sum.0 += values[i] * weights[i];
        sum.1 += weights[i];
    }
    sums.map(|(total, weight)| (weight > 0.0).then(|| total / weight))
}

/// Repete o valor da classe em cada uma das suas combinações.
pub fn expand_classes(values: &[f64; CLASSES]) -> [f64; COMBOS] {
    let mut combos = [0.0; COMBOS];
    for combo in Combo::all() {
        combos[combo.index()] = values[combo.class().index()];
    }
    combos
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sao_1326_combinacoes_em_ordem() {
        let all: Vec<_> = Combo::all().collect();
        assert_eq!(all.len(), COMBOS);
        assert!(all.iter().enumerate().all(|(i, combo)| combo.index() == i));
        let card = Card::new(0, 0);
        assert_eq!(Combo::new(card, card), None);
    }

    #[test]
    fn as_169_classes_repartem_as_combinacoes_sem_sobra() {
        let mut seen = [0; COMBOS];
        let mut sizes = [0; 13];
        for class in HandClass::all() {
            let combos: Vec<_> = class.combos().collect();
            sizes[combos.len()] += 1;
            for combo in combos {
                assert_eq!(combo.class(), class);
                seen[combo.index()] += 1;
            }
        }
        assert!(seen.iter().all(|&n| n == 1));
        assert_eq!((sizes[6], sizes[4], sizes[12]), (13, 78, 78));
    }

    #[test]
    fn a_media_por_classe_respeita_os_pesos() {
        let by_class: [f64; CLASSES] = std::array::from_fn(|i| i as f64 / 168.0);
        let back = average_by_class(&expand_classes(&by_class), &[1.0; COMBOS]);
        for (value, expected) in back.into_iter().zip(by_class) {
            assert!((value.unwrap() - expected).abs() < 1e-12);
        }

        // Com o ás de espadas fora, restam 3 das 6 combinações de AA e 3 das 4 de AKs.
        let dead: CardSet = ["As".parse().unwrap()].into_iter().collect();
        let mut weights = [0.0; COMBOS];
        let mut values = [0.0; COMBOS];
        for combo in Combo::all() {
            weights[combo.index()] = if combo.conflicts(dead) { 0.0 } else { 1.0 };
            values[combo.index()] = if combo.conflicts(dead) {
                99.0
            } else {
                combo.cards()[0].suit() as f64
            };
        }
        let live = |class: usize| {
            HandClass::from_index(class)
                .unwrap()
                .combos()
                .filter(|combo| !combo.conflicts(dead))
                .count()
        };
        assert_eq!((live(0), live(1)), (3, 3));
        assert_eq!(average_by_class(&values, &weights)[1], Some(2.0));
        assert_eq!(average_by_class(&values, &[0.0; COMBOS])[0], None);
    }
}
