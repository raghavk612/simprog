import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { precacheList } from './precache.mjs';
function walk(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const files = walk('dist').filter(f => !f.endsWith('sw.js'));
const hash = crypto.createHash('sha256');
for (const f of files) hash.update(fs.readFileSync(f));
const version = hash.digest('hex').slice(0, 12);
fs.writeFileSync(
  'dist/sw.js',
  `const CACHE='kangs-${version}';const FILES=${JSON.stringify(precacheList(files).map(f => './' + f.slice(5)))};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(file=>file==='./index.html'?new Request(new URL(file,self.registration.scope),{cache:'reload'}):file))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kangs-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;const cached=()=>caches.match(event.request,{ignoreSearch:true});
// A hashed build file (assets/) never changes under its name, so one the server no longer has (a tab opened before a
// deploy: a 404, or a page served in its place) is the copy this worker holds, if it holds one, whatever headers the
// copy varied by (a module script's request carries an Origin that install's did not).
const hashed=event.request.url.startsWith(new URL('assets/',self.registration.scope).href),gone=r=>!r.ok||(r.headers.get('content-type')||'').includes('text/html');
event.respondWith(fetch(event.request,event.request.mode==='navigate'?{cache:'no-cache'}:undefined).then(response=>{if(hashed&&gone(response))return caches.match(event.request,{ignoreSearch:true,ignoreVary:true}).then(r=>r||response);if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}return response;}).catch(()=>cached().then(async r=>r||(event.request.mode==='navigate'?await caches.match(new URL('index.html',self.registration.scope).href):null)||new Response('Offline asset unavailable',{status:503}))));});`,
);
console.log(`Offline cache: ${files.length} local assets (${version})`);
