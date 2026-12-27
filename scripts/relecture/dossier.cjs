// Dossier de relecture (Word) : textes des cas cliniques et des voyages, tels qu'ils sont dans l'application, avec une place pour l'avis.
// usage : npm run build && node scripts/relecture/dossier.cjs <sortie.docx> [dossier de captures <id>.png]     (demande le module docx)
const fs = require('fs'), path = require('path');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, HeadingLevel, ImageRun, BorderStyle, Footer, PageNumber, ExternalHyperlink, LevelFormat, AlignmentType } = require('docx');
const [out, shots] = process.argv.slice(2), root = path.join(__dirname, '../..');
const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/data/atlas.json'))), version = require('../../package.json').version;
const cases = meta.physiology.filter(p => p.quiz), WIDE = 9638, line = { style: BorderStyle.SINGLE, size: 4, color: 'B8C4CC' }, borders = { top: line, bottom: line, left: line, right: line };
const p = (text, o = {}) => new Paragraph({ spacing: { after: 100 }, ...o, children: [new TextRun({ text, ...(o.run || {}) })] });
const cell = (children, width, fill) => new TableCell({ width: { size: width, type: WidthType.DXA }, borders, margins: { top: 80, bottom: 80, left: 110, right: 110 }, ...(fill ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill } } : {}), children: [].concat(children).map(c => (typeof c === 'string' ? new Paragraph({ children: [new TextRun(c)] }) : c)) });
const COLS = [5238, 1500, 2900], head = titles => new TableRow({ tableHeader: true, children: titles.map((t, i) => cell(new Paragraph({ children: [new TextRun({ text: t, bold: true })] }), COLS[i], 'E3EEF1')) });
const verdict = () => ['☐ Juste', '☐ À corriger', '☐ À retirer'].map(t => new Paragraph({ children: [new TextRun({ text: t, size: 20 })] }));
const row = (title, text) => new TableRow({ cantSplit: true, children: [cell([new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: title, bold: true })] }), new Paragraph({ children: [new TextRun(text)] })], COLS[0]), cell(verdict(), COLS[1]), cell('', COLS[2])] });
const table = rows => new Table({ width: { size: WIDE, type: WidthType.DXA }, columnWidths: COLS, rows: [head(['Texte de l’application', 'Avis', 'Correction ou remarque']), ...rows] });
const h = (text, level, o = {}) => new Paragraph({ heading: level, ...o, children: [new TextRun(text)] });
const clean = q => `${q.question}\u2003Réponse juste : ${q.right}. Fausses : ${q.wrong.join(' ; ')}. Explication : ${q.why}`;
const body = [
  h('Dossier de relecture médicale', HeadingLevel.TITLE),
  p(`Anatomia MD ${version}. Onze cas cliniques illustrés, destinés à l’enseignement de l’anatomie.`),
  p('Aucun de ces textes n’a été relu par un professionnel de santé. Ils ont été écrits par une IA à partir des sources citées. L’application l’indique à l’écran et ne revendique aucun usage médical.'),
  h('Ce qui vous est demandé', HeadingLevel.HEADING_1),
  ...['Pour chaque texte, cochez un avis et corrigez dans la colonne de droite.', 'Signalez ce qui est faux, dépassé, ou dangereux si un étudiant le prenait au mot.', 'Dites si une simplification induit en erreur : les animations sont volontairement exagérées.', 'Vous pouvez ne relire que les cas de votre spécialité.'].map(t => new Paragraph({ numbering: { reference: 'points', level: 0 }, children: [new TextRun(t)] })),
  h('Relecteur', HeadingLevel.HEADING_1),
  new Table({ width: { size: WIDE, type: WidthType.DXA }, columnWidths: [3000, 6638], rows: ['Nom', 'Profession et spécialité', 'Cas relus', 'Date', 'Accord pour être cité comme relecteur (oui ou non)'].map(t => new TableRow({ children: [cell(t, 3000, 'F2F6F8'), cell('', 6638)] })) }),
  p('Une relecture porte sur les textes tels qu’ils figurent ici. Elle ne vaut pas certification de l’application.', { spacing: { before: 160 } }),
];
for (const c of cases) {
  body.push(h(c.title, HeadingLevel.HEADING_1, { pageBreakBefore: true }));
  const shot = shots && path.join(shots, `${c.id}.png`);
  if (shot && fs.existsSync(shot)) { const data = fs.readFileSync(shot), w = data.readUInt32BE(16), hh = data.readUInt32BE(20), k = 430 / w; body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new ImageRun({ type: 'png', data, transformation: { width: Math.round(w * k), height: Math.round(hh * k) }, altText: { title: c.title, description: `Image du cas ${c.title}`, name: c.id } })] })); }
  body.push(new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: `Sources : ${c.source}. `, size: 20 }), new ExternalHyperlink({ link: c.url, children: [new TextRun({ text: 'Ouvrir la page', style: 'Hyperlink', size: 20 })] })] }));
  body.push(h('Étapes de l’animation', HeadingLevel.HEADING_2), table(c.phases.map((s, i) => row(`${i + 1}. ${s.title}`, s.text))));
  body.push(h('Comprendre', HeadingLevel.HEADING_2), table(c.facts.map(f => row(f.title, f.title === 'À retenir' ? f.text.split(' ; ').map(t => t[0].toUpperCase() + t.slice(1)).join('. ') + '.' : f.text))));
  body.push(h('Questions', HeadingLevel.HEADING_2), table(c.quiz.map((q, i) => row(`Question ${i + 1}`, clean(q)))));
}
body.push(h('Annexe : vaisseaux, nerfs et variations', HeadingLevel.HEADING_1, { pageBreakBefore: true }));
body.push(p(`Ces ${meta.supplies.length} fiches ont été relevées par une IA dans les pages citées. Une rubrique absente n’a pas été trouvée dans la page.`));
body.push(table(meta.supplies.map(s => {
  const re = new RegExp(s.match), names = [...new Set(meta.parts.filter(x => re.test(x.en)).map(x => x.fr.replace(/ (droite?|gauche)s?$/, '')))];
  const title = names.slice(0, 4).join(', ') + (names.length > 4 ? (names.length === 5 ? ` et ${names[4]}` : ` et ${names.length - 4} autres pièces`) : '');
  return row(title[0].toUpperCase() + title.slice(1), [['Artères', s.arteries], ['Veines', s.veins], ['Innervation', s.nerves], ['Variations', s.variants], ['Source', s.source]].filter(x => x[1]).map(x => `${x[0]} : ${x[1]}`).join(' '));
})));
const F = 'Calibri', style = (size, before, after, color) => ({ run: { font: F, size, bold: true, color }, paragraph: { spacing: { before, after }, keepNext: true } });
const doc = new Document({
  creator: 'Anatomia MD', title: 'Dossier de relecture médicale',
  styles: { default: { document: { run: { font: F, size: 22 } }, title: style(44, 0, 200, '12343B'), heading1: style(30, 280, 120, '12343B'), heading2: style(24, 240, 100, '1D6B70') } },
  numbering: { config: [{ reference: 'points', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 260 } } } }] }] },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ size: 18, children: ['Anatomia MD, dossier de relecture, page ', PageNumber.CURRENT, ' sur ', PageNumber.TOTAL_PAGES] })] })] }) }, children: body }],
});
Packer.toBuffer(doc).then(b => fs.writeFileSync(out, b));
