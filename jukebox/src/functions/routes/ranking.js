// All changes to existing rankings go through here, so they stay unique and gapless (1..N).
const admin = require('firebase-admin');

// current order; ties (existing duplicates) break by doc name, same as orderBy('ranking')
function byRanking(a, b) {
  const rankA = a.ranking ?? Infinity;
  const rankB = b.ranking ?? Infinity;
  if (rankA !== rankB) return rankA < rankB ? -1 : 1;
  return a.ref.id < b.ref.id ? -1 : a.ref.id > b.ref.id ? 1 : 0;
}

function pick(list, ids) {
  return [...new Set(ids.map(Number))]
    .map(id => list.find(a => a.albumID === id))
    .filter(Boolean);
}

// Make the albums in `ids` rank in that order by only ever moving albums UP.
// Working from the bottom of the new order: an album that sits below the one it
// should beat gets inserted right above it, and everything it passes shifts down.
function promote(list, ids) {
  const result = [...list];
  const wanted = pick(list, ids);

  for (let i = wanted.length - 2; i >= 0; i--) {
    const from = result.indexOf(wanted[i]);
    const target = result.indexOf(wanted[i + 1]);
    if (from > target) {
      result.splice(from, 1);
      result.splice(target, 0, wanted[i]);
    }
  }
  return result;
}

// Full reorder (sort page). Albums the page didn't know about go to the bottom.
function replaceOrder(list, ids) {
  const wanted = pick(list, ids);
  const included = new Set(wanted);
  return [...wanted, ...list.filter(a => !included.has(a))];
}

const albumsQuery = () => admin.firestore().collection('albums').select('albumID', 'ranking');

async function read(tx, query) {
  const snapshot = await tx.get(query);
  return snapshot.docs
    .map(d => ({ albumID: d.data().albumID, ranking: d.data().ranking, ref: d.ref }))
    .sort(byRanking);
}

// number the list from `start`, writing only the albums whose ranking changed
function write(tx, list, start) {
  list.forEach((album, i) => {
    if (album.ranking !== start + i) {
      tx.update(album.ref, { ranking: start + i });
    }
  });
}

// 1v1 and grid saves: only touches the slice between the best and worst ranked albums involved.
// If that slice has duplicates or gaps, reindexes everything instead.
async function moveAlbums(ids) {
  const wantedIDs = [...new Set(ids.map(Number))];

  return admin.firestore().runTransaction(async tx => {
    const found = [];
    for (let i = 0; i < wantedIDs.length; i += 30) { // 'in' takes up to 30 values
      found.push(...await read(tx, albumsQuery().where('albumID', 'in', wantedIDs.slice(i, i + 30))));
    }
    const ranks = pick(found, wantedIDs).map(a => a.ranking);

    // already in this order: nothing to move
    if (ranks.every((r, i) => i === 0 || r > ranks[i - 1])) return;

    const low = Math.min(...ranks);
    const high = Math.max(...ranks);

    if (Number.isInteger(low) && Number.isInteger(high)) {
      const slice = await read(tx, albumsQuery().where('ranking', '>=', low).where('ranking', '<=', high));
      const clean = slice.length === high - low + 1 && slice.every((a, i) => a.ranking === low + i);

      if (clean) return write(tx, promote(slice, wantedIDs), low);
    }

    write(tx, promote(await read(tx, albumsQuery()), wantedIDs), 1);
  });
}

// sort page: full refresh, renumber 1..N in the submitted order
async function reindexAll(ids) {
  return admin.firestore().runTransaction(async tx => {
    write(tx, replaceOrder(await read(tx, albumsQuery()), ids), 1);
  });
}

module.exports = { moveAlbums, reindexAll };
