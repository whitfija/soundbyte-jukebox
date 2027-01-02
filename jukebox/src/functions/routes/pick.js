// Random album picking that only reads the albums it needs (relies on ranking being indexed).
const admin = require('firebase-admin');

const albums = () => admin.firestore()
  .collection('albums')
  .select('albumID', 'artist', 'album', 'imageurl', 'ranking');

const docsOf = async query => (await query.get()).docs.map(d => d.data());

const randomInt = (low, high) => low + Math.floor(Math.random() * (high - low + 1));

async function maxRanking() {
  const [last] = await docsOf(albums().orderBy('ranking', 'desc').limit(1));
  if (!last) throw new Error('not enough albums');
  return last.ranking;
}

// ranks within `windowSize` of `ranking`, kept inside 1..max
const windowAround = (ranking, windowSize, max) =>
  [Math.max(1, ranking - windowSize), Math.min(max, ranking + windowSize)];

async function byIDs(ids) {
  const found = [];
  for (let i = 0; i < ids.length; i += 30) {
    found.push(...await docsOf(albums().where('albumID', 'in', ids.slice(i, i + 30))));
  }
  return found;
}

// first album at or after a rank (or before it, if there's nothing after), skipping `excludeID`
async function near(rank, excludeID) {
  for (const [op, direction] of [['>=', 'asc'], ['<=', 'desc']]) {
    const found = await docsOf(albums().where('ranking', op, rank).orderBy('ranking', direction).limit(2));
    const match = found.find(a => a.albumID !== excludeID);
    if (match) return match;
  }
  throw new Error('not enough albums');
}

async function pickPartner(albumA, windowSize = 250, max) {
  max ??= await maxRanking();
  const [low, high] = windowAround(albumA.ranking, windowSize, max);

  // random rank in the window, skipping albumA's own
  let rank = randomInt(low, Math.max(low, high - 1));
  if (rank >= albumA.ranking) rank++;

  return near(Math.min(rank, max), albumA.albumID);
}

async function getBattlePair(windowSize = 250) {
  const max = await maxRanking();
  const albumA = await near(randomInt(1, max));
  const albumB = await pickPartner(albumA, windowSize, max);
  return { albumA, albumB };
}

// a random anchor plus up to count-1 others from its window
async function pickGrid(count, windowSize) {
  const max = await maxRanking();
  const anchor = await near(randomInt(1, max));
  const [low, high] = windowAround(anchor.ranking, windowSize, max);

  const ranks = [];
  for (let r = low; r <= high; r++) {
    if (r !== anchor.ranking) ranks.push(r);
  }
  for (let i = ranks.length - 1; i > 0; i--) { // shuffle
    const j = randomInt(0, i);
    [ranks[i], ranks[j]] = [ranks[j], ranks[i]];
  }

  const selected = [anchor];
  // loops again only if gaps in the rankings left the grid short
  while (selected.length < count && ranks.length) {
    const batch = ranks.splice(0, Math.min(30, count - selected.length));
    const found = await docsOf(albums().where('ranking', 'in', batch));
    selected.push(...found
      .filter(a => a.albumID !== anchor.albumID)
      .slice(0, count - selected.length));
  }
  return selected;
}

module.exports = { byIDs, pickPartner, getBattlePair, pickGrid };
