import {defineConfig, type ResolvedConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {createHash} from 'node:crypto';
let config: ResolvedConfig;
export default defineConfig({
  plugins: [react(), {
    name: 'finance-pwa',
    apply: 'build',
    configResolved(resolved) { config = resolved; },
    generateBundle(_, bundle) {
      const base = config.base === './' ? '/' : config.base;
      const files = ['', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle).filter(n => n.endsWith('.js') || n.endsWith('.css'))].map(n => base + n);
      const prefix = 'finance-shell-' + createHash('sha256').update(base).digest('hex').slice(0, 8) + '-';
      const cache = prefix + createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
      this.emitFile({type: 'asset', fileName: 'sw.js', source: `const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(files)},PREFIX=${JSON.stringify(prefix)},BASE=${JSON.stringify(base)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(BASE))return;if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.match(BASE+'index.html')));else if(FILES.includes(u.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`});
    }
  }],
  build: {rollupOptions: {output: {manualChunks(id) {
    if(id.includes('node_modules')) {
      if(id.includes('@supabase'))return 'database';
      if(/node_modules\/(react|react-dom|scheduler)\//.test(id))return 'react';
      if(/node_modules\/(recharts|d3-|victory-vendor)/.test(id))return 'charts';
    }
  }}}}
});
