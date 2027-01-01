const grid = document.getElementById('battleGrid');
const params = new URLSearchParams(window.location.search);
let count = Number(params.get('count')) || 9;
let windowSize = Number(params.get('window')) || 250;

function gridUrl() {
  return `/battle/grid?count=${count}&window=${windowSize}`;
}

// init sortable drag-to-reorder
new Sortable(grid, {
  swapThreshold: 1,
  ghostClass: 'sortable-ghost',
  fallbackTolerance: 3,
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

document.getElementById('saveGridOrder')
  .addEventListener('click', async () => {
    const items = Array.from(grid.querySelectorAll('.grid-card'));

    // find the lowest ranking in the set so we preserve the range
    const currentRanks = items.map(card => {
      const rankEl = card.querySelector('.album-ranking');
      return parseInt(rankEl.textContent.replace('#', '')) || 0;
    });
    const minRank = Math.min(...currentRanks);

    // assign sequential rankings starting from minRank, in drag order
    const newOrder = items.map((card, index) => ({
      id: card.dataset.id,
      ranking: minRank + index
    }));

    const res = await fetch('/album/save-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ albums: newOrder })
    });

    if (res.ok) {
      alert('order saved!');
      window.location.href = gridUrl();
    } else {
      alert('failed to save order');
    }
  });
