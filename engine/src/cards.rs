//! As 52 cartas e os conjuntos de cartas.

use std::fmt;
use std::str::FromStr;

const RANKS: &[u8; 13] = b"23456789TJQKA";
/// Mesma ordem de naipes do app: espadas, copas, ouros e paus.
const SUITS: &[u8; 4] = b"shdc";

/// Uma carta, de 0 a 51: `rank * 4 + suit`, com rank de 0 (dois) a 12 (ás).
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug)]
pub struct Card(u8);

impl Card {
    pub fn new(rank: u8, suit: u8) -> Self {
        assert!(rank < 13 && suit < 4, "carta inexistente");
        Card(rank * 4 + suit)
    }

    pub fn from_index(index: u8) -> Option<Self> {
        (index < 52).then_some(Card(index))
    }

    pub fn all() -> impl DoubleEndedIterator<Item = Card> + Clone {
        (0..52).map(Card)
    }

    pub fn index(self) -> u8 {
        self.0
    }

    pub fn rank(self) -> u8 {
        self.0 / 4
    }

    pub fn suit(self) -> u8 {
        self.0 % 4
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "{}{}",
            RANKS[self.rank() as usize] as char,
            SUITS[self.suit() as usize] as char
        )
    }
}

impl FromStr for Card {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, String> {
        let invalid = || format!("carta inválida: {text}");
        let &[rank, suit] = text.as_bytes() else {
            return Err(invalid());
        };
        let rank = RANKS.iter().position(|&r| r == rank).ok_or_else(invalid)?;
        let suit = SUITS.iter().position(|&s| s == suit).ok_or_else(invalid)?;
        Ok(Card::new(rank as u8, suit as u8))
    }
}

/// Conjunto de cartas: 13 bits de ranks por naipe.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default, Debug)]
pub struct CardSet(u64);

impl CardSet {
    fn bit(card: Card) -> u64 {
        1 << (card.suit() * 16 + card.rank())
    }

    pub fn contains(self, card: Card) -> bool {
        self.0 & Self::bit(card) != 0
    }

    #[must_use]
    pub fn with(self, card: Card) -> Self {
        CardSet(self.0 | Self::bit(card))
    }

    pub fn len(self) -> u32 {
        self.0.count_ones()
    }

    pub fn is_empty(self) -> bool {
        self.0 == 0
    }

    pub fn overlaps(self, other: CardSet) -> bool {
        self.0 & other.0 != 0
    }

    #[must_use]
    pub fn union(self, other: CardSet) -> Self {
        CardSet(self.0 | other.0)
    }

    /// O mesmo conjunto com os naipes trocados: o naipe `i` vira `order[i]`.
    #[must_use]
    pub fn with_suits(self, order: [u8; 4]) -> Self {
        let lanes = (0..4u8).map(|suit| (self.ranks_of(suit) as u64) << (order[suit as usize] * 16));
        CardSet(lanes.fold(0, |set, lane| set | lane))
    }

    /// Número de cada carta do conjunto, de 0 a 51, em ordem crescente: naipe por naipe.
    pub fn positions(self) -> impl Iterator<Item = usize> {
        let mut left = self.0;
        std::iter::from_fn(move || {
            let bit = (left != 0).then(|| left.trailing_zeros() as usize)?;
            left &= left - 1;
            Some(bit / 16 * 13 + bit % 16)
        })
    }

    /// Ranks presentes em um naipe, um bit por rank.
    pub fn ranks_of(self, suit: u8) -> u16 {
        (self.0 >> (suit * 16)) as u16
    }
}

impl FromIterator<Card> for CardSet {
    fn from_iter<I: IntoIterator<Item = Card>>(cards: I) -> Self {
        cards.into_iter().fold(CardSet::default(), CardSet::with)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sao_52_cartas_distintas_e_o_texto_volta_a_mesma_carta() {
        let deck: CardSet = Card::all().collect();
        assert_eq!(deck.len(), 52);
        for card in Card::all() {
            assert_eq!(card.to_string().parse(), Ok(card));
            assert_eq!(Card::new(card.rank(), card.suit()), card);
        }
        assert_eq!("As".parse::<Card>().unwrap().index(), 48);
    }

    #[test]
    fn recusa_cartas_que_nao_existem() {
        for text in ["", "A", "1s", "Ax", "10s", "as", "É"] {
            assert!(text.parse::<Card>().is_err(), "{text}");
        }
        assert_eq!(Card::from_index(52), None);
    }
}
