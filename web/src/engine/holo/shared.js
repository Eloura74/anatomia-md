// Horloge et reperes spatiaux communs a tous les materiaux holographiques d'une vue.
export const createShared = () => ({
  uTime: { value: 0 },
  uSweep: { value: -100 }, // hauteur de la bande de balayage
  uReveal: { value: 100 }, // au-dessus de cette hauteur, rien n'est encore materialise
  uFreq: { value: 900 },   // finesse des lignes de balayage, selon la taille du modele
  uBand: { value: 900 },
});
