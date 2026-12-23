import { handle } from '../server/app.mjs';

export default { fetch: request => handle(request, process.env) };
