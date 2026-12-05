/* global Highcharts */
(() => {
  'use strict';
  let chartsReady;
  window.StationCharts = {
    ready() {
      if (chartsReady) return chartsReady;
      const script = document.createElement('script');
      const unavailable = () => new Error(window.AppI18n.t('Charts could not load. Try again.'));
      script.src = document.querySelector('meta[name="station-chart-library"]').content;
      chartsReady = new Promise((resolve, reject) => {
        script.onload = () => window.Highcharts?.chart ? resolve() : reject(unavailable());
        script.onerror = () => reject(unavailable());
        document.head.append(script);
      }).then(() => window.AppI18n.configureCharts()).catch(error => {
        script.remove();
        chartsReady = null;
        throw error;
      });
      return chartsReady;
    },
    text(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
    },
    update(chart, options, preserveView = false) {
      if (!preserveView) {chart.update(options, true, true, false); return;}
      const axes = ['xAxis', 'yAxis'].flatMap(kind => chart[kind].map((axis, index) => {
        const {userMin, userMax} = axis.getExtremes();
        return {kind, index, id: axis.options.id, userMin, userMax};
      }));
      const visibility = new Map(chart.series.map(series => [series.options.id || series.name, series.visible]));
      chart.update(options, false, true, false);
      axes.forEach(({kind, index, id, userMin, userMax}) => {
        const axis = id ? chart[kind].find(a => a.options.id === id) : chart[kind][index];
        if (axis && (Number.isFinite(userMin) || Number.isFinite(userMax))) axis.setExtremes(userMin, userMax, false, false);
      });
      chart.series.forEach(series => {
        const visible = visibility.get(series.options.id || series.name);
        if (visible !== undefined) series.setVisible(visible, false);
      });
      chart.redraw(false);
    }
  };
})();
