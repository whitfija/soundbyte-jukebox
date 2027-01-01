const cards = document.querySelectorAll('.battle-card');
const [cardA, cardB] = cards;

let isProcessing = false;
let stay = 'default';
let keepID = null;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const params = new URLSearchParams(window.location.search);
const windowSize = Number(params.get('window')) || 250;
keepID = params.get('keep') ? Number(params.get('keep')) : null;
stay = params.get('stay') || (keepID ? 'left' : 'default');

function updateSelect(selectId, value) {
  const select = document.getElementById(selectId);
  if (select) select.value = value;
}

function refreshStayLabels() {
  const select = document.getElementById('staySelect');
  if (!select) return;
  const leftName = cardA.querySelector('.battle-album').textContent;
  const rightName = cardB.querySelector('.battle-album').textContent;
  select.options[3].text = `keep "${leftName}"`;
  select.options[4].text = `keep "${rightName}"`;
  updateSelect('staySelect', stay);
  updateSelect('difficultySelect', String(windowSize));
}

function syncUrl() {
  const keepParam = keepID ? `&keep=${keepID}` : '';
  history.replaceState(null, '', `/battle?window=${windowSize}&stay=${stay}${keepParam}`);
}

async function loadNewPair() {
  const res = await fetch(`/battle/pair?window=${windowSize}`);
  const { albumA, albumB } = await res.json();

  updateCard(cardA, albumA);
  updateCard(cardB, albumB);

  keepID = null;
  syncUrl();
  refreshStayLabels();

  document.title = `${shorten(albumA.album)} vs ${shorten(albumB.album)} | soundbyte`;
}

async function loadPartner(targetCard) {
  if (!keepID) return;
  const res = await fetch(`/battle/pair?window=${windowSize}&keep=${keepID}`);
  const { partner } = await res.json();
  updateCard(targetCard, partner);
  syncUrl();
  refreshStayLabels();
}

async function stayCards(keepCard, replaceCard) {
  keepID = Number(keepCard.dataset.id);
  await loadPartner(replaceCard);
}

cards.forEach(card => {
  card.addEventListener('click', async () => {

    if (isProcessing) return;
    isProcessing = true;

    const winnerCard = card;
    const loserCard = [...cards].find(c => c !== card);

    winnerCard.classList.add('winner');
    loserCard.classList.add('loser');

    await fetch('/battle/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ winnerID: Number(winnerCard.dataset.id), loserID: Number(loserCard.dataset.id) })
    });

    await sleep(800);

    document.querySelector('.battle-arena').classList.add('fade-out');

    await sleep(300);

    if (stay === 'default') {
      await loadNewPair();
    } else if (stay === 'winner') {
      await stayCards(winnerCard, loserCard);
    } else if (stay === 'loser') {
      await stayCards(loserCard, winnerCard);
    } else if (stay === 'left') {
      await stayCards(cardA, cardB);
    } else if (stay === 'right') {
      await stayCards(cardB, cardA);
    }

    document.querySelector('.battle-arena').classList.remove('fade-out');
    winnerCard.classList.remove('winner');
    loserCard.classList.remove('loser');

    isProcessing = false;
  });
});

refreshStayLabels();

document.getElementById('nextBattle')
  .addEventListener('click', loadNewPair);

document.getElementById('difficultySelect')
  .addEventListener('change', e => {
    const value = Number(e.target.value);
    document.querySelector('.battle-arena').classList.add('fade-out');
    window.location.href = `/battle?window=${value}&stay=${stay}&keep=${keepID || ''}`;
  });

document.getElementById('staySelect')
  .addEventListener('change', e => {
    stay = e.target.value;
    if (stay === 'default') keepID = null;
    syncUrl();
  });

function shorten(str, max = 25) {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

function updateCard(card, album) {
  card.dataset.id = album.albumID;
  card.querySelector('img').src = album.imageurl;
  card.querySelector('.battle-artist').textContent = album.artist;
  card.querySelector('.battle-album').textContent = album.album;
  card.querySelector('.battle-ranking').textContent = `#${album.ranking}`;
}
