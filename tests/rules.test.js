'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BB = require('../src/node.js');

const SEEDS = 8;
const seedsFor = (lv) => BB.range(SEEDS, (k) => (k === 0 ? lv.seed : 104729 * k + lv.index));
const last = (a) => a[a.length - 1];
const isSorted = (a) => a.every((v, i) => !i || a[i - 1] <= v);
const fibOf = (n) => { let a = 0, b = 1; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; return a; };

const without = (o, keys) => { const c = BB.clone(o); for (const k of keys) delete c[k]; return c; };
const refused = (s, a, why, ignore = []) => {
  const c = BB.clone(s);
  const r = BB.act(c, a);
  const ctx = `${s.type} ${why}: ${JSON.stringify(a)}`;
  assert.equal(r.ok, false, `${ctx} was accepted`);
  assert.ok(c.strikes === s.strikes || c.strikes === s.strikes + 1, `${ctx} changed strikes by more than one`);
  assert.deepEqual(without(c, ['strikes', ...ignore]), without(s, ['strikes', ...ignore]), `${ctx} changed the state`);
};

const edgesOf = (g) => g.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] == null ? 1 : e[2] }));
const near = (g, v) => edgesOf(g).filter((e) => e.a === v || e.b === v).map((e) => (e.a === v ? e.b : e.a));
const trueDist = (g, from) => {
  const d = { [from]: 0 }, done = new Set();
  for (;;) {
    let v = null;
    for (const k of Object.keys(d)) if (!done.has(k) && (v == null || d[k] < d[v])) v = k;
    if (v == null) return d;
    done.add(v);
    for (const e of edgesOf(g)) {
      if (e.a !== v && e.b !== v) continue;
      const u = e.a === v ? e.b : e.a;
      if (d[u] == null || d[v] + e.w < d[u]) d[u] = d[v] + e.w;
    }
  }
};
const treeWalk = (t, order, k = t.root, out = []) => {
  if (k == null) return out;
  if (order === 'pre') out.push(k);
  treeWalk(t, order, t.n[k].l, out);
  if (order === 'in') out.push(k);
  treeWalk(t, order, t.n[k].r, out);
  if (order === 'post') out.push(k);
  return out;
};
const treeHeight = (t, k = t.root) => (k == null ? 0 : 1 + Math.max(treeHeight(t, t.n[k].l), treeHeight(t, t.n[k].r)));
const hookFor = (table, k) => { for (let p = 0; p < 10; p++) { const i = (k % 10 + p) % 10; if (table[i] == null) return i; } return -1; };
const looksToFind = (table, k) => { let n = 0; for (let p = 0; p < 10; p++) { const i = (k % 10 + p) % 10; n++; if (table[i] == null || table[i] === k) break; } return n; };
const heavierThan = (answers, n) => {
  const r = BB.range(n, () => Array(n).fill(false));
  for (const [light, heavy] of answers) r[heavy][light] = true;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (r[i][k] && r[k][j]) r[i][j] = true;
  return r;
};

const PAIR = { ')': '(', ']': '[', '}': '{' };
const bracketPlan = (toks, open = []) => {
  const stack = open.slice(), moves = [];
  for (const ch of toks) {
    if (!PAIR[ch]) { stack.push(ch); moves.push('push'); continue; }
    if (last(stack) !== PAIR[ch]) return { moves: [...moves, 'bad'], balanced: false };
    stack.pop(); moves.push('pop');
  }
  return stack.length ? { moves: [...moves, 'bad'], balanced: false } : { moves: [...moves, 'ok'], balanced: true };
};

