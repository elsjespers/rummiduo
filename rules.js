// Rummi Duo: the official Rummikub rules for two players, as pure functions.
// A tile is a number 0..105. 0..103 are the numbered tiles (4 colours x 2 copies x 1..13),
// 104 and 105 are the two jokers. The whole game state is plain JSON so it can be synced.

export const COLOR_NAMES = ["zwart", "rood", "blauw", "oranje"];
export const JOKER_PENALTY = 30;   // a joker left on your rack counts 30 points
export const INITIAL_MELD = 30;    // the first meld must be worth at least 30 points
export const RACK_START = 14;      // each player starts with 14 tiles

export function tile(id) {
  if (id >= 104) return { id, joker: true, color: -1, num: 0 };
  return { id, joker: false, color: Math.floor(id / 26), num: (id % 13) + 1 };
}

export const isJoker = id => id >= 104;
export const penaltyValue = id => (isJoker(id) ? JOKER_PENALTY : tile(id).num);
export const rackValue = ids => ids.reduce((s, id) => s + penaltyValue(id), 0);

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function byNumThenColor(a, b) {
  const ta = tile(a), tb = tile(b);
  if (ta.joker !== tb.joker) return ta.joker ? 1 : -1;
  return ta.num - tb.num || ta.color - tb.color || a - b;
}
function byColorThenNum(a, b) {
  const ta = tile(a), tb = tile(b);
  if (ta.joker !== tb.joker) return ta.joker ? 1 : -1;
  return ta.color - tb.color || ta.num - tb.num || a - b;
}
export function sortRack(ids, mode = "color") {
  return ids.slice().sort(mode === "number" ? byNumThenColor : byColorThenNum);
}

// Looks at a set of tiles on the table. Returns whether it is a valid group or run, its point
// value (jokers count as the tile they stand for) and the order to show the tiles in.
// jokerAs maps each joker id to the number it stands for (for the label under the joker).
export function analyzeSet(ids) {
  const n = ids.length;
  const real = ids.filter(id => !isJoker(id)).map(tile);
  const jokers = ids.filter(isJoker);
  const candidates = [];

  if (n >= 3 && real.length > 0) {
    // Group: 3 or 4 tiles of the same number, every colour at most once.
    const num = real[0].num;
    const colors = new Set(real.map(t => t.color));
    if (n <= 4 && real.every(t => t.num === num) && colors.size === real.length) {
      const ordered = real.slice().sort((a, b) => a.color - b.color).map(t => t.id).concat(jokers);
      const jokerAs = {};
      jokers.forEach(j => (jokerAs[j] = num));
      candidates.push({ valid: true, type: "group", value: num * n, ordered, jokerAs });
    }
    // Run: 3 or more consecutive numbers of one colour. 1 never follows 13.
    const color = real[0].color;
    const nums = real.map(t => t.num);
    if (n <= 13 && real.every(t => t.color === color) && new Set(nums).size === nums.length) {
      const lo = Math.min(...nums), hi = Math.max(...nums);
      // Highest possible start first: if a joker could go at either end, it counts the most.
      for (let s = Math.min(lo, 14 - n); s >= Math.max(1, hi - n + 1); s--) {
        const ordered = [], jokerAs = {};
        const left = jokers.slice();
        let value = 0;
        for (let k = s; k < s + n; k++) {
          const t = real.find(r => r.num === k);
          if (t) ordered.push(t.id);
          else { const j = left.shift(); ordered.push(j); jokerAs[j] = k; }
          value += k;
        }
        candidates.push({ valid: true, type: "run", value, ordered, jokerAs });
        break;
      }
    }
  }
  if (!candidates.length) {
    return { valid: false, type: null, value: 0, ordered: ids.slice().sort(byNumThenColor), jokerAs: {} };
  }
  return candidates.sort((a, b) => b.value - a.value)[0];
}

const setKey = ids => ids.slice().sort((a, b) => a - b).join(",");

