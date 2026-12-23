//! Resolve o push/fold de dois jogadores e imprime JSON.
//!
//! Uso, dentro de `engine/`: cargo run --release --bin solve-pushfold -- <rodadas> <stacks em BB...>

use poker_engine::best_response::{expected_values, gains};
use poker_engine::betting::Action;
use poker_engine::cfr::Cfr;
use poker_engine::game::Tree;
use poker_engine::preflop::{HeadsUp, frequencies, push_fold_menu, rounded};
use poker_engine::table::{Ante, BIG_BLIND, Table};

/// Frequências publicadas com 0,1% de resolução. O erro é medido depois de arredondar.
const STEPS: f64 = 1000.0;

fn solve(stack: i64, rounds: u32) -> String {
    let table = Table {
        stacks: vec![stack * BIG_BLIND; 2],
        small_blind: 500,
        ante: Ante::BigBlind(BIG_BLIND),
    };
    let menu = push_fold_menu();
    let tree = Tree::build(&HeadsUp::new(&table, &menu).expect("mesa inválida"));
    let mut cfr = Cfr::new(&tree);
    cfr.run(rounds);
    let strategy = rounded(&tree, &cfr.average(), STEPS);
    let gains = gains(&tree, &strategy);
    let value = expected_values(&tree, &strategy)[0];
    eprintln!(
        "{stack} BB: ganho possível SB {:.6} BB {:.6}, valor para o SB {value:.5}",
        gains[0], gains[1]
    );
    let list = |history: &[(usize, Action)]| {
        let percents = frequencies(&tree, &strategy, history, 1).map(|p| format!("{:.1}", p * 100.0));
        percents.join(",")
    };
    format!(
        "{{\"stack\":{stack},\"rounds\":{rounds},\"gains\":[{:.7},{:.7}],\"value\":{value:.6},\n \"push\":[{}],\n \"call\":[{}]}}",
        gains[0],
        gains[1],
        list(&[]),
        list(&[(0, Action::AllIn)])
    )
}

fn main() {
    let numbers: Vec<i64> = std::env::args()
        .skip(1)
        .map(|text| text.parse().expect("números inteiros"))
        .collect();
    let (&rounds, stacks) = numbers.split_first().expect("informe as rodadas e os stacks");
    let solutions = std::thread::scope(|scope| {
        let tasks: Vec<_> = stacks
            .iter()
            .map(|&stack| scope.spawn(move || solve(stack, rounds as u32)))
            .collect();
        tasks
            .into_iter()
            .map(|task| task.join().unwrap())
            .collect::<Vec<_>>()
    });
    println!("[{}]", solutions.join(",\n"));
}
