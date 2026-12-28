// Controles automatiques, seulement dans la version d'essai (prepare.mjs --essai). Le resultat part dans le journal :
// « ESSAI VUE nom » demande une capture, « ESSAI OK/ECHEC » donne un resultat, « ESSAI FIN n » compte les echecs.
(async () => {
  const say = text => console.log('ESSAI ' + text), wait = ms => new Promise(done => setTimeout(done, ms));
  let failed = 0;
  const check = async (name, work) => {
    try { const text = await Promise.race([work(), wait(240000).then(() => { throw new Error('trop long'); })]); say(`OK ${name} : ${text}`); }
    catch (error) { failed++; say(`ECHEC ${name} : ${error?.message || error}`); }
  };
  const until = async (test, what) => { for (let i = 0; i < 1500; i++) { if (test()) return; await wait(200); } throw new Error(what); };
  // Une capture du simulateur iPhone peut demander une demi-minute.
  const view = async name => { await wait(2500); say(`VUE ${name}`); await wait(window.Capacitor.getPlatform() === 'ios' ? 40000 : 15000); };
  window.addEventListener('error', e => { failed++; say(`ECHEC page : ${e.message}`); });
  window.addEventListener('unhandledrejection', e => { failed++; say(`ECHEC promesse : ${e.reason?.message || e.reason}`); });
  for (const [k, v] of [['anatomia.intro', '1'], ['anatomia.tutoriel', '{"vu":1}'], ['anatomia.corps.vu', '1']]) localStorage.setItem(k, v);

  await check('demarrage', async () => {
    await until(() => window.atlas?.studio && !window.atlas.viewer.loading, 'le corps ne se charge pas');
    document.querySelector('#intro[open]')?.close();
    const gl = document.querySelector('#view').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
    return `${window.atlas.meta.parts.length} pieces, ${window.Capacitor.getPlatform()}, ${innerWidth}x${innerHeight}, ${gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'pas de WebGL 2'}`;
  });
  await view('corps');
  await check('organes', async () => {
    const list = window.atlas.studio ? (await (await fetch('data/organs.json')).json()).organs : [];
    for (const o of list) { const r = await fetch(`data/organ_${o.id}.bin`), n = (await r.arrayBuffer()).byteLength; if (!r.ok || n < 50000) throw new Error(`${o.id} : ${r.status}, ${n}`); }
    if (list.length < 15) throw new Error(`${list.length} organes`);
    return `${list.length} sur ${list.length}`;
  });
  await check('voix', async () => {
    const { keys } = await (await fetch('voice/index.json')).json(), kind = window.Capacitor.getPlatform() === 'ios' ? 'caf' : 'opus';
    const blob = new Blob([await (await fetch(`voice/${keys[0]}.${kind}`)).arrayBuffer()], { type: kind === 'caf' ? 'audio/x-caf' : 'audio/ogg' }), sound = new Audio(URL.createObjectURL(blob));
    await new Promise((done, fail) => { sound.onloadedmetadata = done; sound.onerror = () => fail(new Error(`${kind} illisible (${sound.error?.code})`)); sound.load(); });
    // Sans geste de la personne, la lecture peut etre refusee : seul le decodage est juge ici.
    const audio = await new AudioContext().decodeAudioData(await blob.arrayBuffer()).then(b => `decode ${b.duration.toFixed(1)} s`, e => `non decode par Web Audio (${e.name})`);
    return `${keys.length} textes, ${kind}, ${sound.duration.toFixed(1)} s, ${audio}`;
  });
  await check('fichier', async () => {
    const ask = (method, options) => window.Capacitor.nativePromise('Filesystem', method, options);
    const at = { path: 'Anatomia MD/essai.txt', directory: window.Capacitor.getPlatform() === 'android' ? 'DOCUMENTS' : 'CACHE' };
    const { uri } = await ask('writeFile', { ...at, data: btoa('bon'), recursive: true });
    await ask('appendFile', { ...at, data: btoa('jour') });
    const { data } = await ask('readFile', at);
    await ask('deleteFile', at);
    if (atob(data) !== 'bonjour') throw new Error(`relu : ${data}`);
    return uri;
  });
  await check('organe', async () => { await window.atlas.setMode('studio', 'foie'); await until(() => window.atlas.studio.organ?.id === 'foie', 'foie absent'); await until(() => document.getElementById('studio-loading').hidden, 'foie non charge');
    // Dessine pour de bon : part de l'image couverte par l'organe.
    const { viewer } = window.atlas.studio;
    await until(() => !viewer.flight, 'la vue bouge encore');
    viewer.render(true);
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const g = c.getContext('2d'); g.drawImage(viewer.canvas, 0, 0, 200, 200);
    const d = g.getImageData(0, 0, 200, 200).data; let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
    const share = Math.round(n / 400), title = document.getElementById('studio-title').textContent;
    if (title !== 'Foie' || share < 8) throw new Error(`« ${title} », ${share} % de l'image`);
    return `${title}, ${share} % de l'image`;
  });
  await view('foie');
  await check('gravure', async () => { await window.atlas.setMode('body'); window.atlas.prefs.set('render', 'gravure'); return 'choisie'; });
  await view('gravure');
  await check('planche', async () => {
    await window.atlas.openPlate();
    await until(() => document.querySelectorAll('#plate-list li').length > 5, 'aucune structure legendee');
    return `${document.querySelectorAll('#plate-list li').length} noms`;
  });
  await view('planche');
  document.getElementById('plate').close();
  window.atlas.prefs.set('render', 'classic');
  await check('animation', async () => { await window.atlas.startPhysiology('coude'); await wait(4000); if (!document.body.classList.contains('physiology')) throw new Error('non lancee'); return 'coude'; });
  await view('animation');
  say(`FIN ${failed}`);
})();
