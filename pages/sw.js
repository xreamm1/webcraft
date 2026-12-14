importScripts('./invites.js')
const base = new URL('play/', self.registration.scope).href
const shell = new Set(['','index.html','progress.js','launcher.js','load.css','vista.webp','peerjs-1.5.5.min.js']
  .map(path=>new URL(path,self.registration.scope).href))
const shellCache = 'webcraft-public-v2'
const hostedBase = 'https://xreamm1.github.io/webcraft-cdn/game/'
const hostedCache = 'webcraft-hosted-26.3.9-v1'
self.oninstall = event => event.waitUntil((async()=>{
  const cache = await caches.open(shellCache)
  await Promise.allSettled(Array.from(shell, url => cache.add(url)))
  await self.skipWaiting()
})())
async function launcher(request) {
  const cache = await caches.open(shellCache)
  try {
    const response = await fetch(request,{signal:AbortSignal.timeout(8000)})
    if (response.ok) {
      await cache.put(request,response.clone()).catch(()=>{})
      return response
    }
    return await cache.match(request) || response
  } catch(e) {
    return await cache.match(request) || Response.error()
  }
}
self.onactivate = event => event.waitUntil(self.clients.claim())
self.onfetch = event => {
  const request = event.request
  if (request.method==='GET' && shell.has(request.url)) {
    event.respondWith(launcher(request))
    return
  }
  if (!request.url.startsWith(base)) return
  event.respondWith(serveWithInvites(request))
}
async function serveWithInvites(request) {
  const response = await serve(request)
  if (request.method !== 'GET' || response.status !== 200 ||
      new URL(request.url).pathname !== new URL('minecraft-web-net.js',base).pathname) return response
  const headers = new Headers(response.headers)
  for (const name of ['Content-Encoding','Content-Length','ETag','Content-MD5']) headers.delete(name)
  headers.set('Content-Type','application/javascript; charset=utf-8')
  const source = await response.text()
  return new Response(source + '\n;(' + installShortInvites.toString() + ')();', {headers})
}
async function serve(request) {
  const path = new URL(request.url).pathname
  const key = new URL(path, base).href + (path.endsWith('/') ? 'index.html' : '')
  const info = await (await caches.open('webcraft-config')).match(base)
  if (!info) return hosted(request, key)
  const cache = await caches.open(await info.text())
  const file = await cache.match(key)
  if (!file && key === base+'wasm-profiles.json')
    return Response.json({profiles:[{id:'vanilla',name:'Vanilla',clientWasm:'wasm-gc/classes263.wasm'}]})
  if (!file) return new Response('Missing local file', {status:404})
  const headers = new Headers(file.headers)
  headers.set('Cross-Origin-Opener-Policy','same-origin')
  headers.set('Cross-Origin-Embedder-Policy','require-corp')
  headers.set('Cross-Origin-Resource-Policy','same-origin')
  headers.set('Cache-Control','no-store')
  return new Response(request.method==='HEAD' ? null : file.body, {headers})
}

async function hosted(request, key) {
  const relative = key.slice(base.length)
  if (relative.startsWith('api/') || relative.startsWith('__')) return new Response('Unavailable', {status:404})
  if (relative === 'wasm-profiles.json') return Response.json({profiles:[{id:'vanilla',name:'Vanilla',clientWasm:'wasm-gc/classes263.wasm'}]})
  const cache = await caches.open(hostedCache)
  let file = await cache.match(key)
  if (!file) {
    try {
      file = await fetch(new URL(relative, hostedBase), {mode:'cors', credentials:'omit'})
      if (!file.ok) return new Response('Game file unavailable', {status:file.status})
      await cache.put(key, file.clone()).catch(()=>{})
    } catch (e) { return new Response('Game download failed. Check your connection and reload.', {status:502}) }
  }
  const headers = new Headers(file.headers)
  headers.set('Cross-Origin-Opener-Policy','same-origin')
  headers.set('Cross-Origin-Embedder-Policy','require-corp')
  headers.set('Cross-Origin-Resource-Policy','same-origin')
  headers.set('Cache-Control','no-store')
  return new Response(request.method==='HEAD' ? null : file.body, {status:file.status, headers})
}
