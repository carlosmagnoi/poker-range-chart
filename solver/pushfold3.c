// Push/fold para 3 jogadores (BTN, SB, BB) em Chip EV, com stacks iguais e ante pago pelo BB.
//
//   gcc -Ofast -march=native -pthread solver/pushfold3.c -o /tmp/pushfold3 -lm
//   /tmp/pushfold3 tabela <amostras> <semente> <arquivo>      equities de 3 mãos, por Monte Carlo
//   /tmp/pushfold3 resolver <tabela> <conferência> <iterações> <stacks...>
//                                                              imprime JSON; a margem de erro usa a segunda tabela
//   /tmp/pushfold3 conferir                                   compara o avaliador com contagens conhecidas
//
// Jogo resolvido: cada um só pode ir all-in (ou pagar) ou desistir. SB 0,5; BB 1; ante 1 do BB.
// As combinações possíveis são contadas com as três mãos, inclusive a de quem desistiu.
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define N 169
#define CUBE ((size_t)N * N * N)
#define AT(a, b, c) (((size_t)(a) * N + (b)) * N + (c))
#define THREADS 4

static const char RANKS[] = "23456789TJQKA";
static char names[N][4];
static int combos[N][12][2], combo_count[N];

// ---------- mãos ----------

static void build_hands(void) {
  int id = 0;
  // Mesma ordem da matriz do app: linhas e colunas de A a 2.
  for (int row = 0; row < 13; row++)
    for (int col = 0; col < 13; col++, id++) {
      int high = 12 - (row < col ? row : col), low = 12 - (row < col ? col : row), n = 0;
      sprintf(names[id], "%c%c%s", RANKS[high], RANKS[low], row == col ? "" : col > row ? "s" : "o");
      for (int s = 0; s < 4; s++)
        for (int t = 0; t < 4; t++) {
          if (row == col ? t <= s : col > row ? s != t : s == t) continue;
          combos[id][n][0] = high * 4 + s;
          combos[id][n++][1] = low * 4 + t;
        }
      combo_count[id] = n;
    }
}

// ---------- avaliador de 7 cartas ----------

static uint8_t straight_of[8192];
static uint16_t top_of[8192][6]; // máscara com as k cartas mais altas

static void build_tables(void) {
  for (int m = 0; m < 8192; m++) {
    for (int high = 12; high >= 3 && !straight_of[m]; high--) {
      int need = high == 3 ? 0x100F : 0x1F << (high - 4);
      if ((m & need) == need) straight_of[m] = high;
    }
    int left = m;
    for (int k = 1, mask = 0; k <= 5; k++) {
      if (left) {
        int bit = 1 << (31 - __builtin_clz(left));
        mask |= bit;
        left ^= bit;
      }
      top_of[m][k] = mask;
    }
  }
}

static inline int high_bit(int m) { return 31 - __builtin_clz(m); }

/** Quanto maior, melhor. Categoria nos bits altos, desempate nos baixos. */
static inline uint32_t evaluate(const int suits[4]) {
  int a = suits[0], b = suits[1], c = suits[2], d = suits[3];
  int any = a | b | c | d;
  for (int s = 0; s < 4; s++)
    if (__builtin_popcount(suits[s]) >= 5)
      return straight_of[suits[s]] ? 8u << 26 | straight_of[suits[s]] : 5u << 26 | top_of[suits[s]][5];
  int four = a & b & c & d;
  if (four) return 7u << 26 | high_bit(four) << 13 | top_of[any ^ four][1];
  int two = (a & b) | (a & c) | (a & d) | (b & c) | (b & d) | (c & d);
  int three = (a & b & c) | (a & b & d) | (a & c & d) | (b & c & d);
  if (three) {
    int t = high_bit(three), rest = two & ~(1 << t);
    if (rest) return 6u << 26 | t << 13 | high_bit(rest);
    if (straight_of[any]) return 4u << 26 | straight_of[any];
    return 3u << 26 | t << 13 | top_of[any & ~(1 << t)][2];
  }
  if (straight_of[any]) return 4u << 26 | straight_of[any];
  if (two) {
    int pairs = top_of[two][2];
    if (__builtin_popcount(two) >= 2) return 2u << 26 | pairs << 13 | top_of[any & ~pairs][1];
    return 1u << 26 | two << 13 | top_of[any ^ two][3];
  }
  return top_of[any][5];
}

