// The one Worker behind racquetball.linh.vu and its workers.dev URL.
// The page is a static asset from _site/. Paths under /api/ are answered here first.
// The sheet's own API stays the Apps Script web app (see AGENTS.md, The script).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/version') {
      // `npm run site` writes the commit it built into version.json.
      const built = await env.ASSETS.fetch(new URL('/version.json', url));
      const body = built.ok ? await built.json().catch(() => ({ commit: 'unknown' })) : { commit: 'unknown' };
      return Response.json(body, { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'not found' }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