const RULES = {
  boxes: {
    illegal: (s) => (s.mode === 'index' ? BB.range(s.n).filter((i) => i !== s.target && s.open[i] == null).map((i) => ({ t: 'peek', i })) : s.open.flatMap((v, i) => (v == null ? [] : [{ t: 'peek', i }]))),
    won: (s) => {
      if (s.mode === 'index') assert.equal(s.got, s.word);
      else if (s.mode === 'linear') assert.ok(s.open.every((v) => v != null), 'linear search only ends at the last box');
      else assert.equal(s.lo, s.hi, 'binary search ends with exactly one place left');
    },
  },
  zoom: {
    illegal: (s) => [s.lo - 1, s.hi + 1].filter((g) => g >= 1 && g <= s.n).map((g) => ({ t: 'guess', g })),
    won: (s) => { assert.equal(s.lo, s.hi); assert.equal(last(s.log).g, s.lo); },
  },
  shift: {
    illegal: (s) => {
      const out = s.cells.flatMap((v, i) => (v != null && Math.abs(i - s.gap) !== 1 ? [{ t: 'shift', i }] : []));
      const row = s.cells.map((v, i) => (i === s.gap ? s.x : v));
      if (!isSorted(row)) out.push({ t: 'place' });
      return out;
    },
    won: (s, ctx) => assert.deepEqual(s.cells, [...ctx.first.cells.filter((v) => v != null), ...ctx.first.xs].sort((x, y) => x - y)),
  },
  swaps: {
    illegal: (s) => BB.range(s.arr.length).flatMap((i) => BB.range(s.arr.length).filter((j) => i === j || (s.mode === 'adjacent' && Math.abs(i - j) > 1)).map((j) => ({ t: 'swap', i, j }))),
    each: (s) => assert.equal(s.status === 'won', isSorted(s.arr), 'swaps is won exactly when the row is sorted'),
    won: (s) => assert.ok(isSorted(s.arr)),
  },
  scale: {
    illegal: (s, ctx) => {
      const r = heavierThan(ctx.answers, s.n), out = [];
      for (let a = 0; a < s.n; a++) for (let b = 0; b < s.n; b++) if (r[a][b]) out.push({ t: 'cmp', a, b });
      return out;
    },
    ignore: ['last'],
    after: (s, a, r, ctx) => { if (r.ok) ctx.answers.push([s.last.heavy === s.last.a ? s.last.b : s.last.a, s.last.heavy]); },
    won: (s, ctx) => {
      const r = heavierThan(ctx.answers, s.n);
      if (s.goal === 'max') assert.ok(BB.range(s.n).every((x) => x === s.champ || r[s.champ][x]), 'the champion is known to beat every other crate');
      else for (let i = 1; i < s.n; i++) assert.ok(r[s.order[i]][s.order[i - 1]], 'every neighbouring pair in the final order is known');
    },
  },
  merge: {
    illegal: (s) => (s.active && s.L.length && s.R.length ? [{ t: 'pick', side: s.L[0] > s.R[0] ? 'L' : 'R' }] : []),
    each: (s) => assert.ok(isSorted(s.out), 'the merged output stays sorted'),
    won: (s, ctx) => assert.deepEqual(s.result, last(ctx.first.plan).arr.slice().sort((x, y) => x - y)),
  },
  pivot: {
    illegal: (s) => s.arr.flatMap((t, i) => (s.segs.some((g) => i >= g.lo && i <= g.hi) ? [] : [{ t: 'pivot', i }])),
    won: (s) => { assert.ok(isSorted(s.arr.map((t) => t.v))); assert.ok(s.arr.every((t) => t.fixed)); },
  },
  shunt: {
    illegal: (s) => s.stacks.flatMap((q, k) => (q.length && last(q) !== s.want[s.out.length] ? [{ t: 'pop', k }] : [])),
    after: (s, a, r, ctx) => { if (r.ok && a.t === 'pop') ctx.served += 1; },
    won: (s, ctx) => assert.equal(ctx.served, ctx.first.plan.reduce((t, p) => t + p.want.length, 0)),
  },
  brackets: {
    illegal: (s) => {
      const want = bracketPlan(s.toks.slice(s.pos), s.stack).moves[0];
      return ['push', 'pop', 'bad', 'ok'].filter((m) => m !== want).map((t) => ({ t }));
    },
    won: (s) => assert.deepEqual(s.verdicts, s.plan.map((p) => (bracketPlan(p).balanced ? 'ok' : 'bad'))),
  },
  twoq: {
    illegal: (s, ctx) => (s.OUT.length && last(s.OUT) !== ctx.served + 1 ? [{ t: 'serve' }] : []),
    after: (s, a, r, ctx) => { if (r.ok && a.t === 'serve') ctx.served += 1; },
    won: (s, ctx) => assert.equal(ctx.served, s.n, 'every customer is served before the level ends'),
  },
  walk: {
    illegal: (s) => BB.range(s.addrs.length).filter((c) => c !== s.nodes[s.cur + 1].cell).map((cell) => ({ t: 'hop', cell })),
    won: (s) => assert.equal(s.cur, s.nodes.length - 1, 'the second walk ends at the last node'),
  },
  rewire: {
    illegal: (s) => s.nodes.filter((x) => x.alive).flatMap((x) => [{ t: 'ptr', from: x.id, to: x.id }, ...(x.next == null ? [] : [{ t: 'ptr', from: x.id, to: x.next }])]),
    won: (s, ctx) => {
      const r = last(ctx.first.plan), out = [], seen = new Set();
      for (let id = s.vars.head; id != null; id = s.nodes.find((x) => x.id === id).next) { assert.ok(!seen.has(id), 'the finished list ends at null'); seen.add(id); out.push(s.nodes.find((x) => x.id === id).v); }
      const want = r.kind === 'reverse' ? r.list.slice().reverse() : r.kind === 'insert' ? [...r.list.slice(0, r.at), r.v, ...r.list.slice(r.at)] : r.list.filter((_, i) => i !== r.at);
      assert.deepEqual(out, want);
    },
  },
  hash: {
    illegal: (s) => {
      if (s.mode === 'murphy') return [{ t: 'pick', k: 5 }, ...s.picked.map((k) => ({ t: 'pick', k }))];
      const want = s.phase === 'insert' ? hookFor(s.table, s.k) : (s.q % 10 + s.opened.length) % 10;
      return BB.range(10).filter((i) => i !== want).map((i) => ({ t: 'slot', i }));
    },
    won: (s, ctx) => {
      if (s.mode === 'murphy') { assert.ok(Math.max(...s.picked.map((k) => looksToFind(s.table, k))) >= s.need, 'some coat really takes the required looks'); return; }
      const table = Array(10).fill(null);
      for (const k of ctx.first.queue) table[hookFor(table, k)] = k;
      assert.deepEqual(s.table, table);
      assert.deepEqual(s.found, ctx.first.queries.map((q) => table.includes(q)));
    },
  },
  bst: {
    illegal: (s) => {
      if (s.mode === 'insert') return [{ t: 'go', side: s.cur < s.at ? 'r' : 'l' }];
      if (s.mode === 'traverse') { const want = treeWalk(s.t, s.order)[s.out.length]; return Object.keys(s.t.n).map(Number).filter((k) => k !== want && !s.out.includes(k)).map((k) => ({ t: 'visit', k })); }
      if (s.mode === 'rotate') return [{ t: 'rot', k: s.t.root }];
      return s.all.filter((k) => !s.left.includes(k)).map((k) => ({ t: 'pick', k }));
    },
    after: (s, a, r, ctx) => {
      if (s.mode === 'traverse' && r.ok && s.done && s.done !== ctx.lastDone) { ctx.lastDone = s.done; assert.deepEqual(s.done.out, treeWalk(s.t, s.done.order), `${s.done.order}-order visits match a reference walk`); ctx.rounds += 1; }
    },
    each: (s) => {
      if (s.mode === 'order') assert.equal(treeHeight(s.t) > s.goal, s.status === 'lost', 'the tree is lost exactly when it grows past the goal height');
      assert.ok(isSorted(treeWalk(s.t, 'in')), 'the tree stays a search tree');
    },
    won: (s, ctx) => {
      assert.deepEqual(treeWalk(s.t, 'in'), s.all, 'every key is in the tree');
      if (s.mode === 'order' || s.mode === 'rotate') assert.ok(treeHeight(s.t) <= s.goal);
      if (s.mode === 'traverse') assert.equal(ctx.rounds, s.rounds);
    },
  },
  heap: {
    illegal: (s) => {
      const h = s.h, c = s.c, out = [];
      if (s.mode === 'up') {
        const p = (c - 1) >> 1;
        if (c > 0 && h[c] < h[p]) out.push({ t: 'stop' }); else if (c > 0) out.push({ t: 'swap', i: p });
        return out;
      }
      const kids = [2 * c + 1, 2 * c + 2].filter((j) => j < h.length), m = kids.slice().sort((x, y) => h[x] - h[y])[0];
      if (m != null && h[m] < h[c]) { out.push({ t: 'stop' }); for (const j of kids) if (j !== m) out.push({ t: 'swap', i: j }); }
      else for (const j of kids) out.push({ t: 'swap', i: j });
      return out;
    },
    each: (s) => {
      if (s.mode === 'down' && s.status === 'play') assert.ok([2 * s.c + 1, 2 * s.c + 2].some((j) => j < s.h.length && s.h[j] < s.h[s.c]), 'a sinking value waits only while a child is smaller');
    },
    won: (s, ctx) => {
      if (s.mode === 'up') { assert.ok(s.h.every((v, i) => !i || s.h[(i - 1) >> 1] <= v), 'the heap rule holds at the end'); assert.equal(s.h.length, ctx.first.h.length + ctx.first.queue.length); }
      else assert.deepEqual(s.out, ctx.first.out.concat(ctx.first.h).sort((x, y) => x - y));
    },
  },
  traverse: {
    illegal: (s) => {
      const cur = s.kind === 'bfs' ? s.front[0] : last(s.front);
      const nb = near(s.g, cur), out = s.g.nodes.map((n) => n[0]).filter((v) => s.seen[v] == null && !nb.includes(v)).map((v) => ({ t: 'visit', v }));
      if (s.kind === 'dfs' && nb.some((v) => s.seen[v] == null)) out.push({ t: 'back' });
      return out;
    },
    won: (s) => {
      const d = trueDist(s.g, s.g.start);
      if (s.kind === 'bfs') assert.ok(isSorted(s.order.map((v) => d[v])), 'BFS visits nodes in order of distance');
      assert.equal(s.order.length, s.g.nodes.length);
    },
  },
  dijkstra: {
    illegal: (s) => {
      const d = trueDist(s.g, s.g.start), label = {};
      for (const v of s.order) for (const e of edgesOf(s.g)) {
        if (e.a !== v && e.b !== v) continue;
        const u = e.a === v ? e.b : e.a;
        if (!s.order.includes(u) && (label[u] == null || d[v] + e.w < label[u])) label[u] = d[v] + e.w;
      }
      const best = Math.min(...Object.values(label));
      return s.g.nodes.map((n) => n[0]).filter((v) => !s.order.includes(v) && (label[v] == null || label[v] > best)).map((v) => ({ t: 'settle', v }));
    },
    won: (s) => {
      const d = trueDist(s.g, s.g.start);
      assert.ok(isSorted(s.order.map((v) => d[v])), 'nodes are settled in order of true distance');
      assert.equal(last(s.order), s.g.flag);
      assert.equal(s.dist[s.g.flag], d[s.g.flag]);
    },
  },
  topo: {
    illegal: (s) => s.g.nodes.map((n) => n[0]).filter((v) => !s.done.includes(v) && s.g.edges.some((e) => e[1] === v && !s.done.includes(e[0]))).map((v) => ({ t: 'do', v })),
    won: (s) => {
      assert.equal(s.done.length, s.g.nodes.length);
      for (const [a, b] of s.g.edges) assert.ok(s.done.indexOf(a) < s.done.indexOf(b), `${a} is done before ${b}`);
    },
  },
  mst: {
    illegal: (s) => [{ t: 'edge', i: s.g.edges.length }],
    won: (s) => {
      const picked = Object.keys(s.pick).map(Number);
      assert.equal(picked.length, s.g.nodes.length - 1);
      const cost = picked.reduce((t, i) => t + s.g.edges[i][2], 0);
      assert.equal(cost, cheapestSpanningTree(s.g));
    },
  },
  hanoi: {
    illegal: (s) => {
      const out = [];
      for (let f = 0; f < 3; f++) for (let t = 0; t < 3; t++) if (f !== t && (!s.pegs[f].length || (s.pegs[t].length && last(s.pegs[t]) < last(s.pegs[f])))) out.push({ t: 'move', from: f, to: t });
      return out;
    },
    won: (s) => { assert.deepEqual(s.pegs[0], []); assert.deepEqual(s.pegs[1], []); assert.equal(s.pegs[2].length, last(s.sizes)); },
  },
  fib: {
    illegal: (s) => s.nodes.filter((nd) => nd.v != null || nd.k).map((nd) => ({ t: 'call', id: nd.id })),
    each: (s) => {
      for (const nd of s.nodes) if (nd.v != null) assert.equal(nd.v, fibOf(nd.n), `fib(${nd.n})`);
      for (const [n, v] of Object.entries(s.memo)) assert.equal(v, fibOf(+n), `notebook entry for fib(${n})`);
    },
    won: (s) => assert.deepEqual(s.results.map((r) => r.n), s.plan.map((p) => p.n)),
  },
  grid: {
    illegal: (s) => {
      if (s.phase !== 'table') return [];
      const out = [];
      for (let r = 0; r < s.R; r++) for (let c = 0; c < s.C; c++) if (s.best[r][c] == null && ((r && s.best[r - 1][c] == null) || (c && s.best[r][c - 1] == null))) out.push({ t: 'solve', r, c });
      return out;
    },
    won: (s) => {
      const b = s.g.map((row) => row.map(() => 0));
      for (let r = 0; r < s.R; r++) for (let c = 0; c < s.C; c++) b[r][c] = s.g[r][c] + Math.max(r ? b[r - 1][c] : 0, c ? b[r][c - 1] : 0);
      assert.deepEqual(s.best, b);
    },
  },
};

