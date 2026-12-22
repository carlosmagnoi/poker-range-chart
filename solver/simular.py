"""Confere a solução jogando mãos completas, sem reaproveitar nada de pushfold3.c.

Uso: python3 solver/simular.py <solucao.json> <mãos por stack e processo> [semente] [stacks...]
Compara o ganho médio de cada jogador com o valor calculado pelo solver.
"""
import json, math, random, sys
from collections import Counter
from multiprocessing import Pool

RANKS = '23456789TJQKA'

def rank7(cards):
    ranks = sorted((c // 4 for c in cards), reverse=True)
    def straight(values):
        values = set(values) | ({-1} if 12 in values else set())
        return next((top for top in range(12, 2, -1) if all(top - i in values for i in range(5))), None)
    suit, amount = Counter(c % 4 for c in cards).most_common(1)[0]
    if amount >= 5:
        flush = sorted((c // 4 for c in cards if c % 4 == suit), reverse=True)
        top = straight(flush)
        return (8, top) if top is not None else (5, *flush[:5])
    groups = sorted(Counter(ranks).items(), key=lambda item: (-item[1], -item[0]))
    (first, n), (second, m) = groups[0], groups[1]
    others = lambda *used: [r for r in ranks if r not in used]
    if n == 4: return (7, first, others(first)[0])
    if n == 3 and m >= 2: return (6, first, max(r for r, k in groups[1:] if k >= 2))
    top = straight(ranks)
    if top is not None: return (4, top)
    if n == 3: return (3, first, *others(first)[:2])
    if n == 2 and m == 2: return (2, first, second, others(first, second)[0])
    if n == 2: return (1, first, *others(first)[:3])
    return (0, *ranks[:5])

def name(a, b):
    high, low = max(a, b), min(a, b)
    ranks = RANKS[high // 4] + RANKS[low // 4]
    return ranks if high // 4 == low // 4 else ranks + ('s' if high % 4 == low % 4 else 'o')

def play(rng, stack, spots):
    deck = rng.sample(range(52), 11)
    cards = [deck[0:2], deck[2:4], deck[4:6]]
    hand = [name(*c) for c in cards]
    does = lambda key, p: rng.random() * 100 < spots[key][hand[p]][0]
    live = [0, 0.5, 1]  # apostas na mesa; o ante do BB está só em `dead`
    dead, folded = 1, set()
    btn = does('btn-push', 0)
    if btn: live[0] = stack
    else: folded.add(0)
    if does('sb-vs-btn' if btn else 'sb-push', 1): live[1] = stack
    else: folded.add(1)
    if len(folded) < 2:
        if does('bb-overcall' if not folded else 'bb-vs-sb' if 0 in folded else 'bb-vs-btn', 2): live[2] = stack - 1
        else: folded.add(2)
    won = [-x for x in live]
    won[2] -= 1
    score = {p: rank7(cards[p] + deck[6:]) for p in range(3) if p not in folded}
    # Distribui o pote camada por camada, como em uma mesa real.
    level, extra = 0, dead
    for top in sorted(set(x for x in live if x > 0)):
        pot = sum(min(x, top) - min(x, level) for x in live) + extra
        able = [p for p in score if live[p] >= top]
        best = max(score[p] for p in able)
        winners = [p for p in able if score[p] == best]
        for p in winners: won[p] += pot / len(winners)
        level, extra = top, 0
    return won

def run(job):
    seed, stack, spots, hands = job
    rng = random.Random(seed)
    total, square = [0.0] * 3, [0.0] * 3
    for _ in range(hands):
        for p, x in enumerate(play(rng, stack, spots)):
            total[p] += x
            square[p] += x * x
    return total, square

if __name__ == '__main__':
    solutions, hands = json.load(open(sys.argv[1])), int(sys.argv[2])
    seed = sys.argv[3] if len(sys.argv) > 3 else '0'
    chosen = [float(x) for x in sys.argv[4:]]
    worst = 0
    with Pool(4) as pool:
        for s in solutions:
            if chosen and s['stack'] not in chosen: continue
            parts = pool.map(run, [(f"{seed}-{s['stack']}-{i}", s['stack'], s['spots'], hands) for i in range(4)])
            n = hands * 4
            expected = [*s['value'], -sum(s['value'])]
            line = []
            for p, seat in enumerate(('BTN', 'SB', 'BB')):
                mean = sum(t[p] for t, _ in parts) / n
                error = math.sqrt((sum(q[p] for _, q in parts) / n - mean * mean) / n)
                worst = max(worst, abs(mean - expected[p]) / error)
                line.append(f'{seat} {mean:+.4f} (solver {expected[p]:+.4f}, erro {error:.4f})')
            print(f"{s['stack']:>3} BB:", ', '.join(line), flush=True)
    print(f'maior desvio: {worst:.1f} erros padrão')