static void check_evaluator(void) {
  // Frequência de cada categoria em todas as C(52,7) = 133.784.560 mãos.
  static const long expected[9] = {23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584};
  long seen[9] = {0};
  int s[4];
  for (int a = 0; a < 46; a++) for (int b = a + 1; b < 47; b++) for (int c = b + 1; c < 48; c++)
  for (int d = c + 1; d < 49; d++) for (int e = d + 1; e < 50; e++) for (int f = e + 1; f < 51; f++) {
    memset(s, 0, sizeof s);
    s[a & 3] |= 1 << (a >> 2); s[b & 3] |= 1 << (b >> 2); s[c & 3] |= 1 << (c >> 2);
    s[d & 3] |= 1 << (d >> 2); s[e & 3] |= 1 << (e >> 2); s[f & 3] |= 1 << (f >> 2);
    for (int g = f + 1; g < 52; g++) {
      s[g & 3] ^= 1 << (g >> 2);
      seen[evaluate(s) >> 26]++;
      s[g & 3] ^= 1 << (g >> 2);
    }
  }
  int ok = 1;
  for (int i = 0; i < 9; i++) ok &= seen[i] == expected[i];
  printf("avaliador: %s\n", ok ? "confere em todas as 133.784.560 mãos" : "ERRO");
}

// ---------- tabela de equities ----------

/** share[a,b,c]: parte do pote triplo que cabe a `a`. duel[a,b,c]: `a` contra `b`, com `c` fora do baralho. */
static float *share, *duel;
/** A mesma coisa em uma tabela independente, que a solução nunca viu. */
static float *other_share, *other_duel;
/** Maneiras de distribuir as três mãos ao mesmo tempo. */
static float *ways;
static long samples;
static uint64_t seed;
static int next_row;

static inline uint64_t mix(uint64_t *x) {
  uint64_t z = (*x += 0x9E3779B97F4A7C15ull);
  z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
  z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
  return z ^ (z >> 31);
}
static inline uint32_t below(uint64_t *rng, uint32_t n) { return (uint64_t)(uint32_t)(mix(rng) >> 32) * n >> 32; }

static void sample_triple(int a, int b, int c) {
  int deals[1728][3], count = 0;
  for (int i = 0; i < combo_count[a]; i++) for (int j = 0; j < combo_count[b]; j++) for (int k = 0; k < combo_count[c]; k++) {
    uint64_t used = 0;
    const int *h[3] = {combos[a][i], combos[b][j], combos[c][k]};
    for (int p = 0; p < 3; p++) used |= 1ull << h[p][0] | 1ull << h[p][1];
    if (__builtin_popcountll(used) == 6) deals[count][0] = i, deals[count][1] = j, deals[count++][2] = k;
  }
  double pot[3] = {0}, win[3][3] = {{0}};
  uint64_t rng = seed ^ (AT(a, b, c) * 0xD1342543DE82EF95ull);
  for (long n = 0; count && n < samples; n++) {
    const int *d = deals[below(&rng, count)];
    const int *h[3] = {combos[a][d[0]], combos[b][d[1]], combos[c][d[2]]};
    uint64_t used = 0;
    int board[4] = {0};
    for (int p = 0; p < 3; p++) used |= 1ull << h[p][0] | 1ull << h[p][1];
    for (int k = 0; k < 5;) {
      int card = below(&rng, 52);
      if (used >> card & 1) continue;
      used |= 1ull << card;
      board[card & 3] |= 1 << (card >> 2);
      k++;
    }
    uint32_t v[3], best = 0;
    for (int p = 0; p < 3; p++) {
      int s[4] = {board[0], board[1], board[2], board[3]};
      s[h[p][0] & 3] |= 1 << (h[p][0] >> 2);
      s[h[p][1] & 3] |= 1 << (h[p][1] >> 2);
      v[p] = evaluate(s);
      if (v[p] > best) best = v[p];
    }
    int winners = (v[0] == best) + (v[1] == best) + (v[2] == best);
    for (int p = 0; p < 3; p++) {
      if (v[p] == best) pot[p] += 1.0 / winners;
      for (int q = 0; q < 3; q++) win[p][q] += v[p] > v[q] ? 1 : v[p] == v[q] ? 0.5 : 0;
    }
  }
  // Uma amostra serve às seis ordens das mesmas três mãos.
  const int id[3] = {a, b, c}, order[6][3] = {{0, 1, 2}, {0, 2, 1}, {1, 0, 2}, {1, 2, 0}, {2, 0, 1}, {2, 1, 0}};
  for (int o = 0; o < 6; o++) {
    const int *p = order[o];
    size_t at = AT(id[p[0]], id[p[1]], id[p[2]]);
    ways[at] = count;
    share[at] = count ? pot[p[0]] / samples : 0;
    duel[at] = count ? win[p[0]][p[1]] / samples : 0;
  }
}

