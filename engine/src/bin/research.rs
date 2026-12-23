//! Medições da pesquisa com vários jogadores, descritas em docs/MULTIAGENTE.md. Não publica ranges.
//!
//!   node scripts/export-3max.mjs | cargo run --release --bin research -- comparar <rodadas> <sorteios>
//!   cargo run --release --bin research -- escala <jogadores> <rodadas> <sorteios>
//!   cargo run --release --bin research -- arvore <stack em BB>

use std::time::Instant;

use poker_engine::betting::{Betting, Limp, Menu, Stage};
use poker_engine::deviation::{Measure, measure};
use poker_engine::hands::{CLASSES, HandClass};
use poker_engine::mccfr::{Weighting, solve};
use poker_engine::multiway::Preflop;
use poker_engine::public::DealtGame;
use poker_engine::table::{Ante, BIG_BLIND, Table};

fn table(players: usize, stack: i64) -> Table {
    Table {
        stacks: vec![stack * BIG_BLIND; players],
        small_blind: 500,
        ante: Ante::BigBlind(BIG_BLIND),
    }
}

fn show(name: &str, result: &Measure) {
    let gains: Vec<String> = result
        .gains
        .iter()
        .map(|gain| format!("{:.5} a {:.5}", gain.low, gain.high))
        .collect();
    let values: Vec<String> = result.values.iter().map(|value| format!("{value:+.4}")).collect();
    println!(
        "  {name}: ganhos [{}], valores [{}]",
        gains.join("; "),
        values.join(" ")
    );
}

/// O 3-Max publicado, que veio de outro solver, contra uma solução nova deste motor.
fn compare(rounds: u64, deals: u64) {
    let lines: Vec<(i64, Vec<f64>)> = std::io::stdin()
        .lines()
        .map(|line| {
            let line = line.unwrap();
            let mut parts = line.split(' ');
            let stack = parts.next().unwrap().parse().unwrap();
            (
                stack,
                parts
                    .flat_map(|p| p.parse::<f64>().map(|p| [1.0 - p, p]).unwrap())
                    .collect(),
            )
        })
        .collect();
    let solved: Vec<(Preflop, Vec<f64>)> = std::thread::scope(|scope| {
        let tasks: Vec<_> = lines
            .iter()
            .map(|&(stack, _)| {
                scope.spawn(move || {
                    let game = Preflop::push_fold(&table(3, stack)).unwrap();
                    let strategy = solve(&game, rounds, Weighting::Linear, stack as u64);
                    (game, strategy)
                })
            })
            .collect();
        tasks.into_iter().map(|task| task.join().unwrap()).collect()
    });
    for ((stack, published), (game, ours)) in lines.iter().zip(&solved) {
        println!("{stack} BB");
        assert_eq!(published.len(), game.tree().size());
        // Os mesmos sorteios para as duas: a diferença não vem do acaso.
        show("publicado", &measure(game, published, deals, 77));
        show("motor    ", &measure(game, ours, deals, 77));
        for (i, spot) in game.tree().spots.iter().enumerate() {
            let played = |strategy: &[f64]| -> f64 {
                let of = |class: HandClass| {
                    strategy[spot.at + class.index() * 2 + 1] * class.combos().count() as f64
                };
                HandClass::all().map(of).sum::<f64>() / 13.26
            };
            print!("  ponto {i}: {:.1}% e {:.1}%", played(published), played(ours));
        }
        println!();
    }
}

fn scale(players: usize, rounds: u64, deals: u64) {
    let game = Preflop::push_fold(&table(players, 10)).unwrap();
    let tree = game.tree();
    println!(
        "{players} jogadores: {} pontos de decisão, {} finais",
        tree.spots.len(),
        tree.ends
    );
    println!(
        "  {} frequências, {:.1} MB",
        tree.size(),
        (tree.size() * 16) as f64 / 1e6
    );
    let start = Instant::now();
    // Duas sementes: se a solução fosse única e precisa, seriam iguais.
    let [a, b] = std::thread::scope(|scope| {
        [1, 2]
            .map(|seed| {
                scope.spawn({
                    let game = &game;
                    move || solve(game, rounds, Weighting::Linear, seed)
                })
            })
            .map(|task| task.join().unwrap())
    });
    println!("  {rounds} rodadas em {:.1?}", start.elapsed());
    let start = Instant::now();
    show("semente 1", &measure(&game, &a, deals, 77));
    println!("  medida em {:.1?}", start.elapsed());
    let first = &tree.spots[0];
    let difference: f64 = (0..CLASSES)
        .map(|hand| (a[first.at + hand * 2] - b[first.at + hand * 2]).abs())
        .sum();
    println!(
        "  primeiro a agir, diferença média entre sementes: {:.2} pontos",
        difference / CLASSES as f64 * 100.0
    );
}

/// Tamanho da árvore com raises, sem montar as mãos.
fn count(betting: &Betting, totals: &mut [u64; 4]) {
    match betting.stage() {
        Stage::Turn(_) => {
            let actions = betting.actions();
            if actions.len() > 1 {
                totals[0] += 1;
                totals[3] += (actions.len() * CLASSES) as u64;
            }
            actions
                .into_iter()
                .for_each(|action| count(&betting.after(action), totals));
        }
        Stage::Flop => totals[1] += 1,
        _ => totals[2] += 1,
    }
}

fn trees(stack: i64) {
    for (raises, most_in) in [
        (vec![2200], 3),
        (vec![2200], 4),
        (vec![2200, 5000], 3),
        (vec![2200, 7000, 16000], 3),
        (vec![2200, 7000, 16000], 4),
    ] {
        let menu = Menu {
            limp: Limp::SmallBlind,
            raises,
            all_in: true,
            most_in,
            flat_calls: true,
            postflop: None,
        };
        let table = table(9, stack);
        let mut totals = [0; 4];
        count(&Betting::new(&table, &menu), &mut totals);
        let [choices, flops, ends, size] = totals;
        // Arrependimento e média, 8 bytes cada.
        let memory = (size * 16) as f64 / 1e9;
        println!(
            "raises {:?}, até {most_in} no pote: {choices} decisões, {flops} flops, {ends} finais, {memory:.2} GB",
            menu.raises
        );
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let numbers: Vec<u64> = args
        .iter()
        .skip(1)
        .map(|text| text.parse().expect("números inteiros"))
        .collect();
    match (args.first().map(String::as_str), &numbers[..]) {
        (Some("comparar"), &[rounds, deals]) => compare(rounds, deals),
        (Some("escala"), &[players, rounds, deals]) => scale(players as usize, rounds, deals),
        (Some("arvore"), &[stack]) => trees(stack as i64),
        _ => panic!("veja o uso no começo do arquivo"),
    }
}
