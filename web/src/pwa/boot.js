// Applique les preferences avant le premier affichage, pour eviter un eclair de mauvais theme.
(function () {
  var p = {};
  try { p = JSON.parse(localStorage.getItem('anatomia.prefs')) || {}; } catch (e) { /* stockage indisponible */ }
  var d = document.documentElement;
  d.dataset.render = p.render || 'classic';
  d.dataset.theme = d.dataset.render === 'gravure' ? 'clair' : d.dataset.render !== 'classic' ? 'sombre' : p.ui === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'clair' : 'sombre') : (p.ui || 'sombre');
  d.dataset.stage = p.stage || 'graphite';
  d.dataset.text = p.text || 'normal';
})();