const cheapestSpanningTree = (g) => {
  const ids = g.nodes.map((n) => n[0]), m = g.edges.length, need = ids.length - 1;
  let best = Infinity;
  const choose = (start, picked, cost) => {
    if (cost >= best) return;
    if (picked.length === need) {
      const comp = Object.fromEntries(ids.map((v) => [v, v]));
      const find = (v) => (comp[v] === v ? v : find(comp[v]));
      for (const i of picked) { const a = find(g.edges[i][0]), b = find(g.edges[i][1]); if (a === b) return; comp[a] = b; }
      best = cost;
      return;
    }
    for (let i = start; i <= m - (need - picked.length); i++) choose(i + 1, [...picked, i], cost + g.edges[i][2]);
  };
  choose(0, [], 0);
  return best;
};

test('every puzzle type has a rule entry', () => {
  assert.deepEqual(Object.keys(RULES).sort(), Object.keys(BB.logic).sort());
});

for (const lv of BB.levels) {
  test(`${lv.id} ${lv.title}: illegal moves are refused along the whole solution, and the win holds up`, () => {
    const R = RULES[lv.type];
    for (const seed of seedsFor(lv)) {
      const s = BB.init(lv.type, lv.cfg, seed);
      const ctx = { first: BB.clone(s), answers: [], served: 0, rounds: 0, lastDone: null };
      let checked = 0, steps = 0;
      while (s.status === 'play' && steps++ < 4000) {
        for (const a of R.illegal(s, ctx)) { refused(s, a, `seed ${seed}`, R.ignore); checked++; }
        const h = BB.logic[lv.type].hint(s);
        const r = BB.act(s, h.a);
        if (R.after) R.after(s, h.a, r, ctx);
        if (R.each) R.each(s, ctx);
      }
      assert.equal(s.status, 'won');
      R.won(s, ctx);
      assert.ok(checked > 0, `seed ${seed}: some illegal move was tried`);
    }
  });
}

