//! Avaliador de 5 a 7 cartas: o melhor jogo de cinco cartas entre elas.

use crate::cards::CardSet;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
#[repr(u8)]
pub enum Category {
    HighCard,
    Pair,
    TwoPair,
    ThreeOfAKind,
    Straight,
    Flush,
    FullHouse,
    FourOfAKind,
    StraightFlush,
}

pub const CATEGORIES: usize = 9;

/// Força da mão. Maior vence; iguais dividem o pote.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Strength(Category, u32);

impl Strength {
    pub fn category(self) -> Category {
        self.0
    }
}

fn highest(ranks: u16) -> u32 {
    debug_assert!(ranks != 0);
    15 - ranks.leading_zeros()
}

/// Só os `n` ranks mais altos.
fn top(mut ranks: u16, n: u32) -> u32 {
    while ranks.count_ones() > n {
        ranks &= ranks - 1;
    }
    ranks as u32
}

/// Rank mais alto da maior sequência. No ás a cinco, é o cinco.
fn straight(ranks: u16) -> Option<u32> {
    // O ás também vale abaixo do dois.
    let low_ace = (ranks as u32) << 1 | (ranks >> 12) as u32 & 1;
    let runs = low_ace & low_ace << 1 & low_ace << 2 & low_ace << 3 & low_ace << 4;
    (runs != 0).then(|| 30 - runs.leading_zeros())
}

