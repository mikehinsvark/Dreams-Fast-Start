/* Apply the viewing preference before the first paint; storage is optional. */
(function () {
  var theme = 'dark';
  try {
    var saved = localStorage.getItem('dbr-ecosystem-theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) theme = 'light';
  } catch (_) {}
  document.documentElement.dataset.theme = theme;
})();
