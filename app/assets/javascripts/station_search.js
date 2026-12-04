(() => {
  'use strict';
  // Match pasted labels as well as plain names, without depending on field order.
  const normalize = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  window.StationSearch = {
    terms: value => normalize(value).split(/\s+/).filter(Boolean),
    matches(station, terms) {
      const text = normalize([station.station_name, station.state, station.country,
        station.station_id, station.source_id].filter(Boolean).join(' '));
      return terms.every(term => text.includes(term));
    }
  };
})();
