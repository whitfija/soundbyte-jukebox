const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const { requireAuth } = require('./auth');
const { moveAlbums } = require('./ranking');
const { byIDs, pickPartner, getBattlePair, pickGrid } = require('./pick');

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
    const count = Math.min(Number(req.query.count) || 9, 200);
    const windowSize = Number(req.query.window) || 250;
    const idsParam = req.query.ids;

    let selected;

    if (idsParam) {
      // battle specific albums sent from the sort page
      const requestedIDs = [...new Set(idsParam.split(',').map(Number).filter(Boolean))];
      selected = await byIDs(requestedIDs);
    } else {
      selected = await pickGrid(count, windowSize);
    }

    if (selected.length < 2) {
      throw new Error('need at least 2 albums');
    }
    selected.sort((a, b) => a.ranking - b.ranking);

    res.render('battle-grid', { albums: selected, windowSize, count: selected.length });
  } catch (err) {
    res.status(400).send(err.message);
  }
});

router.post('/move', requireAuth, async (req, res) => {
  const { winnerID, loserID } = req.body;

  try {
    await moveAlbums([winnerID, loserID]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

// /battle/save-grid - save reordered grid
// albums only move up past what they were dragged over; everything else shifts down to make room
router.post('/save-grid', requireAuth, async (req, res) => {
  const { ids } = req.body; // array of album IDs in new drag order

  try {
    await moveAlbums(ids);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});

module.exports = router;