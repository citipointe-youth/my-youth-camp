import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildRoutes } from './router';
import { buildContainer } from '../../container';

/**
 * L7.10 (EST-8): public/sw.js must leave every API route to the network. API_RE is a hand-kept list of
 * first path segments; this fails when router.ts gains a route whose segment is missing from it.
 * Read only: it never edits sw.js.
 */
// Called by the Supabase cron job with a bearer secret, never by a page fetch, so the service worker never sees it.
const SERVER_ONLY = new Set(['internal']);

describe('L7.10 sw.js API_RE covers router.ts', () => {
  it('every route prefix matches API_RE', async () => {
    const src = readFileSync(join(__dirname, '../../../public/sw.js'), 'utf8');
    const m = /const API_RE = (\/.*\/);/.exec(src);
    expect(m, 'API_RE not found in public/sw.js').toBeTruthy();
    const re = new RegExp(m![1]!.slice(1, -1));
    const routes = buildRoutes((await buildContainer()).services);
    const missing = new Set<string>();
    for (const r of routes) {
      const seg = r.path.split('/')[1]!;
      if (SERVER_ONLY.has(seg)) continue;
      if (!re.test(`/${seg}`) && !re.test(r.path)) missing.add(r.path);
    }
    expect([...missing]).toEqual([]);
  });
});