static void *table_worker(void *unused) {
  (void)unused;
  for (int a; (a = __sync_fetch_and_add(&next_row, 1)) < N;)
    for (int b = a; b < N; b++)
      for (int c = b; c < N; c++) sample_triple(a, b, c);
  return NULL;
}

// ---------- solução ----------

enum { BTN_PUSH, SB_PUSH, SB_CALL, BB_CALL_BTN, BB_CALL_SB, BB_OVERCALL, SPOTS };
static const int PLAYER[SPOTS] = {0, 1, 1, 2, 2, 2};
static const char *KEYS[SPOTS] = {"btn-push", "sb-push", "sb-vs-btn", "bb-vs-btn", "bb-vs-sb", "bb-overcall"};

typedef double Strategy[SPOTS][N];

typedef struct { int from, to; double stack; const Strategy *s; Strategy gain; double reach[SPOTS][N]; double value[3]; } Job;

/** Ganho de cada ação sobre o fold, em BB, somado sobre as distribuições possíveis. */
static void *evaluate_rows(void *arg) {
  Job *job = arg;
  const Strategy *s = job->s;
  const double S = job->stack;
  for (int a = job->from; a < job->to; a++) {
    const double push = (*s)[BTN_PUSH][a];
    for (int b = 0; b < N; b++) {
      const double call = (*s)[SB_CALL][b], steal = (*s)[SB_PUSH][b];
      for (int c = 0; c < N; c++) {
        const double w = ways[AT(a, b, c)];
        if (w == 0) continue;
        const double over = (*s)[BB_OVERCALL][c], vs_btn = (*s)[BB_CALL_BTN][c], vs_sb = (*s)[BB_CALL_SB][c];
        const double main3 = 3 * S - 2;
        // Resultado da mão para cada um, em BB. Fold: BTN 0, SB -0,5, BB -2 (blind e ante).
        const double btn3 = share[AT(a, b, c)] * main3 + duel[AT(a, b, c)] * 2 - S;
        const double sb3 = share[AT(b, a, c)] * main3 + duel[AT(b, a, c)] * 2 - S;
        const double bb3 = share[AT(c, a, b)] * main3 - S;
        const double btn_sb = duel[AT(a, b, c)] * (2 * S + 2) - S, sb_btn = duel[AT(b, a, c)] * (2 * S + 2) - S;
        const double btn_bb = duel[AT(a, c, b)] * (2 * S - 0.5) - (S - 1), bb_btn = duel[AT(c, a, b)] * (2 * S - 0.5) - S;
        const double sb_bb = duel[AT(b, c, a)] * (2 * S - 1) - (S - 1), bb_sb = duel[AT(c, b, a)] * (2 * S - 1) - S;

        const double btn_ev = call * (over * btn3 + (1 - over) * btn_sb) + (1 - call) * (vs_btn * btn_bb + (1 - vs_btn) * 2.5);
        const double sb_call_ev = over * sb3 + (1 - over) * sb_btn, sb_push_ev = vs_sb * sb_bb + (1 - vs_sb) * 2;
        job->gain[BTN_PUSH][a] += w * btn_ev;
        job->reach[BTN_PUSH][a] += w;
        job->gain[SB_CALL][b] += w * push * (sb_call_ev + 0.5);
        job->reach[SB_CALL][b] += w * push;
        job->gain[SB_PUSH][b] += w * (1 - push) * (sb_push_ev + 0.5);
        job->reach[SB_PUSH][b] += w * (1 - push);
        job->gain[BB_OVERCALL][c] += w * push * call * (bb3 + 2);
        job->reach[BB_OVERCALL][c] += w * push * call;
        job->gain[BB_CALL_BTN][c] += w * push * (1 - call) * (bb_btn + 2);
        job->reach[BB_CALL_BTN][c] += w * push * (1 - call);
        job->gain[BB_CALL_SB][c] += w * (1 - push) * steal * (bb_sb + 2);
        job->reach[BB_CALL_SB][c] += w * (1 - push) * steal;
      }
    }
  }
  return NULL;
}

