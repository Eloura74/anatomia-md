// Questions de comprehension tirees des fiches : nerf, os de terminaison, description a reconnaitre.
// Une proposition fausse n'est jamais une reponse que la fiche rend elle aussi vraie.
export const shuffle = list => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};

const pick = (truths, others) => shuffle([...new Set(others)].filter(o => !truths.includes(o))).slice(0, 3);

// items : { name, ids, concept, links: { nerves, insertion }, about }. nerves, bones : toutes les reponses possibles.
export function understanding(items, { nerves, bones, boneName }) {
  const out = [];
  const add = (item, question, answer, truths, others) => {
    const wrong = pick(truths, others);
    if (answer && wrong.length === 3) out.push({ ...item, question, answer, options: shuffle([answer, ...wrong]) });
  };
  for (const item of items) {
    const { links } = item;
    if (links?.nerves.length === 1) add(item, `Quel nerf commande : ${item.name} ?`, links.nerves[0], links.nerves, nerves);
    if (links?.insertion.length === 1) {
      const all = [...links.insertion, ...links.origin];
      add(item, `Sur quel os se termine : ${item.name} ?`, boneName(links.insertion[0]), all.map(boneName), bones.map(boneName));
    }
    // Le nom ne doit pas etre dans la description, ni la meme description convenir a une autre structure.
    const words = item.name.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 4);
    if (item.about && !words.some(w => item.about.toLowerCase().includes(w.slice(0, 5))) && items.filter(o => o.about === item.about).length === 1) {
      add(item, `De quelle structure s’agit-il ? « ${item.about} »`, item.name, [item.name], items.map(o => o.name));
    }
  }
  return out;
}
