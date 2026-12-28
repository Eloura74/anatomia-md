// Passe un son Opus d'un fichier Ogg a un fichier CAF, sans toucher aux donnees : iOS ne lit l'Ogg que depuis iOS 18.
// Ogg : RFC 3533 ; Opus dans Ogg : RFC 7845 ; CAF : specification « Core Audio Format » d'Apple.

function packets(ogg) {
  const out = [];
  let open = [], total = 0n;
  for (let at = 0; at < ogg.length;) {
    if (ogg.toString('latin1', at, at + 4) !== 'OggS') throw new Error('page Ogg attendue');
    const count = ogg[at + 26], table = ogg.subarray(at + 27, at + 27 + count), position = ogg.readBigInt64LE(at + 6);
    let data = at + 27 + count;
    for (const size of table) {
      open.push(ogg.subarray(data, data + size));
      data += size;
      if (size < 255) { out.push(Buffer.concat(open)); open = []; }
    }
    if (position >= 0n) total = position;
    at = data;
  }
  return { list: out, total: Number(total) };
}

// Duree d'un paquet en echantillons a 48 kHz, lue dans son premier octet (RFC 6716, 3.1).
export function samples(packet) {
  const config = packet[0] >> 3, code = packet[0] & 3;
  const frame = config < 12 ? [480, 960, 1920, 2880][config & 3] : config < 16 ? [480, 960][config & 1] : [120, 240, 480, 960][config & 3];
  return frame * (code === 0 ? 1 : code === 3 ? packet[1] & 63 : 2);
}

const chunk = (type, body) => { const head = Buffer.alloc(12); head.write(type, 'latin1'); head.writeBigInt64BE(BigInt(body.length), 4); return Buffer.concat([head, body]); };
function size(n) { const bytes = [n & 127]; while ((n >>= 7)) bytes.unshift((n & 127) | 128); return Buffer.from(bytes); }

export function oggToCaf(ogg) {
  const { list: [head, , ...sound], total } = packets(ogg);
  if (head.toString('latin1', 0, 8) !== 'OpusHead') throw new Error('Opus attendu');
  const channels = head[9], skip = head.readUInt16LE(10), length = samples(sound[0]);
  if (sound.some(p => samples(p) !== length)) throw new Error('paquets de durees differentes');
  const desc = Buffer.alloc(32);
  desc.writeDoubleBE(48000, 0); desc.write('opus', 8, 'latin1');
  desc.writeUInt32BE(length, 20); desc.writeUInt32BE(channels, 24);
  // Disposition des voies : un son mono, ou stereo.
  const layout = Buffer.alloc(12);
  layout.writeUInt32BE(channels === 1 ? 0x640001 : 0x650002, 0);
  const valid = Math.min(total, sound.length * length) - skip, info = Buffer.alloc(24);
  info.writeBigInt64BE(BigInt(sound.length), 0); info.writeBigInt64BE(BigInt(valid), 8);
  info.writeInt32BE(skip, 16); info.writeInt32BE(sound.length * length - skip - valid, 20);
  return Buffer.concat([Buffer.from([0x63, 0x61, 0x66, 0x66, 0, 1, 0, 0]), chunk('desc', desc), chunk('chan', layout),
    chunk('pakt', Buffer.concat([info, ...sound.map(p => size(p.length))])), chunk('data', Buffer.concat([Buffer.alloc(4), ...sound]))]);
}
