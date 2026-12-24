// Panneau de commandes et etiquette dans la scene, pour les casques : de petites images dessinees a la volee.
import * as THREE from 'three';

const W = 512, ROW = 92, PAD = 16, HEAD = 76;

function plane(width, height, canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.renderOrder = 10;
  return mesh;
}

function box(g, x, y, w, h, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

// buttons : [{ text, run }] ; text peut etre une fonction.
export function createPanel(buttons) {
  const height = HEAD + buttons.length * ROW + PAD;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height });
  const g = canvas.getContext('2d');
  const mesh = plane(0.34, 0.34 * height / W, canvas);
  let title = '', hover = -1;

  function draw() {
    g.clearRect(0, 0, W, height);
    box(g, 0, 0, W, height, 28, 'rgba(10, 16, 24, 0.94)');
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = '#e9eef4';
    g.font = '600 32px sans-serif';
    g.fillText(title, W / 2, HEAD / 2 + 4, W - 2 * PAD);
    g.font = '30px sans-serif';
    buttons.forEach((b, i) => {
      const y = HEAD + i * ROW;
      box(g, PAD, y + 6, W - 2 * PAD, ROW - 12, 16, i === hover ? '#2f8f86' : '#1d2a38');
      g.fillStyle = '#e9eef4';
      g.fillText(typeof b.text === 'function' ? b.text() : b.text, W / 2, y + ROW / 2, W - 4 * PAD);
    });
    mesh.material.map.needsUpdate = true;
  }

  // Numero du bouton sous un rayon, ou -1 ; null si le rayon ne touche pas le panneau.
  function aim(raycaster) {
    const hit = mesh.visible && raycaster.intersectObject(mesh)[0];
    if (!hit) return null;
    const row = Math.floor(((1 - hit.uv.y) * height - HEAD) / ROW);
    return { row: row >= 0 && row < buttons.length ? row : -1, distance: hit.distance };
  }

  draw();
  return {
    mesh, aim, draw,
    title(text) { if (text !== title) { title = text; draw(); } },
    hover(row) { if (row !== hover) { hover = row; draw(); } },
    press(row) { buttons[row]?.run(); draw(); },
  };
}

export function createTag() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 96 });
  const g = canvas.getContext('2d');
  const mesh = plane(0.4, 0.06, canvas);
  mesh.visible = false;
  return {
    mesh,
    show(text) {
      mesh.visible = !!text;
      if (!text) return;
      g.clearRect(0, 0, 640, 96);
      g.font = '40px sans-serif';
      const width = Math.min(640, g.measureText(text).width + 48);
      box(g, (640 - width) / 2, 8, width, 80, 20, 'rgba(10, 16, 24, 0.92)');
      g.fillStyle = '#e9eef4';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 320, 50, 610);
      mesh.material.map.needsUpdate = true;
    },
  };
}
