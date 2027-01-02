const path = require('path');
const {onRequest} = require("firebase-functions/v2/https");
const functions = require("firebase-functions");
const admin = require('firebase-admin');
const express = require("express");
const albumRoutes = require('./routes/album');
const battleRoutes = require('./routes/battle');
const {initializeApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const session = require('express-session');
const FirestoreStore = require('firestore-store')(session);
const cookieParser = require('cookie-parser');

const { requireAuth, checkPassword } = require('./routes/auth');

initializeApp();

const app = express();

app.get('/_ah/health', (req, res) => {
  res.status(200).send('OK');
});

// session setup
app.use(cookieParser());
// used only if settings/cred has no sessionsecret field
const FALLBACK_SESSION_SECRET = "i-quite-like-music-and-my-name-is-jakob-2154";

async function createSession() {
  const creds = await admin.firestore().collection('settings').doc('cred').get();
  const secret = creds.data()?.sessionsecret || FALLBACK_SESSION_SECRET;

  return session({
        store: new FirestoreStore({
            database: admin.firestore()
        }),
        name: '__session',
        secret,
        resave: true,
        saveUninitialized: true,
        cookie: {
            expires: 86400000, 
            maxAge: 86400000, // 1 day
            secure: false,
            httpOnly: false
        }
    });
}

// built on the first request, then reused by this instance
let sessionPromise;

app.use(async (req, res, next) => {
  try {
    sessionPromise ??= createSession();
    const sessionMiddleware = await sessionPromise;
    sessionMiddleware(req, res, next);
  } catch (error) {
    sessionPromise = undefined; // retry on the next request
    next(error);
  }
});

// public folder --> static files
app.use('/public', express.static('./public'));

app.use(express.urlencoded({extended: true}))
app.use(express.json());

app.set('view engine', 'ejs');

app.use('/album', albumRoutes);
app.use('/battle', battleRoutes);

// console.log('hello world')


// index route
app.get('/', async (req, res) => {
    const albumsSnapshot = await admin.firestore()
        .collection('albums')
        .orderBy('ranking')
        .get();
    const albums = albumsSnapshot.docs.map(doc => doc.data());
    res.render('index', { albums });
  });

// search route
app.get('/search', async (req, res) => {
  const albumsSnapshot = await admin.firestore()
      .collection('albums')
      .orderBy('ranking')
      .get();
  const albums = albumsSnapshot.docs.map(doc => doc.data());

  // handling url params and rendering
  res.render('search', { 
    albums,
    initialQuery: req.query.q || '',
    initialSort: req.query.sort || 'ranking',
    initialDirection: req.query.dir || 'asc',
    initialTitleChecked: req.query.title !== 'false',
    initialArtistChecked: req.query.artist !== 'false',
    initialYearChecked: req.query.year === 'true'
  });
});

// sort route
app.get('/sort', requireAuth, async (req, res) => {
  const albumsSnapshot = await admin.firestore()
      .collection('albums')
      .orderBy('ranking')
      .get();
  const albums = albumsSnapshot.docs.map(doc => doc.data());
  res.render('sort', { albums });
});

// login (GET)
app.get('/login', (req, res) => {
  if (req.session.authenticated) {
      return res.redirect('/');
  }
  res.render('login');
});

// login (POST)
app.post('/login', checkPassword, (req, res) => {
  res.redirect(req.session.returnTo || '/');
});

app.get('/logout', (req, res) => {
  req.session.destroy(err => {
      if (err) {
          console.error('Error destroying session:', err);
      }
      res.redirect('/');
  });
});

if (process.env.NODE_ENV === 'development') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Local server running on port ${PORT}`));
}

// firebase handles http requests
exports.app = functions.https.onRequest(app);