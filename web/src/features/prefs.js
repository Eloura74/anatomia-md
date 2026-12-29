// Preferences d'affichage, conservees uniquement sur l'appareil.
import { STAGES } from '../engine/stages.js';
import { child } from '../core/level.js';

const KEY = 'anatomia.prefs';
const DEFAULTS = { ui: 'sombre', stage: 'graphite', quality: 'auto', text: 'normal', render: 'classic', still: 'photo', light: 'studio', lens: 'net', names: 'fr', opening: 'oui', level: 'universite' };
const system = window.matchMedia('(prefers-color-scheme: light)');

export function createPrefs({ onChange }) {
  let prefs = { ...DEFAULTS };
  try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* valeurs par defaut */ }
  if (!STAGES[prefs.stage]) prefs.stage = DEFAULTS.stage;
  // En primaire, l'apparence est imposee ; les reglages de l'adulte ne sont ni appliques ni effaces.
  const FORCED = child ? { ui: 'clair', stage: 'ecole', render: 'classic', light: 'studio', lens: 'net', names: 'fr' } : {};
  const kept = { ...prefs };
  Object.assign(prefs, FORCED);
  const panel = document.getElementById('prefs');
  const button = document.getElementById('btn-look');

  function apply(changed) {
    const root = document.documentElement;
    // Les rendus lumineux imposent une interface sombre.
    const theme = prefs.render === 'gravure' ? 'clair' : prefs.render !== 'classic' ? 'sombre' : prefs.ui === 'auto' ? (system.matches ? 'clair' : 'sombre') : prefs.ui;
    root.dataset.theme = theme;
    root.dataset.stage = prefs.stage;
    root.dataset.text = prefs.text;
    root.dataset.render = prefs.render;
    // Couleur de la barre de titre de la fenetre installee.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'clair' ? '#eef1f4' : '#0a0e14');
    for (const group of panel.querySelectorAll('[data-pref]')) {
      for (const b of group.children) {
        const on = b.dataset.value === prefs[group.dataset.pref];
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      }
    }
    onChange(prefs, changed);
  }

  function set(key, value) {
    kept[key] = value;
    if (!(key in FORCED)) prefs[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* reglage non memorise */ }
    apply(key);
  }

  panel.querySelector('[data-pref="stage"]').replaceChildren(...Object.entries(STAGES).filter(([, s]) => !s.hidden).map(([id, stage]) => {
    const b = document.createElement('button');
    b.dataset.value = id;
    b.title = stage.label;
    b.setAttribute('aria-label', stage.label);
    b.style.background = `radial-gradient(ellipse at 50% 40%, ${stage.stops[0]}, ${stage.stops[1]} 60%, ${stage.stops[2]})`;
    return b;
  }));
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-value]');
    if (b) set(b.parentElement.dataset.pref, b.dataset.value);
  });
  const close = () => { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.classList.remove('on'); };
  button.addEventListener('click', () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    button.classList.add('on');
  });
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target) && !e.target.closest('dialog')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  system.addEventListener('change', () => { if (prefs.ui === 'auto') apply('ui'); });

  return { get: () => prefs, set, apply: () => apply(null) };
}
