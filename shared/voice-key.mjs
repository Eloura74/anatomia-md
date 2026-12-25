// Identifiant d'un texte lu a voix haute : le meme calcul a l'enregistrement et a la lecture.
export const spoken = text => String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();

// Empreinte de 53 bits (cyrb53) : courte, synchrone, sans collision sur quelques milliers de phrases
// (l'enregistrement s'arrete s'il y en a une).
export function voiceKey(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of spoken(text)) {
    const code = c.codePointAt(0);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