// Checks the move a player wants to end their turn with.
// startTable/startRack: the situation at the start of the turn; table/rack: what the player built.
export function validateTurn({ startTable, startRack, table, rack, melded }) {
  const startTableIds = new Set(startTable.flat());
  const tableIds = new Set(table.flat());
  const startRackIds = new Set(startRack);

  for (const id of startTableIds) {
    if (!tableIds.has(id)) return { ok: false, error: "Tegels die al op tafel lagen, moeten op tafel blijven." };
  }
  const placed = [...tableIds].filter(id => !startTableIds.has(id));
  if (placed.some(id => !startRackIds.has(id))) return { ok: false, error: "Er ligt een onbekende tegel op tafel." };
  if (rack.length + placed.length !== startRack.length || rack.some(id => !startRackIds.has(id) || tableIds.has(id))) {
    return { ok: false, error: "Je rek klopt niet meer. Zet de zet terug en probeer opnieuw." };
  }
  if (!placed.length) return { ok: false, error: "Je hebt nog geen tegels gelegd. Kun je niet spelen, trek dan een tegel." };

  const invalid = [];
  table.forEach((set, i) => { if (!analyzeSet(set).valid) invalid.push(i); });
  if (invalid.length) {
    return { ok: false, invalid, error: invalid.length === 1
      ? "Eén rij op tafel is geen geldige groep of reeks."
      : `${invalid.length} rijen op tafel zijn geen geldige groep of reeks.` };
  }

  let meldValue = 0;
  if (!melded) {
    // Initial meld: only new sets made from your own tiles, the existing sets stay untouched.
    const remaining = new Map();
    startTable.forEach(s => { const k = setKey(s); remaining.set(k, (remaining.get(k) || 0) + 1); });
    const newSets = [];
    for (const s of table) {
      const k = setKey(s);
      if (remaining.get(k)) remaining.set(k, remaining.get(k) - 1);
      else newSets.push(s);
    }
    if ([...remaining.values()].some(v => v > 0) || newSets.some(s => s.some(id => startTableIds.has(id)))) {
      return { ok: false, error: "Bij je eerste zet mag je de rijen op tafel nog niet aanpassen." };
    }
    meldValue = newSets.reduce((sum, s) => sum + analyzeSet(s).value, 0);
    if (meldValue < INITIAL_MELD) {
      return { ok: false, error: `Je eerste zet moet minstens ${INITIAL_MELD} punten waard zijn (nu ${meldValue}).` };
    }
  }
  return { ok: true, placed, meldValue };
}

export const other = p => (p === "p1" ? "p2" : "p1");

// Each player draws a tile; the highest number starts (jokers and ties draw again).
export function drawForStart(rng = Math.random) {
  const numbered = Array.from({ length: 104 }, (_, i) => i);
  for (;;) {
    const [a, b] = shuffle(numbered, rng);
    if (tile(a).num !== tile(b).num) return { p1: a, p2: b, starter: tile(a).num > tile(b).num ? "p1" : "p2" };
  }
}

export function newGame({ timer = false, rng = Math.random, now = Date.now() } = {}) {
  const start = drawForStart(rng);
  const all = shuffle(Array.from({ length: 106 }, (_, i) => i), rng);
  return {
    id: "g" + now.toString(36) + Math.floor(rng() * 1e6).toString(36),
    version: 1,
    status: "playing",
    startedAt: now,
    timer,
    starterDraw: { p1: start.p1, p2: start.p2 },
    starter: start.starter,
    turn: start.starter,
    turns: 0,
    racks: { p1: all.slice(0, RACK_START), p2: all.slice(RACK_START, 2 * RACK_START) },
    pool: all.slice(2 * RACK_START),
    table: [],
    melded: { p1: false, p2: false },
    passes: 0,
    lastMove: null,
    lastDrawn: { p1: [], p2: [] },
    result: null,
  };
}

const clone = g => JSON.parse(JSON.stringify(g));

function endTurn(g, me, move, now) {
  g.turn = other(me);
  g.turns += 1;
  g.version += 1;
  g.lastMove = { by: me, at: now, ...move };
}