pub fn evaluate(cards: CardSet) -> Strength {
    debug_assert!((5..=7).contains(&cards.len()));
    let [a, b, c, d] = [0, 1, 2, 3].map(|suit| cards.ranks_of(suit));

    // Com até 7 cartas, um flush exclui quadra e full house.
    if let Some(flush) = [a, b, c, d].into_iter().find(|suit| suit.count_ones() >= 5) {
        return match straight(flush) {
            Some(high) => Strength(Category::StraightFlush, high),
            None => Strength(Category::Flush, top(flush, 5)),
        };
    }

    let any = a | b | c | d;
    let two = a & b | c & d | (a | b) & (c | d);
    let three = a & b & (c | d) | c & d & (a | b);
    let four = a & b & c & d;

    if four != 0 {
        return Strength(Category::FourOfAKind, highest(four) << 13 | top(any ^ four, 1));
    }
    if three != 0 {
        let trips = 1 << highest(three);
        let pairs = two & !trips;
        if pairs != 0 {
            return Strength(Category::FullHouse, (trips as u32) << 13 | top(pairs, 1));
        }
        if let Some(high) = straight(any) {
            return Strength(Category::Straight, high);
        }
        return Strength(Category::ThreeOfAKind, (trips as u32) << 13 | top(any ^ trips, 2));
    }
    if let Some(high) = straight(any) {
        return Strength(Category::Straight, high);
    }
    match two.count_ones() {
        0 => Strength(Category::HighCard, top(any, 5)),
        1 => Strength(Category::Pair, (two as u32) << 13 | top(any ^ two, 3)),
        _ => {
            let pairs = top(two, 2);
            Strength(Category::TwoPair, pairs << 13 | top(any & !(pairs as u16), 1))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::Card;
    use std::collections::BTreeMap;

    fn strength(text: &str) -> Strength {
        evaluate(text.split(' ').map(|card| card.parse().unwrap()).collect())
    }

    /// Segunda implementação, pela definição das regras e sem nada em comum com `evaluate`:
    /// ranks repetidos primeiro, depois os mais altos.
    fn by_the_rules(cards: [Card; 5]) -> (u8, [u8; 5]) {
        let mut ranks = cards.map(Card::rank);
        let copies = |rank: u8| cards.iter().filter(|card| card.rank() == rank).count();
        ranks.sort_by_key(|&rank| std::cmp::Reverse((copies(rank), rank)));
        let flush = cards.iter().all(|card| card.suit() == cards[0].suit());
        let wheel = ranks == [12, 3, 2, 1, 0];
        let straight = wheel || ranks.windows(2).all(|pair| pair[0] == pair[1] + 1);
        if wheel {
            ranks = [3, 2, 1, 0, 0];
        }
        let category = match (copies(ranks[0]), copies(ranks[3])) {
            _ if straight && flush => 8,
            (4, _) => 7,
            (3, 2) => 6,
            _ if flush => 5,
            _ if straight => 4,
            (3, _) => 3,
            (2, 2) => 2,
            (2, _) => 1,
            _ => 0,
        };
        (category, ranks)
    }

    fn five_card_hands() -> impl Iterator<Item = [Card; 5]> {
        let below = |limit: Card| Card::all().take_while(move |&card| card < limit);
        Card::all().flat_map(move |a| {
            below(a).flat_map(move |b| {
                below(b).flat_map(move |c| below(c).flat_map(move |d| below(d).map(move |e| [a, b, c, d, e])))
            })
        })
    }

    #[test]
    fn todas_as_2598960_maos_de_5_cartas_seguem_a_ordem_das_regras() {
        let mut order = BTreeMap::new();
        let mut counts = [0u32; CATEGORIES];
        for hand in five_card_hands() {
            let value = evaluate(hand.into_iter().collect());
            counts[value.category() as usize] += 1;
            assert_eq!(
                *order.entry(by_the_rules(hand)).or_insert(value),
                value,
                "{hand:?}"
            );
        }
        assert_eq!(
            counts,
            [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]
        );
        // 7.462 forças diferentes, na mesma ordem nas duas implementações.
        assert_eq!(order.len(), 7462);
        assert!(order.values().is_sorted_by(|a, b| a < b));
    }

    #[test]
    fn com_6_e_7_cartas_vale_o_melhor_jogo_de_5() {
        let mut random = 0x9E37_79B9_7F4A_7C15u64;
        for round in 0..300_000 {
            let size = 6 + round % 2;
            let mut hand: Vec<Card> = Vec::new();
            while hand.len() < size {
                random ^= random << 13;
                random ^= random >> 7;
                random ^= random << 17;
                let card = Card::from_index(((random >> 32) % 52) as u8).unwrap();
                if !hand.contains(&card) {
                    hand.push(card);
                }
            }
            let best = (0u32..1 << size)
                .filter(|mask| mask.count_ones() == 5)
                .map(|mask| {
                    (0..size)
                        .filter(|i| mask >> i & 1 == 1)
                        .map(|i| hand[i])
                        .collect()
                })
                .map(evaluate)
                .max();
            assert_eq!(Some(evaluate(hand.iter().copied().collect())), best, "{hand:?}");
        }
    }

    #[test]
    fn todas_as_133784560_maos_de_7_cartas_tem_a_contagem_conhecida() {
        fn count(cards: CardSet, left: u32, limit: u8, counts: &mut [u64; CATEGORIES]) {
            if left == 0 {
                counts[evaluate(cards).category() as usize] += 1;
                return;
            }
            for card in Card::all().take(limit as usize) {
                count(cards.with(card), left - 1, card.index(), counts);
            }
        }
        // Uma tarefa por carta mais alta.
        let counts = std::thread::scope(|scope| {
            let tasks: Vec<_> = Card::all()
                .map(|first| {
                    scope.spawn(move || {
                        let mut counts = [0; CATEGORIES];
                        count(CardSet::default().with(first), 6, first.index(), &mut counts);
                        counts
                    })
                })
                .collect();
            tasks
                .into_iter()
                .map(|task| task.join().unwrap())
                .fold([0u64; CATEGORIES], |mut sum, part| {
                    sum.iter_mut().zip(part).for_each(|(total, n)| *total += n);
                    sum
                })
        });
        assert_eq!(
            counts,
            [
                23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584
            ]
        );
    }

    #[test]
    fn casos_que_costumam_falhar() {
        // Dois trios: o maior forma o trio e o menor, o par.
        assert_eq!(strength("As Ah Ad Ks Kh Kd 2c"), strength("As Ah Ad Ks Kh 3d 2c"));
        // Três pares: o terceiro só vale como carta de desempate.
        assert!(strength("As Ah Ks Kh Qs Qh 2c") > strength("As Ah Ks Kh Js Jh 2c"));
        // O ás fecha a sequência baixa, mas não a emenda.
        assert!(strength("As 2h 3d 4c 5s Kh Kd") < strength("2h 3d 4c 5s 6h Kh Kd"));
        assert_eq!(strength("Qs Kh Ad 2c 3s 7h 8d").category(), Category::HighCard);
        // A mesa joga para os dois.
        assert_eq!(strength("As Ks Qs Js Ts 2h 3h"), strength("As Ks Qs Js Ts 4d 5d"));
    }
}
