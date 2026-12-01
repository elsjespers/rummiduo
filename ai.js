// Rummi Duo: the computer opponent.
// computerMove(game, me, level) returns the move the computer plays ({table, rack, placed}),
// or null when it draws a tile. Every move is checked with the normal rules before it is played.
//
// Levels:
//   easy   – lays down new rows from its own rack only
//   normal – also adds single tiles to rows on the table
//   hard   – also rebuilds the whole table (searches for the arrangement that gets rid of the
//            most tiles), within a small time budget
import { tile, isJoker, analyzeSet, validateTurn, INITIAL_MELD } from "./rules.js";

const TIME = { easy: 60, normal: 250, hard: 900 };   // milliseconds of thinking
const typeOf = id => tile(id).color * 13 + tile(id).num - 1;      // 0..51 for numbered tiles

/* The tiles the search may use. "must" tiles (already on the table) all have to end up in a
   set; "opt" tiles (from the rack) may be used. Copies of the same tile are interchangeable, so
   when a set needs a tile we always take a "must" copy first. */
class Pool {
  constructor(must, opt) {
    this.must = Array.from({ length: 52 }, () => []);
    this.opt = Array.from({ length: 52 }, () => []);
    this.mustJ = []; this.optJ = []; this.mustLeft = 0;
    for (const id of must) { isJoker(id) ? this.mustJ.push(id) : this.must[typeOf(id)].push(id); this.mustLeft++; }
    for (const id of opt) isJoker(id) ? this.optJ.push(id) : this.opt[typeOf(id)].push(id);
  }
  count(k) { return this.must[k].length + this.opt[k].length; }
  jokers() { return this.mustJ.length + this.optJ.length; }
  take(k) {
    if (k < 0) {
      if (this.mustJ.length) { this.mustLeft--; return { id: this.mustJ.pop(), must: true, k }; }
      return { id: this.optJ.pop(), must: false, k };
    }
    if (this.must[k].length) { this.mustLeft--; return { id: this.must[k].pop(), must: true, k }; }
    return { id: this.opt[k].pop(), must: false, k };
  }
  give(t) {
    if (t.must) this.mustLeft++;
    if (t.k < 0) (t.must ? this.mustJ : this.optJ).push(t.id);
    else (t.must ? this.must : this.opt)[t.k].push(t.id);
  }
}

// All groups and runs that can be made from the pool and contain the required tile type
// (or a joker, when req === "J"). A candidate is a list of tile types plus a number of jokers.
function candidates(pool, req) {
  const out = [], J = pool.jokers();
  const reqColor = req === "J" ? -1 : Math.floor(req / 13), reqNum = req === "J" ? 0 : (req % 13) + 1;
  // Groups: one number, 3 or 4 different colours.
  for (const n of req === "J" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] : [reqNum]) {
    const avail = [0, 1, 2, 3].filter(c => pool.count(c * 13 + n - 1) > 0);
    for (let mask = 1; mask < 1 << avail.length; mask++) {
      const cols = avail.filter((_, i) => mask & (1 << i));
      if (req !== "J" && !cols.includes(reqColor)) continue;
      for (let j = 0; j <= Math.min(J, 4 - cols.length); j++) {
        const size = cols.length + j;
        if (size < 3 || size > 4 || (req === "J" && j === 0)) continue;
        out.push({ types: cols.map(c => c * 13 + n - 1), jokers: j });
      }
    }
  }
  // Runs: one colour, 3 or more numbers in a row; jokers fill the holes.
  for (const c of req === "J" ? [0, 1, 2, 3] : [reqColor]) {
    const lo = req === "J" ? 1 : Math.max(1, reqNum - 12), hi = req === "J" ? 11 : reqNum;
    for (let s = lo; s <= hi; s++) {
      const types = [];
      let missing = 0;
      for (let e = s; e <= 13; e++) {
        const k = c * 13 + e - 1;
        if (pool.count(k) > 0) types.push(k); else missing++;
        if (missing > J) break;
        if (e - s + 1 < 3 || (req !== "J" && e < reqNum) || !types.length) continue;
        if (req === "J" && missing === 0) continue;
        out.push({ types: types.slice(), jokers: missing });
      }
    }
  }
  return out;
}

const signature = (types, jokers) => types.slice().sort((a, b) => a - b).join(",") + "|" + jokers;

/* Depth-first search for the best way to place tiles.
   objective "count": use as many rack tiles as possible (all table tiles must stay on the table).
   objective "value": the opening move, rack only, maximise the points (at least minValue). */
