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
  const view = async name => { await wait(2500); say(`VUE ${name}`); await wait(window.Capacitor.getPlatform() === 'ios' ? 40000 : 6000); };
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
    const blob = await (await fetch(`voice/${keys[0]}.${kind}`)).blob(), sound = new Audio(URL.createObjectURL(blob));
    await new Promise((done, fail) => { sound.onloadedmetadata = done; sound.onerror = () => fail(new Error(`${kind} illisible (${sound.error?.code})`)); sound.load(); });
    // Sans geste de la personne, la lecture peut etre refusee : seul le decodage est juge ici.
    const audio = await new AudioContext().decodeAudioData(await blob.arrayBuffer()).then(b => `decode ${b.duration.toFixed(1)} s`, e => `non decode par Web Audio (${e.name})`);
    return `${keys.length} textes, ${kind}, ${sound.duration.toFixed(1)} s, ${audio}`;
  });
  for (const [file, types] of [['moi.caf', ['', 'audio/x-caf', 'audio/mp4']], ['ffmpeg.caf', ['', 'audio/x-caf']], ['opus.mp4', ['audio/mp4']], ['opus.webm', ['audio/webm']], ['aac.m4a', ['', 'audio/mp4']], ['ogg.opus', ['audio/ogg', 'audio/ogg; codecs=opus']]]) {
    for (const type of [...types, 'direct', 'decode']) {
      try {
        const url = `essai-sons/${file}`, bytes = await (await fetch(url)).arrayBuffer();
        if (type === 'decode') { say(`OK son ${file} decode ${(await new AudioContext().decodeAudioData(bytes)).duration}`); continue; }
        const sound = new Audio(type === 'direct' ? url : URL.createObjectURL(new Blob([bytes], { type })));
        await new Promise((done, fail) => { sound.onloadedmetadata = done; sound.onerror = () => fail(new Error(`erreur ${sound.error?.code}`)); setTimeout(() => fail(new Error('silence')), 8000); sound.load(); });
        say(`OK son ${file} [${type}] ${sound.duration}`);
      } catch (error) { say(`OK son ${file} [${type}] NON ${error.message || error.name}`); }
    }
  }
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
  await check('organe', async () => { await window.atlas.setMode('studio', 'foie'); await until(() => window.atlas.studio.organ?.id === 'foie', 'foie absent'); await until(() => document.getElementById('studio-loading').hidden, 'foie non charge'); return 'foie ouvert'; });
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
