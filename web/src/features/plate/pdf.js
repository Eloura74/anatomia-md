// PDF minimal : une image JPEG par page. Suffit pour une planche, sans bibliotheque.
// pages : [{ jpeg: Uint8Array, width, height }] en pixels ; size : [largeur, hauteur] de la page en points.
export function pdf(pages, [w, h], title = '') {
  const encode = s => new TextEncoder().encode(s), parts = [], offsets = [];
  let at = 0;
  const push = data => { const bytes = typeof data === 'string' ? encode(data) : data; parts.push(bytes); at += bytes.length; };
  const object = (n, head, stream) => { offsets[n] = at; push(`${n} 0 obj\n${head}\n`); if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); } push('endobj\n'); };
  // Les textes d'un PDF hors ASCII s'ecrivent en UTF-16.
  const text = `<FEFF${[...title].flatMap(c => [...Array(c.length).keys()].map(i => c.charCodeAt(i).toString(16).padStart(4, '0'))).join('')}>`;
  push('%PDF-1.4\n%\u00e2\u00e3\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  object(3, `<< /Title ${text} /Producer (Anatomia MD) >>`);
  pages.forEach((page, i) => {
    const n = 4 + i * 3, draw = encode(`q ${w} 0 0 ${h} 0 0 cm /P Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${n + 1} 0 R /Resources << /XObject << /P ${n + 2} 0 R >> >> >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>`, page.jpeg);
  });
  const start = at, count = offsets.length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(at);
  let to = 0;
  for (const part of parts) { out.set(part, to); to += part.length; }
  return out;
}