test('binary search: whatever order the boxes are opened in, the level ends only with one place left', () => {
  const rnd = BB.rng(21);
  for (let k = 0; k < 200; k++) {
    const s = BB.init('boxes', { mode: 'binary', n: 15, limit: 99 }, k + 1);
    const pick = [() => s.lo, () => s.hi, () => Math.floor((s.lo + s.hi) / 2), () => rnd.int(s.lo, s.hi)][k % 4];
    for (let n = 0; n < 99 && s.status === 'play'; n++) BB.act(s, { t: 'peek', i: pick() });
    assert.equal(s.status, 'won');
    RULES.boxes.won(s);
  }
});

test('swaps: random swapping wins exactly when the row is sorted', () => {
  const rnd = BB.rng(5);
  for (const mode of ['adjacent', 'any']) for (let k = 0; k < 60; k++) {
    const s = BB.init('swaps', { mode, n: 6 }, k + 1);
    while (s.status === 'play' && s.ops < 200) {
      const i = rnd.int(0, 5), j = mode === 'adjacent' ? i + 1 : rnd.int(0, 5);
      BB.act(s, { t: 'swap', i, j });
      RULES.swaps.each(s);
    }
  }
});

test('brackets: an independent stack matcher agrees with every verdict, and the dealt lines are one good then three broken', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = BB.init('brackets', {}, seed);
    assert.deepEqual(s.plan.map((p) => bracketPlan(p).balanced), [true, false, false, false], `seed ${seed}: ${s.plan}`);
    for (const line of s.plan) for (const t of bracketPlan(line).moves) {
      const r = BB.act(s, { t });
      assert.equal(r.ok, true, `seed ${seed}: "${line}" ${t}`);
    }
    assert.equal(s.status, 'won');
    assert.equal(s.strikes, 0);
  }
  const s = BB.init('brackets', { plan: ['(]', '([)]', '(()', '{[]}()'] }, 1);
  for (const line of s.plan) for (const t of bracketPlan(line).moves) assert.equal(BB.act(s, { t }).ok, true, `"${line}" ${t}`);
  assert.deepEqual(s.verdicts, ['bad', 'bad', 'bad', 'ok']);
});

