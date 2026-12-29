// Fonds de la vue 3D et socle.
import * as THREE from 'three';

// Fonds de la vue 3D. light : les contours translucides sont assombris pour rester lisibles.
export const STAGES = {
  graphite: { label: 'Graphite', stops: ['#263341', '#121a24', '#070a0f'], light: false, floor: '150,185,210', shadow: 0.62, credit: 'rgba(220,232,242,0.72)' },
  nuit: { label: 'Nuit bleue', stops: ['#1c3a5e', '#0d1d38', '#040914'], light: false, floor: '130,180,240', shadow: 0.55, credit: 'rgba(214,230,250,0.75)' },
  noir: { label: 'Noir (projection)', stops: ['#000000', '#000000', '#000000'], light: false, floor: '120,140,160', shadow: 0, credit: 'rgba(210,220,230,0.7)' },
  ivoire: { label: 'Planche ivoire', stops: ['#fbf6ea', '#f0e8d6', '#ddd2bb'], light: true, floor: '110,90,60', shadow: 0.22, credit: 'rgba(60,48,30,0.72)' },
  // Fond du niveau primaire ; absent du choix des adultes.
  ecole: { label: 'École', hidden: true, stops: ['#fdfefb', '#dff0ee', '#bfe0de'], light: true, floor: '40,110,105', shadow: 0.2, credit: 'rgba(27,43,75,0.7)' },
  blanc: { label: 'Blanc (impression)', stops: ['#ffffff', '#ffffff', '#ffffff'], light: true, floor: '90,110,130', shadow: 0.16, credit: 'rgba(40,52,66,0.72)' },
};

// Socle : ombre douce et graduations.
export function turntable(stage) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  const shadow = g.createRadialGradient(512, 512, 10, 512, 512, 500);
  shadow.addColorStop(0, `rgba(0,0,0,${stage.shadow})`);
  shadow.addColorStop(0.45, `rgba(0,0,0,${stage.shadow * 0.4})`);
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = shadow;
  g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = `rgba(${stage.floor},0.22)`;
  for (const [radius, width] of [[330, 2], [430, 1]]) {
    g.lineWidth = width;
    g.beginPath(); g.arc(512, 512, radius, 0, Math.PI * 2); g.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2, r = i % 6 ? 420 : 405;
    g.beginPath(); g.moveTo(512 + Math.cos(a) * r, 512 + Math.sin(a) * r);
    g.lineTo(512 + Math.cos(a) * 430, 512 + Math.sin(a) * 430); g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
