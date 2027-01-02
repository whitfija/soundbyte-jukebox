const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const { requireAuth } = require('./auth');

async function pickPartner(albumA, windowSize = 250) {
  const snapshot = await admin.firestore()
    .collection('albums')
    .select('albumID', 'artist', 'album', 'imageurl', 'ranking')
    .get();

  const albums = snapshot.docs.map(d => d.data());

  const nearby = albums.filter(a =>
    a.albumID !== albumA.albumID &&
    Math.abs(a.ranking - albumA.ranking) <= windowSize
  );

  const pool = nearby.length
    ? nearby
    : albums.filter(a => a.albumID !== albumA.albumID);

  return pool[Math.floor(Math.random() * pool.length)];
}

async function getBattlePair(windowSize = 250) {
  const snapshot = await admin.firestore()
    .collection('albums')
    .select('albumID', 'artist', 'album', 'imageurl', 'ranking')
    .get();

  const albums = snapshot.docs.map(d => d.data());

  if (albums.length < 2) {
    throw new Error('not enough albums');
  }

  const albumA = albums[Math.floor(Math.random() * albums.length)];
  const albumB = await pickPartner(albumA, windowSize);

  return { albumA, albumB };
}

// /battle
router.get('/', requireAuth, async (req, res) => {
  try {
    const windowSize = Number(req.query.window) || 250;
    const keepID = req.query.keep ? Number(req.query.keep) : null;
    const stay = req.query.stay || (keepID ? 'left' : 'default');

    let albumA, albumB;
    if (keepID) {
      const keptSnap = await admin.firestore().collection('albums')
        .select('albumID', 'artist', 'album', 'imageurl', 'ranking')
        .where('albumID', '==', keepID)
        .get();
      if (keptSnap.empty) {
        throw new Error('kept album not found');
      }
      albumA = keptSnap.docs[0].data();
      albumB = await pickPartner(albumA, windowSize);
    } else {
      ({ albumA, albumB } = await getBattlePair(windowSize));
    }

    res.render('battle', { albumA, albumB, windowSize, stay, keep: keepID });
  } catch (err) {
    res.status(400).send(err.message);
  }
});

router.get('/pair', requireAuth, async (req, res) => {
  try {
    const windowSize = Number(req.query.window) || 250;
    const keepID = req.query.keep ? Number(req.query.keep) : null;

    if (keepID) {
      const keptSnap = await admin.firestore().collection('albums')
        .select('albumID', 'artist', 'album', 'imageurl', 'ranking')
        .where('albumID', '==', keepID)
        .get();
      if (keptSnap.empty) {
        return res.status(404).json({ error: 'kept album not found' });
      }
      const kept = keptSnap.docs[0].data();
      const partner = await pickPartner(kept, windowSize);
      return res.json({ kept, partner });
    }

    const pair = await getBattlePair(windowSize);
    res.json(pair);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// /battle/grid - pick N albums for grid sorting
router.get('/grid', requireAuth, async (req, res) => {
  try {
    const count = Math.min(Number(req.query.count) || 9, 25);
    const windowSize = Number(req.query.window) || 250;
    const idsParam = req.query.ids;

    const snapshot = await admin.firestore()
      .collection('albums')
      .select('albumID', 'artist', 'album', 'imageurl', 'ranking')
      .get();

    const albums = snapshot.docs.map(d => d.data());

    if (albums.length < 2) {
      throw new Error('not enough albums');
    }

    let selected;

    if (idsParam) {
      // battle specific albums sent from the sort page
      const requestedIDs = idsParam.split(',').map(Number).filter(Boolean);
      selected = albums.filter(a => requestedIDs.includes(a.albumID));
      if (selected.length < 2) {
        throw new Error('need at least 2 selected albums');
      }
      selected.sort((a, b) => a.ranking - b.ranking);
    } else {
      const cap = Math.min(count, albums.length);

      // pick a random anchor, then find albums within the difficulty window
      const anchor = albums[Math.floor(Math.random() * albums.length)];
      const nearby = albums.filter(a =>
        a.albumID !== anchor.albumID &&
        Math.abs(a.ranking - anchor.ranking) <= windowSize
      );

      const pool = nearby.length ? nearby : albums.filter(a => a.albumID !== anchor.albumID);
      const poolShuffled = [...pool].sort(() => 0.5 - Math.random());

      selected = [anchor, ...poolShuffled.slice(0, cap - 1)]
        .sort((a, b) => a.ranking - b.ranking);
    }

    res.render('battle-grid', { albums: selected, windowSize, count: selected.length });
  } catch (err) {
    res.status(400).send(err.message);
  }
});

router.post('/move', requireAuth, async (req, res) => {
  const { winnerID, loserID } = req.body;

  const albumsRef = admin.firestore().collection('albums');

  try {
    const winnerSnap = await albumsRef.where('albumID', '==', winnerID).get();
    const loserSnap = await albumsRef.where('albumID', '==', loserID).get();

    if (winnerSnap.empty || loserSnap.empty) {
      return res.status(404).json({ success: false });
    }

    const winnerDoc = winnerSnap.docs[0];
    const loserDoc = loserSnap.docs[0];

    const winnerRank = winnerDoc.data().ranking;
    const loserRank = loserDoc.data().ranking;

    if (winnerRank < loserRank) {
      return res.json({ success: true });
    }

    const batch = admin.firestore().batch();

    const shiftSnapshot = await albumsRef
      .where('ranking', '>=', loserRank)
      .where('ranking', '<', winnerRank)
      .get();

    shiftSnapshot.forEach(doc => {
      batch.update(doc.ref, {
        ranking: doc.data().ranking + 1
      });
    });

    batch.update(winnerDoc.ref, { ranking: loserRank });

    await batch.commit();

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// /battle/save-grid - save reordered grid with proper shifting
// Selected albums flow around unselected albums, preserving rankings where possible
router.post('/save-grid', requireAuth, async (req, res) => {
  const { ids } = req.body; // array of album IDs in new drag order

  const albumsRef = admin.firestore().collection('albums');

  try {
    const selectedIDs = ids.map(Number);

    // fetch all albums with rankings
    const snapshot = await albumsRef.select('albumID', 'ranking').get();
    const allAlbums = snapshot.docs.map(d => ({ id: d.data().albumID, ranking: d.data().ranking, ref: d.ref }));

    const selectedSet = new Set(selectedIDs);

    // unselected albums keep their rankings
    const unselected = allAlbums.filter(a => !selectedSet.has(a.id));

    const batch = admin.firestore().batch();

    // selected albums in drag order: position index determines slot among selected
    selectedIDs.forEach((id, position) => {
      const album = allAlbums.find(a => a.id === id);
      if (!album || album.ranking === undefined) return;

      // count unselected albums with ranking below this album's current ranking
      const unselectedBefore = unselected.filter(a => a.ranking < album.ranking).length;
      const newRanking = unselectedBefore + position + 1;

      batch.update(album.ref, { ranking: newRanking });
    });

    await batch.commit();

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

module.exports = router;