// Progression, gardee sur l'appareil : reponses par structure et etapes de parcours terminees.
import { read, write } from '../../core/store.js';

const KEY = 'anatomia.progression';
const MASTERED = 3; // bonnes reponses de suite
const listeners = [];

export function progress() {
  const data = read(KEY, {});
  return { structures: data.structures || {}, paths: data.paths || {}, cases: data.cases || {} };
}
const save = data => { write(KEY, data); listeners.forEach(fn => fn()); };
export const onProgress = fn => listeners.push(fn);

// Etat d'une structure apres une reponse.
export function answer(card, right, now) {
  const { good = 0, bad = 0, streak = 0 } = card || {};
  return { good: good + (right ? 1 : 0), bad: bad + (right ? 0 : 1), streak: right ? streak + 1 : 0, last: now };
}
export function noteAnswer(name, right, now = Date.now()) {
  const data = progress();
  data.structures[name] = answer(data.structures[name], right, now);
  save(data);
}
export function noteStage(path, stage, now = Date.now()) {
  const data = progress();
  data.paths[path] = { ...data.paths[path], [stage]: now };
  save(data);
}
// Questionnaire d'un cas : dernier resultat, meilleur resultat, nombre d'essais.
export function noteCase(id, right, total, now = Date.now()) {
  const data = progress(), old = data.cases[id] || { best: 0, tries: 0 };
  data.cases[id] = { right, total, best: Math.max(old.best, right), tries: old.tries + 1, last: now };
  save(data);
}
export const mastered = structures => Object.keys(structures).filter(n => structures[n].streak >= MASTERED);
export const mistakes = structures => Object.keys(structures).filter(n => structures[n].bad && structures[n].streak < 2)
  .sort((a, b) => structures[b].bad - structures[a].bad);
export const forget = () => save({});
