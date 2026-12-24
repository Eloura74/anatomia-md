// Lecture d'une mesure de fluidite (fonctions pures, essayees sans navigateur).

// Une decimale sous 10 images par seconde, sinon une machine tres lente afficherait zero.
const rate = gap => (gap > 100 ? Math.round(10000 / gap) / 10 : Math.round(1000 / gap));

// Les premieres images servent a la mise en route et ne comptent pas.
export function summarize(times, warmup = 5) {
  const kept = times.slice(Math.min(warmup, Math.max(0, times.length - 3)));
  const gaps = kept.slice(1).map((t, i) => t - kept[i]).filter(g => g > 0).sort((a, b) => a - b);
  if (!gaps.length) return null;
  const at = q => gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))];
  return { frames: gaps.length, fps: rate(at(0.5)), low: rate(at(0.95)) };
}

export const feel = fps => (fps >= 45 ? 'Fluide' : fps >= 28 ? 'Correct' : 'Lent');

// Le mode econome n'est retenu que s'il apporte un gain net ; sinon la qualite automatique suffit.
export function recommend(full, eco) {
  if (full.fps >= 45 || !eco) return 'auto';
  return eco.fps >= full.fps * 1.15 ? 'eco' : 'auto';
}

export const isSoftware = renderer => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer || '');
