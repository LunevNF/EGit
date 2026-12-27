'use strict';

// Register before starting the walk, so even a short scan can stream its first batch.
window.EGitDiscovery = (() => {
  let serial = 0;
  function start(root, onProgress) {
    const id = Date.now().toString(36) + '-' + (++serial).toString(36) + '-' +
      Math.random().toString(36).slice(2);
    let started = false, cancelled = false, finished = false;
    const result = (async () => {
      let unlisten;
      try {
        unlisten = await window.__TAURI__.event.listen('scan-progress', ({payload}) => {
          if (!finished && !cancelled && payload?.id === id) onProgress?.(payload);
        });
        if (cancelled) return {projects: [], visited: 0, skipped: 0, cancelled: true};
        started = true;
        const report = await invoke('scan_start', {root, id});
        return cancelled ? {...report, cancelled:true} : report;
      } finally {
        finished = true;
        await unlisten?.();
      }
    })();
    async function cancel() {
      if (finished || cancelled) return;
      cancelled = true;
      if (started) await invoke('scan_cancel', {id});
    }
    return {id, result, cancel};
  }
  // A scan can omit excluded or inaccessible paths. Check the directory
  // itself before removing anything from the shared recent list.
  async function removed(items) {
    const paths = [...new Set(items.map(p => p.path))];
    if (!paths.length) return new Set();
    const result = await invoke('removed_checkouts',{paths}).catch(() => []);
    return new Set(Array.isArray(result) ? result.map(window.projectKey) : []);
  }

  function forget(keys) {
    if (!keys.size) return;
    try {
      const list = JSON.parse(localStorage.recent || '[]');
      const keep = list.filter(p => !p?.path || !keys.has(window.projectKey(p.path)));
      if (keep.length !== list.length) localStorage.recent = JSON.stringify(keep);
    } catch { /* Storage may be unavailable. Still update the live list. */ }
  }
  return {start,removed,forget};
})();
