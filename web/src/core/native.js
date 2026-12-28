// Applications Android et iPhone (dossier mobile/) : la meme page, avec un acces mesure a l'appareil.
// Capacitor pose window.Capacitor avant le premier script ; ailleurs, tout ceci est inerte.
const bridge = window.Capacitor;
export const native = !!bridge?.isNativePlatform?.();
export const platform = native ? bridge.getPlatform() : 'web'; // 'android' | 'ios' | 'web'
export const call = (plugin, method, options = {}) => bridge.nativePromise(plugin, method, options);
export const listen = (plugin, event, fn) => bridge.addListener(plugin, event, fn);
