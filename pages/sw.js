const base = new URL('play/', self.registration.scope).href
self.oninstall = event => event.waitUntil(self.skipWaiting())
self.onactivate = event => event.waitUntil(self.clients.claim())
self.onfetch = event => {
  const request = event.request
  if (!request.url.startsWith(base)) return
  event.respondWith(serve(request))
}
async function serve(request) {
  const path = new URL(request.url).pathname
  const key = new URL(path, base).href + (path.endsWith('/') ? 'index.html' : '')
  const info = await (await caches.open('webcraft-config')).match(base)
  if (!info) return Response.redirect(self.registration.scope)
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
