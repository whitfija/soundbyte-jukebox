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

    // send IDs in drag order; server computes rankings around unselected albums
    const newOrder = items.map(card => card.dataset.id);

    const res = await fetch('/battle/save-grid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: newOrder })
    });

    if (res.ok) {
      alert('order saved!');
      window.location.href = gridUrl();
    } else {
      alert('failed to save order');
    }
  });