static double all_ways;

static void compute_gains(double stack, const Strategy *s, Strategy gain, Strategy reach) {
  static Job jobs[THREADS];
  pthread_t threads[THREADS];
  memset(jobs, 0, sizeof jobs);
  for (int t = 0; t < THREADS; t++) {
    jobs[t].from = N * t / THREADS, jobs[t].to = N * (t + 1) / THREADS, jobs[t].stack = stack, jobs[t].s = s;
    pthread_create(&threads[t], NULL, evaluate_rows, &jobs[t]);
  }
  memset(gain, 0, sizeof(Strategy));
  memset(reach, 0, sizeof(Strategy));
  for (int t = 0; t < THREADS; t++) {
    pthread_join(threads[t], NULL);
    for (int d = 0; d < SPOTS; d++)
      for (int h = 0; h < N; h++) gain[d][h] += jobs[t].gain[d][h], reach[d][h] += jobs[t].reach[d][h];
  }
}

/** Quanto cada jogador ganharia por mão, em BB, trocando sozinho para a melhor resposta. */
static void exploitability(double stack, const Strategy *s, double out[3], Strategy gain, Strategy reach) {
  compute_gains(stack, s, gain, reach);
  out[0] = out[1] = out[2] = 0;
  for (int d = 0; d < SPOTS; d++)
    for (int h = 0; h < N; h++) {
      const double g = gain[d][h];
      out[PLAYER[d]] += ((g > 0 ? g : 0) - (*s)[d][h] * g) / all_ways;
    }
}

static void swap_tables(void) {
  float *t = share;
  share = other_share, other_share = t;
  t = duel, duel = other_duel, other_duel = t;
}