function search({ must = [], opt, objective = "count", minValue = 0, hints = [], deadline }) {
  const pool = new Pool(must, opt);
  const hintSigs = new Set(hints.map(s => signature(s.filter(id => !isJoker(id)).map(typeOf), s.filter(isJoker).length)));
  const weight = id => (objective === "count" ? 1 : isJoker(id) ? 13 : tile(id).num);
  const maxScore = opt.reduce((s, id) => s + weight(id), 0);
  let best = null, bestScore = -1, nodes = 0, stop = false;
  const sets = [], skipped = [];

  function remaining() {
    let w = 0;
    for (let k = 0; k < 52; k++) for (const id of pool.opt[k]) w += weight(id);
    for (const id of pool.optJ) w += weight(id);
    return w;
  }
  function tryCandidate(cand, score) {
    const taken = cand.types.map(k => pool.take(k));
    for (let j = 0; j < cand.jokers; j++) taken.push(pool.take(-1));
    const ids = taken.map(t => t.id);
    const a = analyzeSet(ids);
    if (a.valid) {
      const gain = objective === "count" ? taken.filter(t => !t.must).length : a.value;
      sets.push(ids);
      rec(score + gain);
      sets.pop();
    }
    for (let i = taken.length - 1; i >= 0; i--) pool.give(taken[i]);
  }
  function rec(score) {
    if ((++nodes & 127) === 0 && Date.now() > deadline) stop = true;
    if (stop) return;
    if (pool.mustLeft > 0) {
      // Cover the next table tile. Its current row is tried first, so a solution is found fast.
      let req = "J";
      for (let k = 0; k < 52; k++) if (pool.must[k].length) { req = k; break; }
      const cands = candidates(pool, req).sort((a, b) => {
        const ha = hintSigs.has(signature(a.types, a.jokers)) ? 0 : 1, hb = hintSigs.has(signature(b.types, b.jokers)) ? 0 : 1;
        return ha - hb || a.jokers - b.jokers || b.types.length - a.types.length;
      });
      for (const c of cands) { tryCandidate(c, score); if (stop) return; }
      return;
    }
    if (score > bestScore && (objective !== "value" || score >= minValue)) {
      bestScore = score; best = sets.map(s => s.slice());
      if (score >= maxScore) { stop = true; return; }
    }
    if (score + remaining() <= Math.max(bestScore, objective === "value" ? minValue - 1 : -1)) return;
    // Next rack tile: put it in a new set, or leave it on the rack.
    let req = -2;
    for (let k = 0; k < 52; k++) if (pool.opt[k].length) { req = k; break; }
    if (req === -2 && pool.optJ.length) req = "J";
    if (req === -2) return;
    const cands = candidates(pool, req).sort((a, b) => a.jokers - b.jokers || b.types.length - a.types.length);
    for (const c of cands) { tryCandidate(c, score); if (stop) return; }
    const t = pool.take(req === "J" ? -1 : req);   // leave it: set the tile aside for this branch
    skipped.push(t);
    rec(score);
    pool.give(skipped.pop());
  }
  rec(0);
  return best;
}

// Adds single rack tiles to rows on the table where they fit. Jokers only when that empties the rack.
function layOff(table, rack) {
  table = table.map(s => s.slice());
  let left = rack.slice(), changed = true;
  while (changed) {
    changed = false;
    for (const id of left.filter(x => !isJoker(x))) {
      const set = table.find(s => analyzeSet([...s, id]).valid);
      if (set) { set.push(id); left = left.filter(x => x !== id); changed = true; }
    }
  }
  if (left.length && left.every(isJoker)) {
    for (const j of left.slice()) {
      const set = table.find(s => analyzeSet([...s, j]).valid);
      if (set) { set.push(j); left = left.filter(x => x !== j); }
    }
  }
  return { table, rack: left };
}

const without = (rack, used) => { const u = new Set(used.flat()); return rack.filter(id => !u.has(id)); };

export function computerMove(game, me, level = "normal") {
  const rack = game.racks[me], table = game.table, melded = game.melded[me];
  const deadline = Date.now() + (TIME[level] || TIME.normal);
  let plan = null;

  if (!melded) {
    // Opening move: only new rows from the own rack, worth at least 30 points.
    const sets = search({ opt: rack, objective: "value", minValue: INITIAL_MELD, deadline });
    if (sets) plan = { table: table.concat(sets), rack: without(rack, sets) };
  } else {
    const sets = search({ opt: rack, objective: "count", deadline: level === "hard" ? Date.now() + 150 : deadline }) || [];
    plan = { table: table.concat(sets), rack: without(rack, sets) };
    if (level !== "easy") plan = layOff(plan.table, plan.rack);
    if (level === "hard") {
      // Rebuild the whole table if that gets rid of more tiles.
      const all = search({ must: table.flat(), opt: rack, objective: "count", hints: table, deadline });
      if (all) {
        const rest = without(rack, all);
        if (rest.length < plan.rack.length) plan = { table: all, rack: rest };
      }
    }
    if (plan.rack.length === rack.length) plan = null;
  }
  if (!plan) return null;
  const v = validateTurn({ startTable: table, startRack: rack, table: plan.table, rack: plan.rack, melded });
  return v.ok ? { table: plan.table, rack: plan.rack, placed: v.placed } : null;
}
