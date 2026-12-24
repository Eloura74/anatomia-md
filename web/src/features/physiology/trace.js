// Trace electrique SCHEMATIQUE (ondes P, QRS, T) : un repere de lecture, pas un enregistrement.
const bump = (x, at, width, height) => height * Math.exp(-(((x - at) / width) ** 2));
const shape = x => bump(x, 0.47, 0.022, 0.16) + bump(x, 0.555, 0.006, -0.12) + bump(x, 0.575, 0.008, 1)
  + bump(x, 0.597, 0.007, -0.24) + bump(x, 0.86, 0.035, 0.3);

export function drawTrace(canvas, at) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  const g = canvas.getContext('2d'), style = getComputedStyle(canvas);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const y = x => h * 0.7 - shape(x) * h * 0.6;
  const line = (from, to, color) => {
    g.beginPath();
    for (let px = from * w; px <= to * w; px += 1.5) g.lineTo(px, y(px / w));
    g.strokeStyle = color;
    g.lineWidth = 1.6;
    g.lineJoin = 'round';
    g.stroke();
  };
  line(0, 1, style.getPropertyValue('--line'));
  line(0, at, style.color);
  g.beginPath();
  g.arc(at * w, y(at), 3.2, 0, 7);
  g.fillStyle = style.color;
  g.fill();
  g.font = '600 10px sans-serif';
  g.fillStyle = style.getPropertyValue('--muted');
  for (const [name, x] of [['P', 0.47], ['QRS', 0.575], ['T', 0.86]]) g.fillText(name, x * w - g.measureText(name).width / 2, h - 2);
}
