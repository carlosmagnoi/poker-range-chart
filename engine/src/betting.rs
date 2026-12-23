//! Apostas pré-flop: quem age, o que pode fazer e como a rodada termina.
//!
//! Simplificação: os tamanhos de raise são os do cardápio, sem conferir o reraise mínimo das regras.

use crate::table::{Chips, Table};

/// Ações permitidas na árvore. Fold, call e check seguem as regras.
#[derive(Clone, Debug)]
pub struct Menu {
    /// Quem pode entrar no pote pagando só o big blind.
    pub limp: Limp,
    /// Total de cada raise, na ordem em que acontecem. Depois do último, só resta o all-in.
    pub raises: Vec<Chips>,
    pub all_in: bool,
    /// Com este número de jogadores já no pote, quem ainda não entrou só pode desistir.
    pub most_in: usize,
    /// Sem call fora do all-in, ninguém vê o flop com fichas para apostar.
    pub flat_calls: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Limp {
    Nobody,
    SmallBlind,
    Anyone,
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Action {
    Fold,
    Check,
    Call,
    /// Aposta total depois do raise.
    Raise(Chips),
    AllIn,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Stage {
    /// Vez de um assento.
    Turn(usize),
    /// Todos os outros desistiram.
    Won(usize),
    /// Não há mais apostas possíveis: as cartas decidem.
    Showdown,
    /// Ainda há fichas para apostar no flop.
    Flop,
}

#[derive(Clone, Debug)]
pub struct Betting<'a> {
    table: &'a Table,
    menu: &'a Menu,
    pub bets: Vec<Chips>,
    pub folded: Vec<bool>,
    acted: Vec<bool>,
    raises: usize,
    next: usize,
    pub history: Vec<(usize, Action)>,
}

impl<'a> Betting<'a> {
    pub fn new(table: &'a Table, menu: &'a Menu) -> Self {
        let players = table.players();
        Betting {
            table,
            menu,
            bets: (0..players).map(|seat| table.blind_of(seat)).collect(),
            folded: vec![false; players],
            acted: vec![false; players],
            raises: 0,
            next: 0,
            history: Vec::new(),
        }
    }

    pub fn antes(&self) -> Chips {
        (0..self.table.players())
            .map(|seat| self.table.ante_of(seat))
            .sum()
    }

    fn highest(&self) -> Chips {
        self.bets.iter().copied().max().unwrap_or(0)
    }

    fn is_all_in(&self, seat: usize) -> bool {
        self.bets[seat] >= self.table.most(seat)
    }

    /// Ainda na mão e com fichas para apostar.
    fn is_live(&self, seat: usize) -> bool {
        !self.folded[seat] && !self.is_all_in(seat)
    }

    pub fn stage(&self) -> Stage {
        let players = self.table.players();
        let mut inside = (0..players).filter(|&seat| !self.folded[seat]);
        if let (Some(winner), None) = (inside.next(), inside.next()) {
            return Stage::Won(winner);
        }
        let highest = self.highest();
        let live = (0..players).filter(|&seat| self.is_live(seat)).count();
        let pending = |seat: usize| {
            // Sem adversário com fichas, quem já cobriu a aposta não tem o que decidir.
            self.is_live(seat) && (self.bets[seat] < highest || !self.acted[seat] && live > 1)
        };
        match (0..players)
            .map(|i| (self.next + i) % players)
            .find(|&seat| pending(seat))
        {
            Some(seat) => Stage::Turn(seat),
            None if live > 1 => Stage::Flop,
            None => Stage::Showdown,
        }
    }

    pub fn actions(&self) -> Vec<Action> {
        let Stage::Turn(seat) = self.stage() else {
            return Vec::new();
        };
        let (highest, most) = (self.highest(), self.table.most(seat));
        let mut actions = Vec::new();
        let entered = (0..self.bets.len())
            .filter(|&i| self.acted[i] && !self.folded[i])
            .count();
        if !self.acted[seat] && entered >= self.menu.most_in && self.bets[seat] < highest {
            return vec![Action::Fold];
        }
        if self.bets[seat] < highest {
            actions.push(Action::Fold);
            let limp = match self.menu.limp {
                Limp::Nobody => false,
                Limp::SmallBlind => seat + 2 == self.bets.len(),
                Limp::Anyone => true,
            };
            let closes =
                highest >= most || (0..self.bets.len()).any(|i| !self.folded[i] && self.is_all_in(i));
            let allowed = if self.raises == 0 {
                limp
            } else {
                closes || self.menu.flat_calls
            };
            if allowed {
                actions.push(Action::Call);
            }
        } else {
            actions.push(Action::Check);
        }
        // Só adianta aumentar se alguém ainda puder responder.
        let answerable = (0..self.bets.len()).any(|other| other != seat && self.is_live(other));
        if most > highest && answerable {
            let size = self
                .menu
                .raises
                .get(self.raises)
                .filter(|&&size| size > highest && size < most);
            actions.extend(size.map(|&size| Action::Raise(size)));
            if self.menu.all_in {
                actions.push(Action::AllIn);
            }
        }
        actions
    }

    #[must_use]
    pub fn after(&self, action: Action) -> Self {
        let Stage::Turn(seat) = self.stage() else {
            panic!("a rodada já terminou")
        };
        let (highest, most) = (self.highest(), self.table.most(seat));
        let mut next = self.clone();
        match action {
            Action::Fold => next.folded[seat] = true,
            Action::Check => {}
            Action::Call => next.bets[seat] = highest.min(most),
            Action::Raise(size) => next.bets[seat] = size,
            Action::AllIn => next.bets[seat] = most,
        }
        next.acted[seat] = true;
        next.raises += matches!(action, Action::Raise(_) | Action::AllIn) as usize;
        next.next = (seat + 1) % self.bets.len();
        next.history.push((seat, action));
        next
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::table::Ante;

    fn table(players: usize, stack: Chips) -> Table {
        Table {
            stacks: vec![stack; players],
            small_blind: 500,
            ante: Ante::BigBlind(1000),
        }
    }

    /// Quantas vezes cada fim acontece: pote ganho sem cartas, showdown e flop.
    fn endings(betting: &Betting) -> [usize; 3] {
        match betting.stage() {
            Stage::Won(_) => [1, 0, 0],
            Stage::Showdown => [0, 1, 0],
            Stage::Flop => [0, 0, 1],
            Stage::Turn(_) => betting.actions().into_iter().fold([0; 3], |sum, action| {
                let part = endings(&betting.after(action));
                std::array::from_fn(|i| sum[i] + part[i])
            }),
        }
    }

    #[test]
    fn all_in_ou_fold_tem_os_finais_esperados() {
        let menu = Menu {
            limp: Limp::Nobody,
            raises: vec![],
            all_in: true,
            most_in: 9,
            flat_calls: true,
        };
        for players in 2..=9 {
            // Cada assento entra ou não, e o BB não decide se todos desistem: 2ⁿ − 1 finais.
            // Em n deles só um entrou (ou sobrou o BB).
            let ends = endings(&Betting::new(&table(players, 10_000), &menu));
            assert_eq!(ends, [players, (1 << players) - 1 - players, 0], "{players}");
        }
    }

    #[test]
    fn heads_up_com_limp_e_raise_tem_a_arvore_feita_a_mao() {
        // SB: fold, limp, raise 2,2 ou all-in. BB depois do limp: check, raise 2,2 ou all-in.
        // Contra um raise: fold, call ou all-in. Contra all-in: fold ou call.
        let menu = Menu {
            limp: Limp::Anyone,
            raises: vec![2200],
            all_in: true,
            most_in: 9,
            flat_calls: true,
        };
        // Contra o raise: fold; call, que chega ao flop; ou all-in, seguido de fold ou call.
        let raise = [2, 1, 1];
        let all_in = [1, 1, 0];
        let limp: [usize; 3] = std::array::from_fn(|i| raise[i] + all_in[i] + [0, 0, 1][i]);
        let expected = std::array::from_fn(|i| [1, 0, 0][i] + limp[i] + raise[i] + all_in[i]);
        assert_eq!(endings(&Betting::new(&table(2, 20_000), &menu)), expected);
    }

    #[test]
    fn o_bb_nao_age_se_todos_desistem_e_pode_aumentar_o_limp() {
        let menu = Menu {
            limp: Limp::Anyone,
            raises: vec![],
            all_in: true,
            most_in: 9,
            flat_calls: true,
        };
        let table = table(3, 10_000);
        let start = Betting::new(&table, &menu);
        assert_eq!(
            start.after(Action::Fold).after(Action::Fold).stage(),
            Stage::Won(2)
        );
        let limped = start.after(Action::Call).after(Action::Call);
        assert_eq!(limped.stage(), Stage::Turn(2));
        assert_eq!(limped.actions(), [Action::Check, Action::AllIn]);
        assert_eq!(limped.after(Action::Check).stage(), Stage::Flop);
        // Depois do all-in, quem deu limp volta a decidir.
        assert_eq!(limped.after(Action::AllIn).stage(), Stage::Turn(0));
    }

    #[test]
    fn um_stack_menor_paga_o_que_tem_e_nao_reabre_a_aposta() {
        let menu = Menu {
            limp: Limp::Nobody,
            raises: vec![2200],
            all_in: true,
            most_in: 9,
            flat_calls: true,
        };
        let table = Table {
            stacks: vec![10_000, 3_000, 10_000],
            small_blind: 500,
            ante: Ante::BigBlind(1000),
        };
        let start = Betting::new(&table, &menu).after(Action::AllIn);
        assert_eq!(start.actions(), [Action::Fold, Action::Call]);
        let called = start.after(Action::Call).after(Action::Call);
        assert_eq!(
            (called.bets.clone(), called.stage()),
            (vec![10_000, 3_000, 9_000], Stage::Showdown)
        );
    }

    #[test]
    fn o_cardapio_limita_limp_calls_e_jogadores_no_pote() {
        let table = table(5, 20_000);
        let mut menu = Menu {
            limp: Limp::SmallBlind,
            raises: vec![2200],
            all_in: true,
            most_in: 2,
            flat_calls: true,
        };
        let start = Betting::new(&table, &menu);
        assert_eq!(
            start.actions(),
            [Action::Fold, Action::Raise(2200), Action::AllIn]
        );
        let folded = (0..3).fold(start.clone(), |betting, _| betting.after(Action::Fold));
        assert!(folded.actions().contains(&Action::Call), "o SB pode dar limp");
        // Dois no pote: os blinds só podem desistir, mas quem abriu continua decidindo.
        let full = start.after(Action::Raise(2200)).after(Action::AllIn);
        let last = (0..3).fold(full, |betting, _| {
            assert_eq!(betting.actions(), [Action::Fold]);
            betting.after(Action::Fold)
        });
        assert_eq!(
            (last.stage(), last.actions()),
            (Stage::Turn(0), vec![Action::Fold, Action::Call])
        );
        assert_eq!(last.after(Action::Call).stage(), Stage::Showdown);

        menu.flat_calls = false;
        let raised = Betting::new(&table, &menu).after(Action::Raise(2200));
        assert_eq!(raised.actions(), [Action::Fold, Action::AllIn]);
        assert!(raised.after(Action::AllIn).actions().contains(&Action::Fold));
        assert!(
            !raised
                .after(Action::Fold)
                .after(Action::Fold)
                .actions()
                .contains(&Action::Call)
        );
    }
}
