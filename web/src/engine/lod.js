// Maillages alleges : le niveau est choisi pour que l'ecart a la forme d'origine reste sous le pixel.
// L'echange ne dure que le temps du dessin : partout ailleurs, item.mesh.geometry est le maillage complet.
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

export const ERRORS = [0.0004, 0.0009, 0.0018]; // metres, memes valeurs que scripts/lib/lod.mjs

// Niveau le plus leger dont l'ecart tient dans `allowed` (metres) ; -1 : maillage complet.
export function levelFor(allowed, has) {
  for (let n = ERRORS.length - 1; n >= 0; n--) if (has[n] && ERRORS[n] <= allowed) return n;
  return -1;
}

export async function addLevels(viewer, layer, bytes) {
  await MeshoptDecoder.ready;
  let since = performance.now();
  for (const item of viewer.parts) {
    const part = item && viewer.meta.parts[item.index];
    if (!part || part.layer !== layer || !part.mesh.lod) continue;
    const base = item.mesh.geometry;
    if (performance.now() - since > 12) { await new Promise(done => setTimeout(done, 0)); since = performance.now(); }
    item.base = base;
    item.low = part.mesh.lod.map(entry => {
      if (!entry) return null;
      const [at, size, count] = entry, raw = new Uint8Array(count * 4), geometry = new THREE.BufferGeometry();
      MeshoptDecoder.decodeIndexBuffer(raw, count, 4, bytes.subarray(at, at + size));
      for (const name of ['position', 'normal']) geometry.setAttribute(name, base.attributes[name]);
      geometry.setIndex(new THREE.BufferAttribute(base.attributes.position.count < 65536 ? Uint16Array.from(new Uint32Array(raw.buffer)) : new Uint32Array(raw.buffer), 1));
      return geometry;
    });
  }
}

const at = new THREE.Vector3();
// Remplace les maillages pour un dessin ; rend la fonction qui les remet. tolerance : ecart admis, en pixels.
export function thin(viewer, height, tolerance = 0.5, camera = viewer.camera) {
  // Taille d'un pixel a un metre, recadrage et grossissement compris.
  const pixel = 2 / (camera.projectionMatrix.elements[5] * height), eye = at.setFromMatrixPosition(camera.matrixWorld).clone(), scale = viewer.body.matrixWorld.getMaxScaleOnAxis() || 1, swapped = [];
  for (const item of viewer.parts) {
    // Une animation peut avoir donne sa propre geometrie a la piece : elle est alors laissee telle quelle.
    if (!item?.low || !item.mesh.visible || item.mesh.geometry !== item.base) continue;
    const { boundingSphere, attributes } = item.base;
    if (!boundingSphere) continue;
    item.mesh.localToWorld(at.copy(boundingSphere.center));
    const n = levelFor(Math.max(0.01, eye.distanceTo(at) - boundingSphere.radius * scale) * pixel * tolerance / scale, item.low);
    if (n < 0) continue;
    const low = item.low[n];
    if (low.attributes.position !== attributes.position) for (const name of ['position', 'normal']) low.setAttribute(name, attributes[name]);
    // Corps en mouvement : les os suivis par chaque point, poses apres le chargement de ce niveau ou avant.
    if (attributes.skinIndex && !low.attributes.skinIndex) for (const name of ['skinIndex', 'skinWeight']) low.setAttribute(name, attributes[name]);
    low.boundingSphere = boundingSphere;
    item.mesh.geometry = low;
    swapped.push(item);
  }
  return () => { for (const item of swapped) item.mesh.geometry = item.base; };
}
