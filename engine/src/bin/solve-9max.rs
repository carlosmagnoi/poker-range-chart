//! Mesa de 9 com open de 2,2 BB, por CFR de amostragem.
//!
//!   cargo run --release --bin solve-9max -- stack=20 rodadas=150 sorteios=200 semente=1
//!
//! Rodadas, sorteios e treino em milhões. Outras opções, com o valor padrão:
//!   partes=1     soluções independentes, em paralelo, cuja média é o resultado; cada uma joga todas as rodadas
//!   entram=3     jogadores no pote antes do flop
//!   raise3=0     3-bet em milésimos de BB, além do all-in; 0 para só all-in
//!   aposta=50    aposta depois do flop, em % do pote; 0 para nenhuma, e o pote vai direto ao river
//!   aposta2=0    segundo tamanho de aposta
//!   potes=3      jogadores, no máximo, em um pote com apostas depois do flop
//!   grupos=20    grupos de força no flop e no turn, cada um dividido em 3 de potencial; o dobro no river
//!   semflop=0    1 para um jogo sem limp e sem call no raise, em que ninguém vê o flop
//!   treino=5     rodadas do adversário treinado contra cada posição; 0 para não treinar
//!
//! Imprime JSON com o ganho possível de cada jogador e as decisões até a primeira resposta ao raise.

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use poker_engine::betting::{Action, Limp, Menu, Postflop};
use poker_engine::buckets::{Buckets, Detail};
use poker_engine::deviation::{compare, measure};
use poker_engine::hands::CLASSES;
use poker_engine::mccfr::{Weighting, exploit, solve_parts};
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

/// O que cada posição ganha com uma estratégia treinada contra as outras oito, e o erro padrão.
fn train(game: &Preflop, strategy: &[f64], rounds: u64, deals: u64) -> Vec<(f64, f64)> {
    let next = AtomicUsize::new(0);
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get());
    let mut found = std::thread::scope(|scope| {
        let work = || {
            let mut found = Vec::new();
            loop {
                let player = next.fetch_add(1, Ordering::Relaxed);
                if player >= SEATS.len() {
                    return found;
                }
                let changed = exploit(game, strategy, player, rounds, 1000 + player as u64);
                found.push((
                    player,
                    compare(game, strategy, &changed, player, deals, 2000 + player as u64),
                ));
            }
        };
        let tasks: Vec<_> = (0..threads).map(|_| scope.spawn(work)).collect();
        tasks
            .into_iter()
            .flat_map(|task| task.join().unwrap())
            .collect::<Vec<_>>()
    });
    found.sort_by_key(|&(player, _)| player);
    found.into_iter().map(|(_, gain)| gain).collect()
}

fn main() {
    let mut options: HashMap<&str, i64> = HashMap::from([
        ("stack", 20),
        ("rodadas", 1),
        ("sorteios", 4),
        ("semente", 1),
        ("partes", 1),
        ("entram", 3),
        ("raise3", 0),
        ("aposta", 50),
        ("aposta2", 0),
        ("potes", 3),
        ("grupos", 20),
        ("semflop", 0),
        ("treino", 5),
    ]);
    let args: Vec<String> = std::env::args().skip(1).collect();
    for arg in &args {
        let (name, value) = arg.split_once('=').expect("use nome=valor");
        *options
            .get_mut(name)
            .unwrap_or_else(|| panic!("opção desconhecida: {name}")) = value.parse().unwrap();
    }
    let get = |name: &str| options[name];
    let million = |name: &str| get(name) as u64 * 1_000_000;
    let no_flop = get("semflop") == 1;
    let sizes = |names: &[&str]| {
        names
            .iter()
            .map(|name| get(name))
            .filter(|&size| size > 0)
            .collect::<Vec<_>>()
    };
    let bets = if no_flop {
        vec![]
    } else {
        sizes(&["aposta", "aposta2"])
    };
    let menu = Menu {
        limp: if no_flop { Limp::Nobody } else { Limp::SmallBlind },
        raises: [2200].into_iter().chain(sizes(&["raise3"])).collect(),
        all_in: true,
        most_in: get("entram") as usize,
        flat_calls: !no_flop,
        postflop: (!bets.is_empty()).then(|| Postflop {
            bets,
            most_in: get("potes") as usize,
        }),
    };
    let stacks = vec![get("stack") * BIG_BLIND; 9];
    let table = Table {
        stacks,
        small_blind: 500,
        ante: Ante::BigBlind(BIG_BLIND),
    };
    let groups = get("grupos") as usize;
    let detail = Detail {
        strength: groups,
        potential: 3,
        river: groups * 2,
    };
    let clock = std::time::Instant::now();
    let buckets = menu.postflop.is_some().then(|| Arc::new(Buckets::new(detail)));
    let game = Preflop::with_buckets(&table, &menu, buckets).expect("mesa inválida");
    let tree = game.tree();
    eprintln!(
        "{} decisões, {} frequências, pronto em {:.0?}",
        tree.spots.len(),
        tree.size(),
        clock.elapsed()
    );
    // Sementes diferentes nunca repetem uma parte.
    let seeds: Vec<u64> = (0..get("partes") as u64)
        .map(|part| get("semente") as u64 + part * 1_000_000)
        .collect();
    let mut strategy = solve_parts(&game, million("rodadas"), Weighting::Linear, &seeds);
    for spot in &tree.spots {
        strategy[spot.at..spot.at + spot.hands * spot.actions]
            .chunks_mut(spot.actions)
            .for_each(round);
    }
    eprintln!("resolvido em {:.0?}", clock.elapsed());
    let result = measure(&game, &strategy, million("sorteios"), 77);
    eprintln!("medido em {:.0?}", clock.elapsed());
    let trained = match million("treino") {
        0 => vec![],
        rounds => train(&game, &strategy, rounds, million("sorteios") / 4),
    };
    eprintln!("treinado em {:.0?}", clock.elapsed());
    let list = |values: &mut dyn Iterator<Item = f64>| {
        values.map(|v| format!("{v:.6}")).collect::<Vec<_>>().join(",")
    };
    let mut names: Vec<_> = options
        .iter()
        .map(|(name, value)| format!("\"{name}\":{value}"))
        .collect();
    names.sort();
    println!("{{\"options\":{{{}}},", names.join(","));
    println!(" \"decisions\":{},\"flops\":{},", tree.spots.len(), game.flops);
    println!(
        " \"low\":[{}],",
        list(&mut result.gains.iter().map(|gain| gain.low))
    );
    println!(
        " \"high\":[{}],",
        list(&mut result.gains.iter().map(|gain| gain.high))
    );
    println!(" \"trained\":[{}],", list(&mut trained.iter().map(|gain| gain.0)));
    println!(
        " \"trainedError\":[{}],",
        list(&mut trained.iter().map(|gain| gain.1))
    );
    println!(" \"values\":[{}],", list(&mut result.values.iter().copied()));
    let spots = tree.spots.iter().zip(&game.choices).filter_map(|(spot, choice)| {
        if spot.street > 0 {
            return None;
        }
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
