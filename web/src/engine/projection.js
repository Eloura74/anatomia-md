// Deux modes de projection en relief, a partir de la meme scene.
//  - pyramide : quatre vues (face, profils, dos) pour une pyramide transparente posee sur un ecran a plat.
//    C'est l'illusion dite du « fantome de Pepper », pas une holographie.
//  - anaglyphe : images gauche et droite en rouge et cyan, pour des lunettes 3D.
import * as THREE from 'three';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const target = () => new THREE.WebGLRenderTarget(4, 4, { samples: 4, colorSpace: THREE.SRGBColorSpace });
const flat = () => new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);

export function createPyramid(renderer, scene, camera, orbitTarget) {
  const views = [0, 1, 2, 3].map(() => target());
  const eye = new THREE.PerspectiveCamera(30, 1, 0.02, 60);
  const stage = new THREE.Scene(), ortho = flat();
  const quads = views.map(view => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: view.texture, side: THREE.DoubleSide, toneMapped: false }));
    stage.add(quad);
    return quad;
  });
  const up = new THREE.Vector3(0, 1, 0), offset = new THREE.Vector3(), background = new THREE.Color('#000000');
  const size = new THREE.Vector2();

  return {
    // apexDown : pointe de la pyramide en bas, posee sur l'ecran (montage le plus courant).
    apexDown: true,
    render(hidden) {
      renderer.getSize(size);
      const side = Math.min(size.x, size.y), cell = side * 0.37, ratio = renderer.getPixelRatio();
      const previous = { background: scene.background, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
      scene.background = background;
      for (const object of hidden) object.visible = false;
      offset.copy(camera.position).sub(orbitTarget);
      eye.fov = 32;
      eye.updateProjectionMatrix();
      views.forEach((view, i) => {
        view.setSize(Math.round(cell * ratio), Math.round(cell * ratio));
        eye.position.copy(offset).applyAxisAngle(up, i * Math.PI / 2).add(orbitTarget);
        eye.lookAt(orbitTarget);
        renderer.setRenderTarget(view);
        renderer.clear();
        renderer.render(scene, eye);
      });
      // Disposition sur l'ecran : devant en bas, profil gauche du modele a droite, dos en haut.
      ortho.left = -size.x / 2; ortho.right = size.x / 2; ortho.top = size.y / 2; ortho.bottom = -size.y / 2;
      ortho.updateProjectionMatrix();
      const away = side * 0.5 - cell / 2;
      quads.forEach((quad, i) => {
        const angle = i * Math.PI / 2;
        quad.position.set(Math.sin(angle) * away, -Math.cos(angle) * away, 0);
        quad.rotation.z = angle;
        // L'image est retournee quand le reflet l'inverse : la droite du corps reste la droite.
        quad.scale.set(cell, this.apexDown ? -cell : cell, 1);
      });
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(stage, ortho);
      renderer.setClearColor(previous.clear, previous.alpha);
      scene.background = previous.background;
      for (const object of hidden) object.visible = true;
    },
    dispose() { for (const view of views) view.dispose(); },
  };
}

export function createAnaglyph(renderer, scene, camera, orbitTarget) {
  const left = target(), right = target();
  const stereo = new THREE.StereoCamera(), ortho = flat(), stage = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    uniforms: { uLeft: { value: left.texture }, uRight: { value: right.texture } },
    vertexShader: VERTEX,
    // Rouge depuis la luminance de l'oeil gauche, cyan depuis l'oeil droit : peu de rivalite de couleurs.
    fragmentShader: /* glsl */`
      uniform sampler2D uLeft; uniform sampler2D uRight; varying vec2 vUv;
      void main() {
        vec3 l = texture2D(uLeft, vUv).rgb, r = texture2D(uRight, vUv).rgb;
        gl_FragColor = vec4(dot(l, vec3(0.299, 0.587, 0.114)), r.g, r.b, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, toneMapped: false,
  });
  stage.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const size = new THREE.Vector2();

  return {
    render() {
      renderer.getDrawingBufferSize(size);
      const distance = camera.position.distanceTo(orbitTarget);
      // L'ecart des yeux suit la distance : meme confort pour le corps entier et pour un petit organe.
      camera.focus = distance;
      stereo.aspect = 1;
      stereo.eyeSep = distance / 42;
      camera.updateMatrixWorld();
      stereo.update(camera);
      for (const [view, eye] of [[left, stereo.cameraL], [right, stereo.cameraR]]) {
        view.setSize(size.x, size.y);
        renderer.setRenderTarget(view);
        renderer.clear();
        renderer.render(scene, eye);
      }
      renderer.setRenderTarget(null);
      renderer.render(stage, ortho);
    },
    dispose() { left.dispose(); right.dispose(); material.dispose(); },
  };
}
