// Vue d'un organe : materiaux plus riches, grain de surface et enveloppes en verre.
import * as THREE from 'three';
import { Viewer } from '../engine/viewer.js';
import { decorate } from '../engine/materials.js';
import { tint } from './tints.js';

// Grain de surface : perturbe la normale pour accrocher la lumiere (illustratif, pas histologique).
function grain(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */`
    #include <normal_fragment_maps>
    {
      float height = noise3(vObject * 520.0) * 0.65 + noise3(vObject * 1500.0) * 0.35;
      vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
      vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
      float det = dot(dpx, r1);
      vec3 gradient = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
      normal = normalize(abs(det) * normal - gradient * 0.00042);
    }`);
}

export class StudioViewer extends Viewer {
  constructor(canvas) {
    super(canvas, { parts: [] });
    this.camera.near = 0.002;
    this.camera.updateProjectionMatrix();
    this.minFrame = 0.02;
    this.controls.minDistance = 0.012;
    this.scene.environmentIntensity = 0.62;
    this.renderer.toneMappingExposure = 1.12;
    this.minRatio = 1.5;
    this.ratio = Math.min(2, Math.max(window.devicePixelRatio || 1, 1.5));
    this.floor.visible = false;
  }

  load(parts) {
    this.generation = (this.generation || 1) + 1;
    for (const item of this.parts) {
      if (!item) continue;
      this.body.remove(item.mesh);
      item.mesh.geometry.dispose();
      item.solid.dispose();
      item.glassMaterial?.dispose();
    }
    this.meta = { parts };
    this.parts = parts.map(() => null);
    this.hovered = null;
    this.flight = null;
  }

  material(part, axis) {
    const muscle = /ventricle$|heart_|atrium|papillary|muscle|rectus|oblique_extraocular|interventricular/.test(part.id.toLowerCase())
      && part.group !== 'Allen_brain';
    const color = tint(part);
    const material = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.46, metalness: 0, side: THREE.DoubleSide, dithering: true, clippingPlanes: this.planes,
      clearcoat: 0.42, clearcoatRoughness: 0.24, sheen: 0.3, sheenRoughness: 0.6,
      sheenColor: color.clone().lerp(new THREE.Color('#ffd9cf'), 0.45),
    });
    return decorate(material, { fiber: muscle ? 0.55 : 0, grain: 0.4 }, axis, grain);
  }

  // Enveloppes : verre teinte brillant, qui laisse voir les structures internes.
  glassFor(index) {
    // Autour d'une selection : simples contours, qui ne s'accumulent pas en brouillard.
    if (this.context) {
      const glass = super.glassFor(index);
      glass.uniforms.uColor.value.set(this.stage.light ? '#5d7590' : '#b9cde0');
      return glass;
    }
    const item = this.parts[index];
    if (!item.glassMaterial) {
      item.glassMaterial = new THREE.MeshPhysicalMaterial({
        color: item.solid.color, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false,
        side: THREE.FrontSide, clearcoat: 1, clearcoatRoughness: 0.12, clippingPlanes: this.planes,
      });
    }
    return item.glassMaterial;
  }

  render(sharp) {
    // L'occlusion ambiante ne s'applique qu'aux vues sans transparence.
    if (sharp && this.quality && !this.hasGhosts) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
