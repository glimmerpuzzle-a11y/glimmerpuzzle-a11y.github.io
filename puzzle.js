'use strict';
// Glimmer puzzle engine (no DOM). Rules:
//  1. Place exactly one lantern in every row and every column.
//  2. A numbered cell never holds a lantern.
//  3. A number tells how many lanterns touch that cell (8 neighbours, diagonals count).
// A solution is a permutation: sol[row] = column of the lantern in that row.
// Variant 'lone' (Lone Lanterns) adds rule 4: two lanterns never touch, not even diagonally.
// Every function that knows the rules takes the variant as its last argument ('classic' by default).

(function (root) {
  // Small fast seeded PRNG (mulberry32), so a date always gives the same daily puzzle.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  // Number of lanterns touching (r,c) for a full solution.
  function touching(sol, n, r, c) {
    let k = 0;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = r + dr;
      if (rr < 0 || rr >= n) continue;
      const cc = sol[rr];
      if (cc !== undefined && cc >= c - 1 && cc <= c + 1 && !(dr === 0 && cc === c)) k++;
    }
    return k;
  }

  // Count solutions (stops at `limit`). clues: n*n array, -1 = no number.
  // Row-by-row backtracking: after placing row r, every clue in row r-1 has all its
  // neighbours decided, so it must match exactly; clues in rows r and r+1 must not be exceeded.
  const isLone = (variant) => variant === 'lone';
  function countSolutions(n, clues, limit = 2, variant = 'classic') {
    const lone = isLone(variant);
    const sol = new Array(n);
    const usedCol = new Array(n).fill(false);
    let count = 0;
    const partial = (r, c) => { // lanterns placed so far around (r,c)
      let k = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r + dr;
        if (rr < 0 || rr >= n || sol[rr] === undefined) continue;
        const cc = sol[rr];
        if (cc >= c - 1 && cc <= c + 1) k++;
      }
      return k;
    };
    function ok(row) {
      for (let r = Math.max(0, row - 1); r <= Math.min(n - 1, row + 1); r++) {
        for (let c = 0; c < n; c++) {
          const v = clues[r * n + c];
          if (v < 0) continue;
          const p = partial(r, c);
          if (p > v) return false;
          if (r === row - 1 && p !== v) return false; // fully decided now
          if (row === n - 1 && p !== v) return false; // last row: everything decided
        }
      }
      return true;
    }
    (function place(row) {
      if (count >= limit) return;
      if (row === n) { count++; return; }
      for (let c = 0; c < n; c++) {
        if (usedCol[c] || clues[row * n + c] >= 0) continue;
        if (lone && row > 0 && Math.abs(sol[row - 1] - c) <= 1) continue; // would touch the lantern above
        sol[row] = c; usedCol[c] = true;
        if (ok(row)) place(row + 1);
        usedCol[c] = false; sol[row] = undefined;
        if (count >= limit) return;
      }
    })(0);
    return count;
  }

  // ---------------------------------------------------------------------------
  // Human-style logic solver. It only uses deductions a person can make, so a
  // puzzle that passes it never needs guessing. It also powers explained hints.
  //   level 0: basic rules (row/column done, number full, number needs all, single spot)
  //   level 1: + "squeeze" (a number needs lanterns from every row/column around it)
  //   level 2: + one-step "what if" (placing a lantern here breaks a rule at once)
  // Cell state: 0 unknown, 1 lantern, 2 empty. Numbered cells start as 2.
  const UNKNOWN = 0, LANTERN = 1, EMPTY = 2;

  function initState(n, clues) {
    return clues.map((v) => (v >= 0 ? EMPTY : UNKNOWN));
  }
  function nbrs(n, r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
    }
    return out;
  }
  const lineCells = (n, kind, k) => [...Array(n).keys()].map((j) => (kind === 'row' ? k * n + j : j * n + k));

  // Returns true if the state already breaks a rule.
  function contradiction(n, clues, st, variant = 'classic') {
    if (isLone(variant)) {
      for (let i = 0; i < n * n; i++) if (st[i] === LANTERN && nbrs(n, Math.floor(i / n), i % n).some((j) => st[j] === LANTERN)) return true;
    }
    for (const kind of ['row', 'col']) for (let k = 0; k < n; k++) {
      const cells = lineCells(n, kind, k);
      const L = cells.filter((i) => st[i] === LANTERN).length;
      const U = cells.filter((i) => st[i] === UNKNOWN).length;
      if (L > 1 || (L === 0 && U === 0)) return true;
    }
    for (let i = 0; i < n * n; i++) {
      const v = clues[i]; if (v < 0) continue;
      const nb = nbrs(n, Math.floor(i / n), i % n);
      const L = nb.filter((j) => st[j] === LANTERN).length;
      const U = nb.filter((j) => st[j] === UNKNOWN).length;
      if (L > v || L + U < v) return true;
      if (squeezeCapacity(n, st, i, 'row') < v - L || squeezeCapacity(n, st, i, 'col') < v - L) return true;
    }
    return false;
  }
  // How many more lanterns can still fit around number i, counting rows (or columns):
  // each row without a lantern yet, that still has an open spot next to the number, adds one.
  function squeezeCapacity(n, st, i, kind) {
    const r = Math.floor(i / n), c = i % n; let cap = 0;
    for (let d = -1; d <= 1; d++) {
      const k = (kind === 'row' ? r : c) + d; if (k < 0 || k >= n) continue;
      const line = lineCells(n, kind, k);
      if (line.some((j) => st[j] === LANTERN)) continue;
      const nb = new Set(nbrs(n, r, c));
      if (line.some((j) => st[j] === UNKNOWN && nb.has(j))) cap++;
    }
    return cap;
  }

  // Find the next deduction (or null). Each deduction: {rule, set: LANTERN|EMPTY, cells:[...], focus:[...], args, text}
  // `args` carries the numbers behind the explanation so the UI can word it in any language;
  // `text` is the English wording (kept for tools and tests).
  function nextDeduction(n, clues, st, level, variant = 'classic') {
    const rc = (i) => `row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`;
    // A. a row/column that has its lantern: the rest of it is empty
    for (const kind of ['row', 'col']) for (let k = 0; k < n; k++) {
      const cells = lineCells(n, kind, k);
      if (cells.some((i) => st[i] === LANTERN)) {
        const U = cells.filter((i) => st[i] === UNKNOWN);
        if (U.length) return { rule: 'line-done', set: EMPTY, cells: U, focus: cells.filter((i) => st[i] === LANTERN), args: { kind },
          text: `This ${kind === 'row' ? 'row' : 'column'} already has its lantern, so every other cell in it stays dark.` };
      }
    }
    // A2 (Lone Lanterns). lanterns never touch: every cell around a lantern stays dark
    if (isLone(variant)) for (let i = 0; i < n * n; i++) {
      if (st[i] !== LANTERN) continue;
      const U = nbrs(n, Math.floor(i / n), i % n).filter((j) => st[j] === UNKNOWN);
      if (U.length) return { rule: 'lone-space', set: EMPTY, cells: U, focus: [i], args: {},
        text: 'Lanterns never touch, not even diagonally, so every cell around this lantern stays dark.' };
    }
    // B/C. numbers that are full, or need every open neighbour
    for (let i = 0; i < n * n; i++) {
      const v = clues[i]; if (v < 0) continue;
      const nb = nbrs(n, Math.floor(i / n), i % n);
      const L = nb.filter((j) => st[j] === LANTERN).length;
      const U = nb.filter((j) => st[j] === UNKNOWN);
      if (!U.length) continue;
      if (L === v) return { rule: 'number-full', set: EMPTY, cells: U, focus: [i], args: { v },
        text: v === 0 ? 'A 0 means no lantern may touch it, so every cell around it stays dark.'
          : `This ${v} already touches ${v} lantern${v === 1 ? '' : 's'}, so the other cells around it stay dark.` };
      if (L + U.length === v) return { rule: 'number-needs', set: LANTERN, cells: U.slice(0, 1), focus: [i], args: { v },
        text: `This ${v} needs every open cell around it to hold a lantern.` };
    }
    // D. only one open spot left in a row/column
    for (const kind of ['row', 'col']) for (let k = 0; k < n; k++) {
      const cells = lineCells(n, kind, k);
      if (cells.some((i) => st[i] === LANTERN)) continue;
      const U = cells.filter((i) => st[i] === UNKNOWN);
      if (U.length === 1) return { rule: 'single', set: LANTERN, cells: U, focus: cells, args: { kind },
        text: `Only one cell is left in this ${kind === 'row' ? 'row' : 'column'}, so its lantern goes there.` };
    }
    if (level < 1) return null;
    // E. squeeze: a number needs a lantern from each row (column) around it
    for (let i = 0; i < n * n; i++) {
      const v = clues[i]; if (v < 0) continue;
      const r = Math.floor(i / n), c = i % n;
      const nbSet = new Set(nbrs(n, r, c));
      const L = [...nbSet].filter((j) => st[j] === LANTERN).length;
      const need = v - L; if (need <= 0) continue;
      for (const kind of ['row', 'col']) {
        if (squeezeCapacity(n, st, i, kind) !== need) continue;
        const elim = [];
        for (let d = -1; d <= 1; d++) {
          const k = (kind === 'row' ? r : c) + d; if (k < 0 || k >= n) continue;
          const line = lineCells(n, kind, k);
          if (line.some((j) => st[j] === LANTERN)) continue;
          if (!line.some((j) => st[j] === UNKNOWN && nbSet.has(j))) continue;
          for (const j of line) if (st[j] === UNKNOWN && !nbSet.has(j)) elim.push(j);
        }
        if (elim.length) return { rule: 'squeeze', set: EMPTY, cells: elim, focus: [i], args: { v, need, kind },
          text: `This ${v} still needs ${need} lantern${need === 1 ? '' : 's'}, and each ${kind === 'row' ? 'row' : 'column'} beside it can give at most one. So those ${kind === 'row' ? 'rows' : 'columns'} must place their lantern next to the ${v}, never further away.` };
      }
    }
    if (level < 2) return null;
    // F. what if: a lantern here would break a rule after the basic steps
    for (let i = 0; i < n * n; i++) {
      if (st[i] !== UNKNOWN) continue;
      const t = st.slice(); t[i] = LANTERN;
      if (propagate(n, clues, t, 1, variant) === 'contradiction') return { rule: 'what-if', set: EMPTY, cells: [i], focus: [i], args: {},
        text: `Imagine a lantern here: following the rules quickly leads to a broken row, column or number. So this cell stays dark.` };
    }
    return null;
  }
  function applyDeduction(st, d) { for (const i of d.cells) st[i] = d.set; }
  // Run deductions until stuck. Returns 'solved' | 'stuck' | 'contradiction'.
  function propagate(n, clues, st, level, variant = 'classic') {
    for (let guard = 0; guard < 10 * n * n; guard++) {
      if (contradiction(n, clues, st, variant)) return 'contradiction';
      if (st.filter((x) => x === LANTERN).length === n) return 'solved';
      const d = nextDeduction(n, clues, st, level, variant);
      if (!d) return 'stuck';
      applyDeduction(st, d);
    }
    return 'stuck';
  }
  // Can a person solve it at this level? Returns {ok, hardest} where hardest is the top rule level used.
  const RULE_RANK = { 'line-done': 0, 'lone-space': 0, 'number-full': 0, 'number-needs': 0, single: 0, squeeze: 1, 'what-if': 2 };
  function logicSolve(n, clues, level, variant = 'classic') {
    const st = initState(n, clues);
    let hardest = 0; const rank = RULE_RANK;
    for (let guard = 0; guard < 10 * n * n; guard++) {
      if (contradiction(n, clues, st, variant)) return { ok: false, hardest };
      if (st.filter((x) => x === LANTERN).length === n) return { ok: true, hardest };
      const d = nextDeduction(n, clues, st, level, variant);
      if (!d) return { ok: false, hardest };
      hardest = Math.max(hardest, rank[d.rule]);
      applyDeduction(st, d);
    }
    return { ok: false, hardest };
  }

  // difficulty: 0 easy, 1 medium, 2 hard. Every generated puzzle is unique AND solvable
  // with the logic of its level; medium/hard must also really need that level.
  // A random lantern layout: any permutation, or (Lone Lanterns) one where lanterns in
  // neighbouring rows are at least two columns apart. Random-order backtracking, seeded.
  function layout(n, r, variant) {
    if (!isLone(variant)) return shuffle([...Array(n).keys()], r);
    const sol = [], used = new Array(n).fill(false);
    (function place(row) {
      if (row === n) return true;
      for (const c of shuffle([...Array(n).keys()], r)) {
        if (used[c] || (row > 0 && Math.abs(sol[row - 1] - c) <= 1)) continue;
        sol[row] = c; used[c] = true;
        if (place(row + 1)) return true;
        used[c] = false;
      }
      return false;
    })(0);
    return sol;
  }
  function generate(n, seed, difficulty = 1, variant = 'classic') {
    if (isLone(variant) && n < 4) throw new Error('Lone Lanterns needs a board of at least 4x4');
    const r = rng(seed);
    let fallback = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const sol = layout(n, r, variant);
      const full = new Array(n * n).fill(-1);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (sol[i] !== j) full[i * n + j] = touching(sol, n, i, j);
      const clues = full.slice();
      const order = shuffle(full.map((v, i) => i).filter((i) => full[i] >= 0), r);
      for (const i of order) {
        const v = clues[i]; clues[i] = -1;
        if (countSolutions(n, clues, 2, variant) !== 1 || !logicSolve(n, clues, difficulty, variant).ok) clues[i] = v;
      }
      const res = logicSolve(n, clues, difficulty, variant);
      if (res.ok && res.hardest === difficulty) return { n, clues, solution: sol, seed, difficulty, variant };
      if (isLone(variant) && res.ok && countSolutions(n, clues, 2, variant) === 1 && (!fallback || res.hardest > fallback.hardest)) fallback = { clues: clues.slice(), sol, hardest: res.hardest };
    }
    // Fallback (Lone Lanterns): the hardest unique, logic-solvable board seen, even if a bit easier than asked.
    // Classic keeps its original fallback below, so every released Journey level and daily stays the same.
    if (fallback) return { n, clues: fallback.clues, solution: fallback.sol, seed, difficulty: fallback.hardest, variant };
    const sol = layout(n, r, variant);
    const clues = new Array(n * n).fill(-1);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (sol[i] !== j) clues[i * n + j] = touching(sol, n, i, j);
    return { n, clues, solution: sol, seed, difficulty, variant };
  }

  // Daily puzzle: same for everyone on that calendar date (in the player's local date).
  const EPOCH = Date.UTC(2026, 10, 27); // puzzle #1 = 2026-11-27
  function dailyNumber(date = new Date()) {
    const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.floor((d - EPOCH) / 86400000) + 1;
  }
  function daily(num) {
    // Size and difficulty rotate so the daily feels varied across the week.
    const plan = [[6, 1], [6, 1], [7, 1], [6, 2], [7, 1], [7, 2], [8, 1]];
    const [n, d] = plan[((num % 7) + 7) % 7];
    const p = generate(n, hashString('glimmer-daily-' + num), d);
    p.number = num;
    return p;
  }

  // Journey: 100 fixed levels, size and difficulty ramp up gently.
  function journeyLevel(k) {
    const plan = k <= 10 ? [5, 0] : k <= 25 ? [6, k % 2 ? 0 : 1] : k <= 45 ? [6, 1] : k <= 65 ? [7, 1] : k <= 80 ? [7, k % 3 ? 1 : 2] : [8, k % 2 ? 1 : 2];
    return { n: plan[0], d: plan[1], seed: hashString('glimmer-journey-' + k) };
  }

  // Lone Lanterns pack: 40 fixed levels (classic rules + lanterns never touch), 5x5 up to 8x8.
  const LONE_LEN = 40;
  function loneLevel(k) {
    const plan = k <= 6 ? [5, 0] : k <= 10 ? [5, 1] : k <= 16 ? [6, k % 2 ? 0 : 1] : k <= 22 ? [6, k % 3 ? 1 : 2]
      : k <= 30 ? [7, k % 2 ? 1 : 2] : [8, k % 3 ? 1 : 2];
    return { n: plan[0], d: plan[1], seed: hashString('glimmer-lone-' + k), variant: 'lone' };
  }

  // Check a player's board: lanterns = array of {r,c}. Returns {solved, errors:Set of cell idx}.
  function check(n, clues, lanterns, variant = 'classic') {
    const errors = new Set();
    const rowCount = new Array(n).fill(0), colCount = new Array(n).fill(0);
    const grid = new Array(n * n).fill(false);
    for (const { r, c } of lanterns) { grid[r * n + c] = true; rowCount[r]++; colCount[c]++; }
    for (const { r, c } of lanterns) if (rowCount[r] > 1 || colCount[c] > 1) errors.add(r * n + c);
    let touchingPair = false;
    if (isLone(variant)) for (const { r, c } of lanterns) {
      for (const o of lanterns) if ((o.r !== r || o.c !== c) && Math.abs(o.r - r) <= 1 && Math.abs(o.c - c) <= 1) { errors.add(r * n + c); touchingPair = true; }
    }
    let allNumbersOk = true;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = clues[r * n + c];
      if (v < 0) continue;
      let k = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n && grid[rr * n + cc]) k++;
      }
      if (k > v) errors.add(r * n + c);
      if (k !== v) allNumbersOk = false;
    }
    const solved = lanterns.length === n && errors.size === 0 && allNumbersOk && !touchingPair &&
      rowCount.every((x) => x === 1) && colCount.every((x) => x === 1);
    return { solved, errors };
  }

  const api = { rng, hashString, generate, countSolutions, daily, dailyNumber, check, journeyLevel, loneLevel, LONE_LEN,
    initState, nextDeduction, logicSolve, contradiction, UNKNOWN, LANTERN, EMPTY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Glimmer = api;
})(this);