test('spanning tree: the cheapest network that is not the minimum is a strike, never a win', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = BB.init('mst', { vary: true }, seed);
    const ids = s.g.nodes.map((n) => n[0]), w = (i) => s.g.edges[i][2];
    const spans = (set) => {
      const comp = Object.fromEntries(ids.map((v) => [v, v]));
      const find = (v) => (comp[v] === v ? v : find(comp[v]));
      for (const i of set) { const a = find(s.g.edges[i][0]), b = find(s.g.edges[i][1]); if (a === b) return false; comp[a] = b; }
      return set.length === ids.length - 1;
    };
    const opt = cheapestSpanningTree(s.g);
    const all = BB.range(s.g.edges.length);
    const comp = Object.fromEntries(ids.map((v) => [v, v]));
    const find = (v) => (comp[v] === v ? v : find(comp[v]));
    const tree = all.slice().sort((x, y) => w(x) - w(y)).filter((i) => { const a = find(s.g.edges[i][0]), b = find(s.g.edges[i][1]); if (a === b) return false; comp[a] = b; return true; });
    assert.equal(tree.reduce((t, i) => t + w(i), 0), opt);
    let near = null;
    for (const out of tree) for (const inn of all) {
      if (tree.includes(inn)) continue;
      const t = [...tree.filter((i) => i !== out), inn], cost = t.reduce((x, i) => x + w(i), 0);
      if (spans(t) && cost > opt && (!near || cost < near.cost)) near = { t, cost };
    }
    for (const i of near.t) BB.act(s, { t: 'edge', i });
    assert.notEqual(s.status, 'won', `seed ${seed}: a network costing ${near.cost} against ${opt}`);
    assert.equal(s.parts, 1);
    assert.equal(s.strikes, 1);
  }
});

test('search-tree order: inserting in sorted order is lost as soon as the tree is too tall', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = BB.init('bst', { mode: 'order', n: 7, goal: 3 }, seed);
    for (const k of s.all.slice()) {
      if (s.status !== 'play') break;
      BB.act(s, { t: 'pick', k });
      RULES.bst.each(s);
    }
    assert.equal(s.status, 'lost');
    assert.equal(s.ops, 4);
  }
});
