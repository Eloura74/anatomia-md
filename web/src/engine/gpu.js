// Le navigateur dessine-t-il sans la carte graphique ? Tout est alors saccade, quel que soit le reglage.
export const isSoftware = renderer => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer || '');

export function rendererName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