static void solve(double stack, int iterations, int first) {
  static Strategy current, average, gain, reach;
  static double regret[SPOTS][N][2];
  memset(regret, 0, sizeof regret);
  memset(average, 0, sizeof average);
  for (int d = 0; d < SPOTS; d++) for (int h = 0; h < N; h++) current[d][h] = 0.5;
  double total = 0;
  // CFR+ com um jogador atualizado por vez e média que dá mais peso ao final.
  for (int i = 1; i <= iterations; i++) {
    for (int p = 0; p < 3; p++) {
      compute_gains(stack, (const Strategy *)&current, gain, reach);
      for (int d = 0; d < SPOTS; d++) {
        if (PLAYER[d] != p) continue;
        for (int h = 0; h < N; h++) {
          const double g = gain[d][h] / all_ways, value = current[d][h] * g;
          regret[d][h][0] = fmax(0, regret[d][h][0] + g - value);
          regret[d][h][1] = fmax(0, regret[d][h][1] - value);
          const double sum = regret[d][h][0] + regret[d][h][1];
          current[d][h] = sum > 0 ? regret[d][h][0] / sum : 0.5;
        }
      }
    }
    const double weight = (double)i * i;
    total += weight;
    for (int d = 0; d < SPOTS; d++) for (int h = 0; h < N; h++) average[d][h] += weight * current[d][h];
  }
  // Uma casa decimal em %. A margem de erro abaixo é medida já com o arredondamento.
  for (int d = 0; d < SPOTS; d++) for (int h = 0; h < N; h++) average[d][h] = round(average[d][h] / total * 1000) / 1000;
  double loss[3], drift = 0;
  static Strategy check;
  swap_tables();
  exploitability(stack, (const Strategy *)&average, loss, check, reach);
  swap_tables();
  compute_gains(stack, (const Strategy *)&average, gain, reach);
  for (int d = 0; d < SPOTS; d++) for (int h = 0; h < N; h++) drift = fmax(drift, fabs(gain[d][h] - check[d][h]) / reach[d][h]);
  // Valor do jogo para BTN e SB. O do BB é o que falta para somar zero.
  double value[2] = {0, -0.5};
  for (int d = 0; d < SPOTS; d++)
    for (int h = 0; h < N; h++) if (PLAYER[d] < 2) value[PLAYER[d]] += average[d][h] * gain[d][h] / all_ways;
  fprintf(stderr, "%g BB: ganho possível BTN %.6f SB %.6f BB %.6f; EV difere no máximo %.4f entre as tabelas\n", stack, loss[0], loss[1], loss[2], drift);
  printf("%s{\"stack\":%g,\"loss\":[%.7f,%.7f,%.7f],\"drift\":%.5f,\"value\":[%.5f,%.5f],\"spots\":{", first ? "" : ",\n", stack, loss[0], loss[1], loss[2], drift, value[0], value[1]);
  for (int d = 0; d < SPOTS; d++) {
    printf("%s\"%s\":{", d ? "," : "", KEYS[d]);
    for (int h = 0; h < N; h++) printf("%s\"%s\":[%.1f,%.4f]", h ? "," : "", names[h], average[d][h] * 100, gain[d][h] / reach[d][h]);
    printf("}");
  }
  printf("}}");
}

static int read_table(const char *path) {
  FILE *f = fopen(path, "rb");
  int ok = f && fread(share, 4, CUBE, f) == CUBE && fread(duel, 4, CUBE, f) == CUBE && fread(ways, 4, CUBE, f) == CUBE;
  if (f) fclose(f);
  return ok;
}

int main(int argc, char **argv) {
  build_hands();
  build_tables();
  if (argc == 2 && !strcmp(argv[1], "conferir")) return check_evaluator(), 0;
  share = calloc(CUBE, sizeof(float)), duel = calloc(CUBE, sizeof(float)), ways = calloc(CUBE, sizeof(float));
  if (argc == 5 && !strcmp(argv[1], "tabela")) {
    samples = atol(argv[2]), seed = strtoull(argv[3], NULL, 10);
    pthread_t threads[THREADS];
    for (int t = 0; t < THREADS; t++) pthread_create(&threads[t], NULL, table_worker, NULL);
    for (int t = 0; t < THREADS; t++) pthread_join(threads[t], NULL);
    FILE *f = fopen(argv[4], "wb");
    int ok = f && fwrite(share, 4, CUBE, f) == CUBE && fwrite(duel, 4, CUBE, f) == CUBE && fwrite(ways, 4, CUBE, f) == CUBE;
    return !ok || fclose(f);
  }
  if (argc >= 6 && !strcmp(argv[1], "resolver")) {
    other_share = calloc(CUBE, sizeof(float)), other_duel = calloc(CUBE, sizeof(float));
    if (!read_table(argv[3])) return 1;
    swap_tables();
    if (!read_table(argv[2])) return 1;
    for (size_t i = 0; i < CUBE; i++) all_ways += ways[i];
    fprintf(stderr, "distribuições: %.0f\n", all_ways);
    printf("[");
    for (int i = 5; i < argc; i++) solve(atof(argv[i]), atoi(argv[4]), i == 5);
    printf("]\n");
    return 0;
  }
  fprintf(stderr, "uso: veja o início do arquivo\n");
  return 2;
}
