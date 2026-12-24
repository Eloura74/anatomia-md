// Corps affiche : masculin (BodyParts3D) ou feminin (Human Reference Atlas, partiel).
// Changer de corps recharge la page : tout ce qui en depend repart proprement.
const KEY = 'anatomia.corps';

function stored() {
  try { return localStorage.getItem(KEY) === 'f'; } catch { return false; }
}
export const female = stored();

export const BODY_FILES = female ? { atlas: 'atlas_f', layer: n => `f_layer${n}` } : { atlas: 'atlas', layer: n => `layer${n}` };
export const BODY_SOURCE = female ? 'Human Reference Atlas 2.0' : 'BodyParts3D 3.0';
export const BODY_CREDIT = female
  ? 'Human Reference Atlas (HuBMAP, NIH), CC BY 4.0'
  : 'BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japon';

// Enregistre le choix puis recharge. Une adresse de classe est gardee ; sinon la vue voulue, s'il y en a une.
export function switchBody(toFemale, view = '') {
  const hash = /[#&](classe|prof)=/.test(location.hash) ? location.hash : view && `#${view}`;
  try { localStorage.setItem(KEY, toFemale ? 'f' : 'm'); } catch { return false; }
  history.replaceState(null, '', location.pathname + location.search + hash);
  location.reload();
  return true;
}

export function bindSex() {
  document.body.classList.toggle('female', female);
  for (const button of document.querySelectorAll('[data-sex]')) {
    const chosen = (button.dataset.sex === 'f') === female;
    button.classList.toggle('on', chosen);
    button.setAttribute('aria-pressed', String(chosen));
    button.onclick = () => { if (!chosen) switchBody(!female); };
  }
  if (!female) return;
  const about = document.getElementById('female-about');
  for (const button of document.querySelectorAll('[data-female-more]')) button.onclick = () => about.showModal();
  // La premiere fois, dire clairement ce que ce corps ne contient pas.
  try {
    if (!localStorage.getItem(`${KEY}.vu`)) { localStorage.setItem(`${KEY}.vu`, '1'); about.showModal(); }
  } catch { about.showModal(); }
  const set = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };
  set('legal', `Corps féminin partiel · ${BODY_CREDIT} · pédagogique, non validé médicalement`);
}
