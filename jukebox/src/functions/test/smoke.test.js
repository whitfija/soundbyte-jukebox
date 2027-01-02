// Runs with no Firebase project or credentials: Firestore is replaced by an in-memory fake.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const express = require('express');
const admin = require('firebase-admin');

let docs = [];
let reads = 0;

const tests = {
  '==': (a, b) => a === b,
  '>=': (a, b) => a >= b,
  '<=': (a, b) => a <= b,
  in: (a, b) => { assert(b.length <= 30, "'in' takes at most 30 values"); return b.includes(a); },
};

const query = (q = { filters: [] }) => ({
  doc: id => ({ id }),
  select: () => query(q),
  where: (field, op, value) => query({ ...q, filters: [...q.filters, d => tests[op](d.v[field], value)] }),
  orderBy: (field, dir = 'asc') => query({ ...q, order: [field, dir === 'desc' ? -1 : 1] }),
  limit: n => query({ ...q, max: n }),
  get: async () => {
    let found = docs.filter(d => q.filters.every(f => f(d)));
    if (q.order) found.sort((a, b) => (a.v[q.order[0]] - b.v[q.order[0]]) * q.order[1]);
    found = found.slice(0, q.max);
    reads += found.length;
    const out = found.map(d => ({ id: d.id, ref: d, data: () => ({ ...d.v }) }));
    return { docs: out, empty: !out.length, forEach: fn => out.forEach(fn) };
  },
});

const db = {
  collection: () => query(),
  runTransaction: fn => fn({
    get: q => q.get(),
    update: (ref, values) => Object.assign(ref.v, values),
    create: (ref, v) => docs.push({ id: ref.id, v }),
  }),
};
Object.defineProperty(admin, 'firestore', { value: () => db, configurable: true });

const range = n => Array.from({ length: n }, (_, i) => i + 1);
const shuffled = list => [...list].sort(() => Math.random() - 0.5);
// albumID starts out equal to the album's position in `ranks`
const seed = ranks => {
  docs = ranks.map((ranking, i) => ({
    id: 'd' + String(i + 1).padStart(5, '0'),
    v: { albumID: i + 1, ranking, album: 'album', artist: 'artist', imageurl: '' },
  }));
};
const rank = id => docs.find(d => d.v.albumID === id).v.ranking;
const order = () => [...docs].sort((a, b) => a.v.ranking - b.v.ranking).map(d => d.v.albumID);
const assertClean = () => assert.deepStrictEqual(
  docs.map(d => d.v.ranking).sort((a, b) => a - b), range(docs.length));

function compileViews(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'legacy') compileViews(file);
    } else if (file.endsWith('.ejs')) {
      ejs.compile(fs.readFileSync(file, 'utf8'), { filename: file });
    }
  }
}

async function main() {
  compileViews(path.join(__dirname, '../views'));
  require('../index'); // catches syntax errors and missing modules

  const { pickGrid, getBattlePair } = require('../routes/pick');
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { authenticated: true }; next(); });
  app.use('/album', require('../routes/album'));
  app.use('/battle', require('../routes/battle'));
  const server = app.listen(0);
  const post = async (url, body) => {
    const res = await fetch(`http://localhost:${server.address().port}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert(res.ok, `${url} returned ${res.status}`);
  };

  try {
    // moved albums go up, everything passed shifts down one
    seed(range(60));
    await post('/battle/save-grid', { ids: [1, 9, 12, 2, 5, 50, 34] });
    assert.deepStrictEqual([1, 9, 12, 2, 5, 50, 34, 35, 51].map(rank), [1, 2, 3, 4, 7, 34, 35, 36, 51]);
    assertClean();

    seed(range(10));
    await post('/battle/move', { winnerID: 7, loserID: 3 });
    assert.deepStrictEqual(order(), [1, 2, 7, 3, 4, 5, 6, 8, 9, 10]);

    // a small upset only reads the albums between the two
    seed(range(1200));
    reads = 0;
    await post('/battle/move', { winnerID: 110, loserID: 100 });
    assert(reads <= 13, `move read ${reads} albums`);
    assertClean();

    // picking matchups stays cheap and inside the window
    for (let i = 0; i < 300; i++) {
      reads = 0;
      const { albumA, albumB } = await getBattlePair(250);
      assert(albumA.albumID !== albumB.albumID);
      assert(Math.abs(albumA.ranking - albumB.ranking) <= 250);
      assert(reads <= 8, `pair read ${reads} albums`);

      const grid = await pickGrid(25, 250);
      assert.strictEqual(new Set(grid.map(a => a.albumID)).size, 25);
    }

    // small, gappy and duplicated data still gives a full, distinct selection
    for (const ranks of [[1, 2], [1, 1], [5, 900, 901], [3, 3, 3, 40]]) {
      seed(ranks);
      for (let i = 0; i < 50; i++) {
        const { albumA, albumB } = await getBattlePair(250);
        assert(albumA.albumID !== albumB.albumID);
        const grid = await pickGrid(9, 250);
        assert.strictEqual(new Set(grid.map(a => a.albumID)).size, grid.length);
      }
    }

    // sort page repairs duplicates and gaps
    seed([1, 1, 2, 2, 5, 9]);
    await post('/album/save-order', { albums: [6, 5, 4, 3, 2, 1].map(id => ({ id: String(id) })) });
    assert.deepStrictEqual(order(), [6, 5, 4, 3, 2, 1]);
    assertClean();

    seed(range(80));
    for (let i = 0; i < 300; i++) {
      const ids = shuffled(range(80)).slice(0, 9);
      await post('/battle/save-grid', { ids });
      assert.deepStrictEqual(order().filter(id => ids.includes(id)), ids);
      assertClean();
    }
    // the largest grid size picks and saves in one go
    seed(range(1200));
    const big = (await pickGrid(200, 250)).map(a => a.albumID);
    assert.strictEqual(new Set(big).size, 200);
    const reordered = shuffled(big);
    await post('/battle/save-grid', { ids: reordered });
    assert.deepStrictEqual(order().filter(id => reordered.includes(id)), reordered);
    assertClean();

    console.log('all tests passed');
  } finally {
    server.close();
  }
}

main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
