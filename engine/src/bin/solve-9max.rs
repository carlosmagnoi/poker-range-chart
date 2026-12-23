//! Pré-flop de 9 jogadores com open de 2,2 BB, por CFR de amostragem.
//!
//!   cargo run --release --bin solve-9max -- <stack em BB> <milhões de rodadas> <milhões de sorteios> <semente> <jogadores no pote> [3-bet em milésimos de BB, ou 0 para um jogo sem flop]
//!
//! Imprime JSON com o ganho possível de cada jogador e as decisões até a primeira resposta ao raise.

use poker_engine::betting::{Action, Limp, Menu};
use poker_engine::deviation::measure;
use poker_engine::hands::CLASSES;
use poker_engine::mccfr::{Weighting, solve};
use poker_engine::multiway::{Choice, Preflop};
use poker_engine::public::DealtGame;
use poker_engine::table::{Ante, BIG_BLIND, Table};

const SEATS: [&str; 9] = ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"];
/// Frequências publicadas com 0,1% de resolução. O erro é medido depois de arredondar.
const STEPS: f64 = 1000.0;

fn name(action: Action) -> String {
    match action {
        Action::Fold => "fold".into(),
        Action::Check => "check".into(),
        Action::Call => "call".into(),
        Action::AllIn => "allin".into(),
        Action::Raise(size) => format!("raise{size}"),
    }
}

/// Arredonda cada mão mantendo a soma: a sobra fica com a ação mais frequente.
fn round(mix: &mut [f64]) {
    mix.iter_mut().for_each(|p| *p = (*p * STEPS).round() / STEPS);
    let rest = 1.0 - mix.iter().sum::<f64>();
    let most = (0..mix.len()).fold(0, |best, i| if mix[i] > mix[best] { i } else { best });
    mix[most] += rest;
}

/// Ações antes da decisão, sem os folds.
fn played(choice: &Choice) -> Vec<(usize, Action)> {
    choice
        .history
        .iter()
        .copied()
        .filter(|(_, action)| *action != Action::Fold)
        .collect()
}

fn main() {
    let args: Vec<u64> = std::env::args()
        .skip(1)
        .map(|text| text.parse().expect("números inteiros"))
        .collect();
    let [stack, rounds, deals, seed, most_in, extra @ ..] = &args[..] else {
        panic!("veja o uso no começo do arquivo")
    };
    // Zero no lugar da 3-bet: sem limp e sem call no raise, para comparar com um jogo que não tem flop.
    let flat_calls = extra != [0];
    let limp = if flat_calls {
        Limp::SmallBlind
    } else {
        Limp::Nobody
    };
    let raises = [2200]
        .into_iter()
        .chain(extra.iter().filter(|&&size| size > 0).map(|&size| size as i64))
        .collect();
    let menu = Menu {
        limp,
        raises,
        all_in: true,
        most_in: *most_in as usize,
        flat_calls,
    };
    let stacks = vec![*stack as i64 * BIG_BLIND; 9];
    let table = Table {
        stacks,
        small_blind: 500,
        ante: Ante::BigBlind(BIG_BLIND),
    };
    let game = Preflop::new(&table, &menu).expect("mesa inválida");
    let tree = game.tree();
    let mut strategy = solve(&game, rounds * 1_000_000, Weighting::Linear, *seed);
    for spot in &tree.spots {
        strategy[spot.at..spot.at + CLASSES * spot.actions]
            .chunks_mut(spot.actions)
            .for_each(round);
    }
    let result = measure(&game, &strategy, deals * 1_000_000, 77);
    let list = |values: &mut dyn Iterator<Item = f64>| {
        values.map(|v| format!("{v:.6}")).collect::<Vec<_>>().join(",")
    };
    println!(
        "{{\"stack\":{stack},\"rounds\":{rounds}000000,\"deals\":{deals}000000,\"seed\":{seed},\"mostIn\":{most_in},"
    );
    println!(" \"decisions\":{},\"flops\":{},", tree.spots.len(), game.flops);
    println!(
        " \"low\":[{}],",
        list(&mut result.gains.iter().map(|gain| gain.low))
    );
    println!(
        " \"high\":[{}],",
        list(&mut result.gains.iter().map(|gain| gain.high))
    );
    println!(" \"values\":[{}],", list(&mut result.values.iter().copied()));
    let spots = tree.spots.iter().zip(&game.choices).filter_map(|(spot, choice)| {
        let before = played(choice);
        // Uma aposta, sem ninguém no meio, ou a resposta do primeiro a apostar.
        let simple = before.len() <= 1 || before.len() == 2 && before[0].0 == spot.player;
        simple.then(|| {
            let before: Vec<String> = before
                .iter()
                .map(|(seat, action)| format!("\"{} {}\"", SEATS[*seat], name(*action)))
                .collect();
            let actions: Vec<String> = choice
                .actions
                .iter()
                .map(|&action| format!("\"{}\"", name(action)))
                .collect();
            let hands: Vec<String> = strategy[spot.at..spot.at + CLASSES * spot.actions]
                .chunks(spot.actions)
                .map(|mix| {
                    format!(
                        "[{}]",
                        mix.iter()
                            .map(|p| format!("{:.1}", p * 100.0))
                            .collect::<Vec<_>>()
                            .join(",")
                    )
                })
                .collect();
            format!(
                "  {{\"seat\":\"{}\",\"before\":[{}],\"actions\":[{}],\"hands\":[{}]}}",
                SEATS[spot.player],
                before.join(","),
                actions.join(","),
                hands.join(",")
            )
        })
    });
    println!(" \"spots\":[\n{}\n ]}}", spots.collect::<Vec<_>>().join(",\n"));
}
