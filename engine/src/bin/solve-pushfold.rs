//! Resolve o push/fold de dois jogadores com CFR+, confere com o CFR original e imprime JSON.
//!
//! Uso, dentro de `engine/`:
//!   cargo run --release --bin solve-pushfold -- <rodadas CFR+> <rodadas CFR> <stacks em BB...>

use poker_engine::best_response::{expected_values, gains};
use poker_engine::betting::Action;
use poker_engine::cfr::{Cfr, Method};
use poker_engine::game::{Strategy, Tree};
use poker_engine::preflop::{HeadsUp, frequencies, push_fold_menu, rounded};
use poker_engine::table::{Ante, BIG_BLIND, Table};

/// Frequências publicadas com 0,1% de resolução. O erro é medido depois de arredondar.
const STEPS: f64 = 1000.0;

struct Outcome {
    strategy: Strategy,
    /// Quanto cada jogador ganharia mudando sozinho, em BB por mão.
    gains: Vec<f64>,
    /// Resultado do SB, em BB por mão.
    value: f64,
}

fn run(tree: &Tree, method: Method, rounds: u32) -> Outcome {
    let mut cfr = Cfr::new(tree, method);
    cfr.run(rounds);
    let strategy = rounded(tree, &cfr.average(), STEPS);
    Outcome {
        gains: gains(tree, &strategy),
        value: expected_values(tree, &strategy)[0],
        strategy,
    }
}

fn solve(stack: i64, rounds: [u32; 2]) -> String {
    let table = Table {
        stacks: vec![stack * BIG_BLIND; 2],
        small_blind: 500,
        ante: Ante::BigBlind(BIG_BLIND),
    };
    let menu = push_fold_menu();
    let tree = Tree::build(&HeadsUp::new(&table, &menu).expect("mesa inválida"));
    let plus = run(&tree, Method::Plus, rounds[0]);
    let original = run(&tree, Method::Original, rounds[1]);
    let list = |history: &[(usize, Action)]| {
        frequencies(&tree, &plus.strategy, history, 1)
            .map(|p| format!("{:.1}", p * 100.0))
            .join(",")
    };
    let summary = |rounds: u32, outcome: &Outcome| {
        let [sb, bb] = [0, 1].map(|seat| outcome.gains[seat]);
        format!(
            "{{\"rounds\":{rounds},\"gains\":[{sb:.8},{bb:.8}],\"value\":{:.8}}}",
            outcome.value
        )
    };
    let (main, check) = (summary(rounds[0], &plus), summary(rounds[1], &original));
    eprintln!("{stack} BB\n  CFR+ {main}\n  CFR  {check}");
    let (push, call) = (list(&[]), list(&[(0, Action::AllIn)]));
    format!(
        "{{\"stack\":{stack},\"plus\":{main},\"original\":{check},\n \"push\":[{push}],\n \"call\":[{call}]}}"
    )
}

fn main() {
    let numbers: Vec<i64> = std::env::args()
        .skip(1)
        .map(|text| text.parse().expect("números inteiros"))
        .collect();
    let [plus, original, stacks @ ..] = &numbers[..] else {
        panic!("informe as rodadas e os stacks")
    };
    let rounds = [*plus as u32, *original as u32];
    let solutions = std::thread::scope(|scope| {
        let tasks: Vec<_> = stacks
            .iter()
            .map(|&stack| scope.spawn(move || solve(stack, rounds)))
            .collect();
        tasks
            .into_iter()
            .map(|task| task.join().unwrap())
            .collect::<Vec<_>>()
    });
    println!("[{}]", solutions.join(",\n"));
}
