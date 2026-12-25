// Emplacements du depot, en un seul endroit.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const at = (...parts) => path.join(ROOT, ...parts);

export const PATHS = {
  src: at('web', 'src'),
  lexique: at('content', 'lexique'),
  unrealLexique: at('unreal', 'Content', 'Lexique'),
  body: at('assets', 'anatomy', 'body'),
  organs: at('assets', 'anatomy', 'organs'),
  female: at('assets', 'anatomy', 'female'),
  plans: at('server', 'plans.json'),
  public: at('public'),
  voice: at('assets', 'voice'),
  voiceFull: at('dist', 'voice'),
  offline: at('dist', 'offline'),
  modules: at('node_modules'),
};