// Plays tiles. Assumes validateTurn passed. Returns the new game state.
export function applyPlay(game, me, table, rack, placed, now = Date.now()) {
  const g = clone(game);
  g.table = table.map(s => analyzeSet(s).ordered);
  g.racks[me] = rack.slice();
  g.melded[me] = true;
  g.passes = 0;
  g.lastDrawn[me] = [];
  endTurn(g, me, { kind: "play", placed }, now);
  if (!rack.length) finish(g, me, "out", now);
  return g;
}

// Draws n tiles. late = the turn time ran out (the player's tiles went back, one tile is drawn).
// With an empty pool this is a pass.
export function applyDraw(game, me, n = 1, now = Date.now(), late = false) {
  const g = clone(game);
  const drawn = g.pool.splice(0, n);
  g.racks[me] = g.racks[me].concat(drawn);
  g.lastDrawn[me] = drawn;
  if (drawn.length) g.passes = 0; else g.passes += 1;
  const kind = drawn.length === 0 ? "pass" : late ? "late" : "draw";
  endTurn(g, me, { kind, count: drawn.length }, now);
  // Pool empty and both players passed in a row: nobody can move any more.
  if (!g.pool.length && g.passes >= 2) finish(g, null, "blocked", now);
  return g;
}

export function finish(g, winner, reason, now = Date.now()) {
  const v = { p1: rackValue(g.racks.p1), p2: rackValue(g.racks.p2) };
  let scores;
  if (reason === "out") {
    const loser = other(winner);
    scores = { [winner]: v[loser], [loser]: -v[loser] };
  } else {
    // Blocked: the lowest rack wins and gets the difference.
    const diff = Math.abs(v.p1 - v.p2);
    winner = v.p1 === v.p2 ? null : v.p1 < v.p2 ? "p1" : "p2";
    scores = winner ? { [winner]: diff, [other(winner)]: -diff } : { p1: 0, p2: 0 };
  }
  g.status = "finished";
  g.turn = null;
  g.result = { winner, reason, scores, rackValues: v, endedAt: now };
  return g;
}

export function historyEntry(g) {
  return {
    id: g.id, winner: g.result.winner, reason: g.result.reason, scores: g.result.scores,
    rackValues: g.result.rackValues, startedAt: g.startedAt, endedAt: g.result.endedAt, turns: g.turns,
  };
}

// Totals per player over all finished games.
export function computeStats(history) {
  const games = Object.values(history || {}).sort((a, b) => a.endedAt - b.endedAt);
  const s = { games: games.length, draws: 0, p1: blank(), p2: blank(), streak: null, recent: games.slice(-15).reverse() };
  function blank() { return { wins: 0, points: 0, best: 0, outs: 0 }; }
  for (const h of games) {
    if (!h.winner) { s.draws++; continue; }
    const w = s[h.winner];
    w.wins++;
    if (h.reason === "out") w.outs++;
    w.best = Math.max(w.best, h.scores[h.winner] || 0);
  }
  for (const h of games) for (const p of ["p1", "p2"]) s[p].points += (h.scores && h.scores[p]) || 0;
  for (let i = games.length - 1; i >= 0; i--) {
    const w = games[i].winner;
    if (!w) break;
    if (!s.streak) s.streak = { player: w, count: 0 };
    if (w !== s.streak.player) break;
    s.streak.count++;
  }
  return s;
}

// Dropping a tile on a run that already has that number splits the run in two:
// 2-3-4-5-6 + 4  →  2-3-4 and 4-5-6. Only when both halves are valid runs; otherwise null.
export function splitRunOnDuplicate(set, id) {
  if (isJoker(id) || set.includes(id)) return null;
  const a = analyzeSet(set);
  const t = tile(id);
  if (!a.valid || a.type !== "run") return null;
  const value = x => (isJoker(x) ? a.jokerAs[x] : tile(x).num);
  const first = a.ordered.find(x => !isJoker(x));
  if (tile(first).color !== t.color) return null;
  const i = a.ordered.findIndex(x => value(x) === t.num);
  if (i < 0) return null;
  const left = a.ordered.slice(0, i + 1), right = [id, ...a.ordered.slice(i + 1)];
  return analyzeSet(left).valid && analyzeSet(right).valid ? [left, right] : null;
}
