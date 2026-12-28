// Suit le journal de l'application d'essai, prend les captures demandees et juge le resultat.
// usage : node essai.mjs android|ios <dossier des captures>
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

const [target, shots] = process.argv.slice(2), ID = 'fr.anatomiamd.atlas', lines = [];
mkdirSync(shots, { recursive: true });
const run = (cmd, ...args) => execFileSync(cmd, args, { maxBuffer: 1e8 });
const shot = name => {
  try {
    if (target === 'android') writeFileSync(path.join(shots, `android-${name}.png`), run('adb', 'exec-out', 'screencap', '-p'));
    else run('xcrun', 'simctl', 'io', 'booted', 'screenshot', path.join(shots, `ios-${name}.png`));
  } catch (error) { console.log(`capture ${name} manquee : ${error.message}`); }
};
if (target === 'android') { run('adb', 'logcat', '-c'); run('adb', 'shell', 'am', 'start', '-n', `${ID}/.MainActivity`); }
const log = target === 'android' ? spawn('adb', ['logcat', '-v', 'brief']) : spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', 'booted', ID]);
const tail = [];
const end = code => { writeFileSync(path.join(shots, `${target}.txt`), `${lines.join('\n')}\n\n--- fin du journal\n${tail.join('\n')}\n`); log.kill(); process.exit(code); };
setTimeout(() => { shot('blocage'); lines.push('ECHEC : temps depasse'); console.log('::error::temps depasse'); end(1); }, 25 * 60_000);
createInterface({ input: log.stdout }).on('line', line => {
  tail.push(line.slice(0, 400)); if (tail.length > 250) tail.shift();
  if (/FATAL EXCEPTION|Render process.*(crash|gone|kill)/i.test(line) && (target === 'ios' || /anatomiamd|chromium|AndroidRuntime/i.test(line))) { lines.push(line); console.log(line); }
  const text = line.match(/ESSAI (VUE|OK|ECHEC|FIN) ?(.*)/);
  if (!text) return;
  const [, kind, rest] = text, clean = rest.replace(/"?,? ?(source|at) ?:? ?https?:.*$|\s+-- From line.*$/i, '').trim();
  lines.push(`${kind} ${clean}`); console.log(`${kind} ${clean}`);
  if (kind === 'VUE') shot(clean.replace(/[^a-z]/g, ''));
  if (kind === 'FIN') end(parseInt(clean, 10) ? 1 : 0);
});
