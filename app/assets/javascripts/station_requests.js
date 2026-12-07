(() => {
  'use strict';
  let canadianTail = Promise.resolve();
  window.StationRequests = {
    fetch(url, options = {}) {
      const canadian = String(url).startsWith('/stations/chs-') || String(url).startsWith('/stations/ticon-') ||
        (String(url).startsWith('/stations.json?') && ['canada', 'ticon', 'all', 'all_without_ticon'].includes(new URL(url, location.href).searchParams.get('network')));
      if (!canadian) return fetch(url, options);
      const {signal, ...parameters} = options;
      const check = () => {if (signal?.aborted) throw new DOMException('The request was cancelled.', 'AbortError');};
      const pending = canadianTail.then(async () => {
        check();
        // Do not abort an in-flight server request: it may still hold the shared upstream lock.
        // Wait for its response before starting the next request; stale callers discard the result.
        const response = await fetch(url, parameters);
        check();
        return response;
      });
      canadianTail = pending.catch(() => {});
      return pending;
    }
  };
})();
