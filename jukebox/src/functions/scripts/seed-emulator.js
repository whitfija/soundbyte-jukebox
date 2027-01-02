// Fills the LOCAL Firestore emulator with fake albums. Refuses to run against anything else.
const admin = require('firebase-admin');

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('FIRESTORE_EMULATOR_HOST is not set; refusing to touch a real database.');
  process.exit(1);
}

admin.initializeApp({ projectId: 'soundbyte-jukebox' });
const db = admin.firestore();

async function seed(count = 60) {
  const batch = db.batch();
  batch.set(db.collection('settings').doc('cred'), { jakobpassword: 'local' });
  for (let i = 1; i <= count; i++) {
    batch.set(db.collection('albums').doc(`test_album_${i}`), {
      albumID: i,
      ranking: i,
      artist: `artist ${i}`,
      album: `album ${i}`,
      year: '2000',
      imageurl: '/img/icon.png',
      keywords: '',
      genre: '',
      dateadded: admin.firestore.Timestamp.now(),
    });
  }
  await batch.commit();
  console.log(`seeded ${count} albums, password is "local"`);
}

seed().catch(err => { console.error(err); process.exit(1); });
