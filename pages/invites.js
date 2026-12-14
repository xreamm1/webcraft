/* Runs in the browser alongside WebCraft's existing direct LAN transport.
 * PeerJS carries one offer and one answer. Game traffic stays on WebCraft's channel.
 */
function installShortInvites() {
  const lan = globalThis.__minecraftP2pLan
  if (!lan || typeof document === 'undefined' || lan.shortInvites) return
  const prefix = 'webcraft-lan-v1-'
  const numeric = code => /^[0-9]{6}$/.test(String(code).trim())
  let hosting, joining, loading
  function loadPeer() {
    if (window.Peer) return Promise.resolve()
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = new URL('../peerjs-1.5.5.min.js', location.href).href
      script.onload = resolve
      script.onerror = () => { loading = null; reject(Error('Invite service unavailable')) }
      document.head.append(script)
    })
    return loading
  }
  function newPeer(id) {
    return new Peer(id, {secure:true, config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}})
  }
  function randomCode() {
    const n = new Uint32Array(1)
    do { crypto.getRandomValues(n) } while (n[0] >= 4294000000)
    return String(n[0] % 1000000).padStart(6,'0')
  }
  function panel() {
    const el = document.createElement('div')
    el.setAttribute('role','status')
    el.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#111e;color:#fff;padding:10px 16px;font:15px/1.5 monospace;text-align:center;border:1px solid #999;white-space:pre-line;width:max-content;max-width:90vw;pointer-events:auto'
    ;(document.fullscreenElement || document.body).append(el)
    return (text, buttons={}) => {
      if (!text) return el.remove()
      el.textContent = text
      for (const [label,click] of Object.entries(buttons)) {
        const button = document.createElement('button')
        button.textContent = label
        button.style.cssText = 'margin-left:10px;padding:5px 12px;color:#111;background:#bef09b;cursor:pointer'
        button.onclick = click
        el.append(button)
      }
    }
  }
  function end(s, notice) {
    if (!s || s.done) return
    s.done = true
    clearTimeout(s.timer)
    clearInterval(s.watch)
    if (s.peer) s.peer.destroy()
    if (s === hosting) hosting = null
    if (s === joining) joining = null
    s.show(notice)
    if (notice) setTimeout(()=>s.show(),4500)
  }
  function createOffer(cb) {
    end(hosting)
    const s = hosting = {show:panel(), attempts:0}
    lan.createOffer((offer,error)=>{
      if (s.done) return
      if (!offer || error) { end(s); return cb('',error || 'No invite') }
      s.offer = offer
      function fallback() {
        if (s.done) return
        end(s, s.ready ? 'Invite expired. Choose New for a fresh code.' : 'Short codes unavailable. Use the full invite.')
        if (!s.ready) cb(offer,'')
      }
      function register() {
        if (s.done) return
        const code = randomCode()
        const peer = s.peer = newPeer(prefix+code)
        peer.on('error', e=>{
          if (s.done || peer !== s.peer) return
          if (!s.ready && e.type === 'unavailable-id' && ++s.attempts < 4) {
            peer.destroy()
            return register()
          }
          fallback()
        })
        peer.on('open',()=>{
          if (s.done || s.ready || peer !== s.peer) return
          s.ready = true
          s.code = code
          clearTimeout(s.timer)
          s.timer = setTimeout(fallback,300000)
          s.show('LAN code  '+code+'  ·  5 min\nYour friend enters this code. No reply needed.')
          cb(code,'')
          s.watch = setInterval(()=>{ if (lan.pendingOfferCode() !== offer) end(s) },500)
        })
        peer.on('connection',conn=>{
          if (s.done || !s.ready || s.conn || conn.label !== 'wc-invite') return conn.close()
          s.conn = conn
          conn.on('open',()=>{
            if (s.done) return
            s.show('Join request for '+code+' · Expecting a friend?', {
              Allow:()=>{
                if (s.done || lan.pendingOfferCode() !== offer) return end(s)
                s.show('Connecting…')
                conn.once('data',answer=>{
                  if (s.done || lan.pendingOfferCode() !== offer) return
                  if (typeof answer !== 'string' || answer.length > 16384 || !lan.isReplyCode(answer)) return fallback()
                  lan.acceptAnswer(answer,ok=>end(s,ok ? 'Reply received' : 'Connection failed. Choose New.'))
                })
                conn.send(offer)
              },
              Deny:()=>end(s,'Invite cancelled. Choose New.')
            })
          })
          conn.on('close',()=>{ if (!s.done) fallback() })
          conn.on('error',fallback)
        })
      }
      s.timer = setTimeout(fallback,10000)
      loadPeer().then(register).catch(fallback)
    })
  }
  function guestAcceptOffer(raw, cb) {
    end(joining)
    if (!numeric(raw)) return lan.guestAcceptOffer(raw,cb)
    lan.closeGuest()
    const s = joining = {show:panel()}
    s.show('Finding host…')
    function fail(msg) {
      if (s.done) return
      end(s)
      lan.closeGuest()
      cb('',msg)
    }
    const unavailable = () => fail('Code unavailable. Ask for a new invite.')
    s.timer = setTimeout(unavailable,15000)
    loadPeer().then(()=>{
      if (s.done) return
      const peer = s.peer = newPeer('wc-guest-'+crypto.randomUUID())
      peer.on('error',unavailable)
      peer.once('open',()=>{
        if (s.done) return
        const conn = peer.connect(prefix+raw.trim(), {label:'wc-invite',serialization:'json',reliable:true})
        conn.on('error',unavailable)
        conn.on('close',()=>{ if (!s.sent) unavailable() })
        conn.on('open',()=>{
          clearTimeout(s.timer)
          s.timer = setTimeout(unavailable,60000)
          s.show('Waiting for host approval…')
        })
        conn.once('data',offer=>{
          if (s.done) return
          if (typeof offer !== 'string' || offer.length > 16384 || !lan.isInviteCode(offer)) return unavailable()
          s.show('Connecting…')
          lan.guestAcceptOffer(offer,(answer,error)=>{
            if (s.done) return
            if (error || !answer) return fail(error || 'No reply')
            s.sent = true
            conn.send(answer)
            s.watch = setInterval(()=>{
              const state = lan.guestState()
              if (state === 'open') end(s)
              else if (state === 'error' || state === 'closed') fail('Direct connection failed')
            },150)
          })
        })
      })
    }).catch(unavailable)
  }
  globalThis.__minecraftP2pLan = Object.freeze({...lan, shortInvites:true,
    isInviteCode:code=>numeric(code) || lan.isInviteCode(code),
    createOffer, guestAcceptOffer,
    pendingOfferCode:()=>hosting?.code || lan.pendingOfferCode(),
    guestState:()=>joining && lan.guestState() !== 'open' ? 'waiting' : lan.guestState(),
    closeGuest(){end(joining);lan.closeGuest()},
    stopHost(){end(hosting);lan.stopHost()}
  })
  window.addEventListener('pagehide',()=>{end(hosting);end(joining)})
}
