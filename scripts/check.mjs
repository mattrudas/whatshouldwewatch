// Quick safety check before pushing: every API module and browser script parses, and every API module
// loads with its imports resolved (catches a missing export or a typo in an import).
// Run with: npm run check   (no network or environment variables needed)
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
let failed = 0;
const fail = (f, e) => { failed++; console.error(`✗ ${f}\n  ${String(e.message || e).split('\n')[0]}`) };

// Browser scripts: syntax only.
for (const f of ['auth.js', 'carousel.js', 'coach.js', 'library.js', 'nav.js', 'timer.js']) {
  try { execFileSync(process.execPath, ['--check', root + f], { stdio: 'pipe' }) } catch (e) { fail(f, e.stderr || e) }
}
// API modules: load each one (routes only run when called, so loading has no side effects).
for (const f of readdirSync(root + 'api').filter(f => f.endsWith('.js'))) {
  try { await import(pathToFileURL(root + 'api/' + f)) } catch (e) { fail('api/' + f, e) }
}
// vercel.json must stay valid JSON.
try { JSON.parse(readFileSync(root + 'vercel.json', 'utf8')) } catch (e) { fail('vercel.json', e) }

if (failed) { console.error(`\n${failed} problem${failed > 1 ? 's' : ''} found`); process.exit(1) }
console.log('All checks passed');
