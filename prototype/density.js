'use strict';

function compactHistory() {
  return document.documentElement.dataset.historyDensity === 'compact';
}

(() => {
  const selector = document.querySelector('#history-density');
  const root = document.documentElement;
  let mode = 'compact';
  try {
    if (localStorage.getItem('egit.demo.historyDensity') === 'original') mode = 'original';
  } catch { /* File previews can run without storage access. */ }
  root.dataset.historyDensity = selector.value = mode;
  selector.onchange = () => {
    root.dataset.historyDensity = selector.value;
    try { localStorage.setItem('egit.demo.historyDensity', selector.value); } catch { /* Session only. */ }
    if (document.querySelector('.log #rows')) drawRows();
    if (document.querySelector('#commits')) renderHistory();
    document.querySelector('.logRow.current, #commits .historyRow.selected')?.scrollIntoView({block:'nearest'});
  };
})();
