const cards = document.querySelectorAll('.grid-card');

let winnerCard = null;
let isProcessing = false;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const params = new URLSearchParams(window.location.search);
let count = Number(params.get('count')) || 9;
let windowSize = Number(params.get('window')) || 250;

function gridUrl() {
  return `/battle/grid?count=${count}&window=${windowSize}`;
}

cards.forEach(card => {
  card.addEventListener('click', async () => {

    if (isProcessing) return;

    if (!winnerCard) {
      // first click = winner
      winnerCard = card;
      cards.forEach(c => c.classList.remove('selected', 'loser'));
      card.classList.add('selected');
      document.getElementById('gridStatus').textContent = 'now click the loser';
    } else {
      // second click = loser
      const loserCard = card;
      isProcessing = true;

      winnerCard.classList.remove('selected');
      winnerCard.classList.add('winner');
      loserCard.classList.add('loser');

      await fetch('/battle/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          winnerID: Number(winnerCard.dataset.id),
          loserID: Number(loserCard.dataset.id)
        })
      });

      await sleep(600);

      window.location.href = gridUrl();
    }
  });
});

document.getElementById('reshuffleGrid')
  .addEventListener('click', () => {
    window.location.href = gridUrl();
  });

document.getElementById('gridCountSelect')
  .addEventListener('change', e => {
    count = Number(e.target.value);
    window.location.href = gridUrl();
  });

document.getElementById('gridWindowSelect')
  .addEventListener('change', e => {
    windowSize = Number(e.target.value);
    window.location.href = gridUrl();
  });
