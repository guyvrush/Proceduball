// Coop inalambrico entre dos dispositivos (beta).
//
// El anfitrion juega la partida de verdad. Antes le mandaba al invitado un video del juego;
// ahora le manda la escena descrita con un lenguaje comun (ver mirror.js): cada objeto con su
// ID y solo lo que cambia en cada frame, mas los sonidos como eventos. El invitado la dibuja con
// sus propias imagenes, a su resolucion y casi sin retraso, y solo manda sus botones.
// (Net.VIDEO = true vuelve al modo de video.)
//
// Para encontrarse se usa un codigo de 4 letras y el servidor publico gratuito de PeerJS; una
// vez conectados, los dos dispositivos hablan directamente entre ellos (WebRTC).
const Net = {
  LIB: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  PREFIX: 'proceduball-b-',
  VIDEO: false,        // true: el modo antiguo (el anfitrion manda un video de la partida)
  view: null,          // invitado: MirrorView que reproduce la escena del anfitrion
  ALPHA: 'ABCDEFGHJKLMNPQRSTUVWXYZ',     // sin I ni O, que se confunden con 1 y 0
  role: null,          // 'host' | 'guest' | null
  peer: null, conn: null, call: null,
  code: '', remoteName: '',
  inState: {}, inEdges: {},
  onLost: null,

  name() {
    try { return localStorage.getItem('burbujas.netName') || ''; } catch (e) { return ''; }
  },
  setName(n) { try { localStorage.setItem('burbujas.netName', n); } catch (e) {} },

  loadLib() {
    if (window.Peer) return Promise.resolve();
    if (this._libP) return this._libP;
    this._libP = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = this.LIB; s.onload = ok; s.onerror = () => { this._libP = null; ko(new Error('sin conexión')); };
      document.head.appendChild(s);
    });
    return this._libP;
  },

  close(notify) {
    try { if (notify && this.conn && this.conn.open) this.conn.send({ t: 'end' }); } catch (e) {}
    try { if (this.call) this.call.close(); } catch (e) {}
    try { if (this.conn) this.conn.close(); } catch (e) {}
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    Object.assign(this, { role: null, peer: null, conn: null, call: null, code: '', inState: {}, inEdges: {}, pending: [], playing: false, view: null, zbuf: {} });
    NetUI.video(null);
  },

  // ---------------- anfitrion ----------------
  async host(status) {
    await this.loadLib();
    const tryOpen = (left) => {
      this.code = Array.from({ length: 4 }, () => this.ALPHA[Math.floor(Math.random() * this.ALPHA.length)]).join('');
      const peer = new Peer(this.PREFIX + this.code, { debug: 0 });
      this.peer = peer;
      peer.on('open', () => { this.role = 'host'; status('code', this.code); });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && left > 0) { peer.destroy(); tryOpen(left - 1); }
        else status('error', e.type === 'network' || e.type === 'server-error' ? 'No hay conexión con el servidor' : 'Error: ' + e.type);
      });
      peer.on('connection', (conn) => {
        if (this.conn) { conn.close(); return; }          // solo un invitado
        this.conn = conn;
        conn.on('open', () => {
          conn.send({ t: 'hi', name: this.name() || 'Anfitrión', v: (window.CHANNEL === 'beta' ? 'beta ' : 'demo ') + window.BUILD });
        });
        conn.on('data', (m) => this.onData(m, status));
        conn.on('close', () => this.lost());
      });
    };
    tryOpen(5);
  },

  // emite la imagen del juego (y su sonido) al invitado
  startStream() {
    const canvas = window.game && window.game.canvas;
    if (!canvas || !canvas.captureStream || !this.conn) return false;
    // 60 fps: con 30 cada imagen llega hasta 33 ms mas tarde
    const stream = canvas.captureStream(60);
    try {
      const snd = window.game.sound;
      if (snd.context && snd.masterVolumeNode) {
        const dest = snd.context.createMediaStreamDestination();
        snd.masterVolumeNode.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
    } catch (e) { /* sin sonido para el invitado */ }
    // juego en movimiento: antes fluidez y poco retraso que nitidez maxima
    stream.getVideoTracks().forEach((t) => { try { t.contentHint = 'motion'; } catch (e) {} });
    this.call = this.peer.call(this.conn.peer, stream);
    // menos retraso: la imagen se codifica a ~540 lineas (el lienzo del movil puede ser enorme
    // y codificarlo entero tarda), se prioriza mantener los fps y se limita el bitrate para
    // que no se formen colas en la wifi
    setTimeout(() => {
      try {
        const pc = this.call && this.call.peerConnection;
        if (!pc) return;
        for (const sd of pc.getSenders()) {
          if (!sd.track || sd.track.kind !== 'video') continue;
          const prm = sd.getParameters();
          prm.encodings = prm.encodings && prm.encodings.length ? prm.encodings : [{}];
          prm.encodings[0].maxBitrate = 2500000;
          prm.encodings[0].maxFramerate = 60;
          prm.encodings[0].scaleResolutionDownBy = Math.max(1, (canvas.height || 540) / 540);
          try { prm.encodings[0].priority = 'high'; prm.encodings[0].networkPriority = 'high'; } catch (e) {}
          prm.degradationPreference = 'maintain-framerate';
          sd.setParameters(prm).catch(() => {});
        }
      } catch (e) { /* valores por defecto */ }
    }, 800);
    return true;
  },

  // botones del invitado: lo mantenido se sobrescribe, lo pulsado se acumula hasta leerlo
  EDGES: ['fire', 'jump', 'dash', 'melee', 'fist', 'pause', 'confirm', 'back', 'backKey', 'quit', 'navUp', 'navDown', 'navLeft', 'navRight', 'touchPause'],
  take() {
    const c = { ...this.inState, ...this.inEdges };
    this.inEdges = {};
    return c;
  },

  // ---------------- invitado ----------------
  async join(code, status) {
    await this.loadLib();
    const peer = new Peer({ debug: 0 });
    this.peer = peer;
    this.code = code;
    peer.on('error', (e) => status('error', e.type === 'peer-unavailable' ? 'No hay ninguna partida con el código ' + code : e.type === 'network' || e.type === 'server-error' ? 'No hay conexión con el servidor' : 'Error: ' + e.type));
    peer.on('open', () => {
      const conn = peer.connect(this.PREFIX + code, { serialization: 'json', reliable: true });
      this.conn = conn;
      conn.on('open', () => { this.role = 'guest'; conn.send({ t: 'hi', name: this.name() || 'Invitado', v: (window.CHANNEL === 'beta' ? 'beta ' : 'demo ') + window.BUILD }); });
      conn.on('data', (m) => this.onData(m, status));
      conn.on('close', () => this.lost());
    });
    peer.on('call', (call) => {
      this.call = call;
      call.answer();
      call.on('stream', (s) => {
        this.lowLatency(call);
        NetUI.video(s); status('playing');
      });
    });
  },

  // invitado: sin colchon de espera en el reproductor (el navegador guarda por defecto unos
  // cientos de ms de video para que no se corte; aqui preferimos lo mas reciente)
  lowLatency(call) {
    const apply = () => {
      try {
        const pc = call && call.peerConnection;
        if (!pc) return;
        for (const r of pc.getReceivers()) {
          try { r.playoutDelayHint = 0; } catch (e) {}
          try { r.jitterBufferTarget = 0; } catch (e) {}
        }
      } catch (e) {}
    };
    apply();
    setTimeout(apply, 1000);
    setTimeout(apply, 4000);
  },

  // PeerJS descarta (sin avisar) los mensajes de mas de ~16 KB: los grandes van en trozos
  // de texto y el otro lado los vuelve a juntar
  ZCHUNK: 3000,
  send(m) {
    try {
      if (!this.conn || !this.conn.open) return;
      const js = JSON.stringify(m);
      if (js.length <= this.ZCHUNK) { this.conn.send(m); return; }
      const id = (this.zid = (this.zid || 0) + 1);
      const n = Math.ceil(js.length / this.ZCHUNK);
      for (let i = 0; i < n; i++) this.conn.send({ t: 'z', id, i, n, d: js.slice(i * this.ZCHUNK, (i + 1) * this.ZCHUNK) });
    } catch (e) {}
  },

  onData(m, status) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'z') {
      const z = this.zbuf || (this.zbuf = {});
      const b = z[m.id] || (z[m.id] = { n: m.n, got: 0, parts: [] });
      if (b.parts[m.i] === undefined) { b.parts[m.i] = m.d; b.got++; }
      if (b.got === b.n) {
        delete z[m.id];
        let full = null;
        try { full = JSON.parse(b.parts.join('')); } catch (e) { this.zFail = (this.zFail || 0) + 1; }
        if (full) this.onData(full, status);
      }
      return;
    }
    if (m.t === 'rs' && this.role === 'host') { this.resyncs = (this.resyncs || 0) + 1; Mirror.resync(); return; }
    if (m.t === 'err' && this.role === 'host') { if (CFG.BETA) Toast.show('Invitado: ' + String(m.msg).slice(0, 120), 5000); return; }
    if (m.t === 'hi') {
      this.remoteName = String(m.name || '').slice(0, 16);
      // los dos tienen que tener la misma version del juego (si no, no se entienden)
      const myCh = window.CHANNEL === 'beta' ? 'beta' : 'demo';
      const mine = myCh + ' ' + window.BUILD;
      if (m.v !== mine) {
        const who = this.remoteName || 'el otro dispositivo';
        const [ch, ver] = String(m.v || '').split(' ');
        if (!m.v) {
          status('error', who + ' tiene una versión antigua del juego. Que lo reinicie para actualizarse y volved a probar.');
        } else if (ch !== myCh) {
          status('error', 'Uno está en la ' + myCh.toUpperCase() + ' y ' + who + ' en la ' + String(ch).toUpperCase() + ': abrid los dos la misma.');
        } else if (this.cmpVer(ver, window.BUILD) > 0) {
          // este es el desactualizado: se le ofrece actualizar ya
          Net.close();
          NetUI.needUpdate(ver, who);
        } else {
          status('error', who + ' tiene la versión ' + ver + ', más antigua que la tuya (' + window.BUILD + '). Le ha salido un aviso para reiniciar el juego y actualizarse; luego volved a conectar.');
        }
        return;
      }
      status('connected', this.remoteName);
    }
    else if (this.role === 'guest' && (m.t === 'f' || m.t === 'ms' || m.t === 'me')) {
      // la escena del invitado tarda un momento en arrancar: lo que llegue antes se guarda
      if (!this.view) {
        (this.pending || (this.pending = [])).push(m);
        if (m.t === 'ms' && !this.playing) { this.playing = true; status('playing'); }
        return;
      }
      this.mirrorMsg(m);
    }
    else if (m.t === 'tap' && this.role === 'host') { (this.taps || (this.taps = [])).push(m); if (this.taps.length > 8) this.taps.shift(); }
    else if (m.t === 'pi') this.send({ t: 'po', ts: m.ts });           // ping: se devuelve tal cual
    else if (m.t === 'po') { this.ping = Math.round(performance.now() - m.ts); }
    else if (m.t === 'in' && this.role === 'host') {
      const c = m.c || {};
      this.inState = { move: c.move || 0, aim: c.aim || null, stance: !!c.stance, kAim: c.kAim || 0 };
      for (const k of this.EDGES) if (c[k]) this.inEdges[k] = true;
    } else if (m.t === 'end') this.lost();
  },

  // compara versiones tipo 2.10.3: >0 si a es mas nueva que b
  cmpVer(a, b) {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
    return 0;
  },

  mirrorMsg(m) {
    const v = this.view;
    if (m.t === 'f') v.frame(m);
    else if (m.t === 'ms') { v.reset(m); if (v.onStart) v.onStart(); }
    else { v.reset(null); if (v.onEnd) v.onEnd(); }
  },

  attachView(v) {
    this.view = v;
    const q = this.pending || [];
    this.pending = [];
    for (const m of q) this.mirrorMsg(m);
  },

  lost() {
    if (!this.role && !this.conn) return;
    const was = this.role;
    const cb = this.onLost;
    this.close();
    if (cb) cb(was);
  },
};

// Ventana del modo inalambrico (HTML por encima del juego) y video del invitado
const NetUI = {
  el: null,
  open(scene, onDone) {
    this.close();
    const d = document.createElement('div');
    d.id = 'netui';
    d.innerHTML = `
      <style>
        #netui{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:rgba(5,6,12,.72);font-family:Consolas,"Courier New",monospace;color:#fff}
        #netui .box{background:#191c2b;border:3px solid #ffd23f;border-radius:14px;padding:18px 22px;min-width:300px;max-width:90vw;text-align:center}
        #netui h2{margin:0 0 10px;color:#ffd23f;font-size:20px}
        #netui button{display:block;width:100%;margin:8px 0;padding:10px;font:bold 17px Consolas,monospace;color:#111;background:#ffd23f;border:0;border-radius:8px}
        #netui button.sec{background:#3a3f55;color:#fff}
        #netui input{width:100%;box-sizing:border-box;padding:9px;font:bold 22px Consolas,monospace;text-align:center;letter-spacing:6px;text-transform:uppercase;border-radius:8px;border:2px solid #555;background:#0e1018;color:#fff}
        #netui .code{font-size:46px;letter-spacing:10px;color:#3bd6c6;margin:6px 0}
        #netui .msg{font-size:14px;color:#c4ccd8;margin:8px 0;white-space:pre-line}
      </style>
      <div class="box"><h2>COOP INALÁMBRICO</h2><div id="netBody"></div></div>`;
    document.body.appendChild(d);
    this.el = d;
    this.scene = scene;
    this.onDone = onDone;
    this.home();
  },
  body(html) { const b = document.getElementById('netBody'); if (b) b.innerHTML = html; return b; },
  btn(id, fn) { const b = document.getElementById(id); if (b) b.onclick = (e) => { e.preventDefault(); fn(); }; },

  home() {
    const nm = Net.name();
    this.body(`
      <div class="msg">Tu nombre (lo verá el otro jugador)</div>
      <input id="netName" maxlength="12" value="${nm.replace(/"/g, '')}" style="letter-spacing:1px;font-size:18px;text-transform:none">
      <button id="netHost">CREAR PARTIDA</button>
      <button id="netJoin">UNIRSE CON CÓDIGO</button>
      <button id="netCancel" class="sec">VOLVER</button>
      <div class="msg">Los dos dispositivos necesitan internet.</div>`);
    const save = () => { const v = (document.getElementById('netName').value || '').trim().slice(0, 12); if (v) Net.setName(v); };
    this.btn('netHost', () => { save(); this.hosting(); });
    this.btn('netJoin', () => { save(); this.joining(); });
    this.btn('netCancel', () => this.cancel());
  },

  hosting() {
    this.body(`<div class="msg">Creando partida…</div><button id="netCancel" class="sec">CANCELAR</button>`);
    this.btn('netCancel', () => this.cancel());
    Net.host((st, v) => {
      if (st === 'code') {
        this.body(`<div class="msg">Dile al otro jugador que entre en<br>COOP › INALÁMBRICO › UNIRSE<br>y escriba este código:</div>
          <div class="code">${v}</div><div class="msg">Esperando…</div><button id="netCancel" class="sec">CANCELAR</button>`);
        this.btn('netCancel', () => this.cancel());
      } else if (st === 'connected') {
        this.body(`<div class="msg">Conectado con</div><div class="code" style="font-size:28px;letter-spacing:2px">${this.esc(v)}</div>`);
        setTimeout(() => { const cb = this.onDone; this.close(); if (cb) cb('host'); }, 900);
      } else if (st === 'error') this.fail(v);
    }).catch(() => this.fail('No se pudo cargar la conexión (¿sin internet?)'));
  },

  joining() {
    this.body(`<div class="msg">Código de la partida</div><input id="netCode" maxlength="4" autocomplete="off" autocapitalize="characters">
      <button id="netGo">UNIRSE</button><button id="netCancel" class="sec">VOLVER</button>`);
    const inp = document.getElementById('netCode');
    setTimeout(() => inp && inp.focus(), 50);
    this.btn('netCancel', () => this.home());
    this.btn('netGo', () => {
      const code = (inp.value || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 4) return;
      // se prepara ya el video con este toque, para que luego pueda sonar
      NetUI.prepareVideo();
      this.body(`<div class="msg">Conectando con ${code}…</div><button id="netCancel" class="sec">CANCELAR</button>`);
      this.btn('netCancel', () => this.cancel());
      Net.join(code, (st, v) => {
        if (st === 'connected') this.body(`<div class="msg">Conectado con</div><div class="code" style="font-size:28px;letter-spacing:2px">${this.esc(v)}</div><div class="msg">Esperando a que ${this.esc(v)} empiece la partida…</div><button id="netCancel" class="sec">SALIR</button>`), this.btn('netCancel', () => this.cancel());
        else if (st === 'playing') { const cb = this.onDone; this.close(); if (cb) cb('guest'); }
        else if (st === 'error') this.fail(v);
      }).catch(() => this.fail('No se pudo cargar la conexión (¿sin internet?)'));
    });
  },

  // el otro dispositivo tiene una version mas nueva: reiniciar el juego con la ultima
  needUpdate(ver, who) {
    this.body(`<div class="msg">${this.esc(who)} tiene una versión más nueva del juego (${this.esc(ver)}) y tú la ${this.esc(window.BUILD)}.</div>
      <div class="msg">Reinicia el juego para actualizarte y volved a conectar.</div>
      <button id="netUpd">REINICIAR Y ACTUALIZAR</button><button id="netBack" class="sec">VOLVER</button>`);
    this.btn('netUpd', () => { location.replace(location.pathname + '?v=' + encodeURIComponent(ver) + '&t=' + Date.now()); });
    this.btn('netBack', () => this.home());
  },

  fail(msg) {
    Net.close();
    this.body(`<div class="msg">${this.esc(msg)}</div><button id="netBack">VOLVER</button>`);
    this.btn('netBack', () => this.home());
  },
  cancel() { Net.close(); const cb = this.onDone; this.close(); if (cb) cb(null); },
  close() { if (this.el) this.el.remove(); this.el = null; },
  esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

  // video a pantalla completa en el invitado (debajo de los controles tactiles)
  prepareVideo() {
    let v = document.getElementById('netVideo');
    if (!v) {
      v = document.createElement('video');
      v.id = 'netVideo';
      v.setAttribute('playsinline', ''); v.autoplay = true;
      v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:5;display:none';
      document.body.appendChild(v);
    }
    try { v.play().catch(() => {}); } catch (e) {}
    return v;
  },
  video(stream) {
    const v = stream ? this.prepareVideo() : document.getElementById('netVideo');
    if (!v) return;
    if (!stream) { v.srcObject = null; v.style.display = 'none'; return; }
    v.srcObject = stream;
    v.style.display = 'block';
    v.play().catch(() => {
      // sin permiso para sonar: el primer toque lo arranca
      v.muted = true; v.play().catch(() => {});
      const go = () => { v.muted = false; v.play().catch(() => {}); document.removeEventListener('pointerdown', go); };
      document.addEventListener('pointerdown', go);
    });
  },
};

// Escena del invitado: dibuja la partida a partir de lo que describe el anfitrion (MirrorView)
// y le manda sus botones
class NetGuestScene extends Phaser.Scene {
  constructor() { super('NetGuest'); }
  create() {
    Controls.attach(this);
    Music.stop();
    Touch.setMode('game');
    Touch.setPaused(false);
    this.cameras.main.setBackgroundColor('#000000');
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);   // mismas coordenadas que la partida
    if (this.sound.locked && CFG.TOUCH) Toast.show('Toca la pantalla para activar el sonido', 3000);
    this.wait = this.add.text(CFG.W / 2, CFG.H / 2, 'Esperando a que el anfitrión empiece la partida...', {
      fontFamily: 'Consolas, "Courier New", monospace', fontSize: '20px', color: '#c4ccd8', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(100);
    const view = new MirrorView(this);
    // en el menu (elegir personaje) el invitado toca las caras; en la partida, los botones
    view.onStart = () => { this.wait.setVisible(false); Touch.setMode(view.hostScene === 'Menu' ? 'menu' : 'game'); };
    this.input.on('pointerdown', (p) => {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      Net.send({ t: 'tap', x: Math.round(w.x), y: Math.round(w.y) });
    });
    view.onEnd = () => { this.wait.setVisible(true); Touch.setMode('menu'); };
    Net.attachView(view);
    // ida y vuelta de los mensajes (en la beta, abajo a la derecha)
    this.pingText = this.add.text(CFG.W + 2 * CFG.OX - 6, CFG.H + 2 * CFG.OY - 4, '', {
      fontFamily: 'Consolas, "Courier New", monospace', fontSize: '12px', color: '#9aa4b2', stroke: '#000', strokeThickness: 3,
    }).setOrigin(1, 1).setDepth(100).setScrollFactor(0).setVisible(!!CFG.BETA);
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      Net.send({ t: 'pi', ts: performance.now() });
      // beta: diagnostico (ida y vuelta, objetos, frames recibidos, errores, trozos perdidos)
      this.pingText.setText((Net.ping !== undefined ? 'ping ' + Net.ping + ' ms' : 'ping -') +
        '  obj ' + view.objs.size + '  fr ' + (view.frames || 0) + '  err ' + (view.errors || 0) + (Net.zFail ? '  z ' + Net.zFail : '') +
        (view.lastErr ? '\n' + view.lastErr.slice(0, 70) : ''));
    } });
    this.events.once('shutdown', () => { if (Net.view === view) Net.view = null; view.reset(null); });
  }
  update() {
    const c = Controls.poll();
    Net.send({ t: 'in', c: {
      move: c.move, aim: c.aim, stance: c.stance, kAim: c.kAim,
      fire: c.fire, jump: c.jump, dash: c.dash, melee: c.melee, fist: c.fist, pause: c.pause, confirm: c.confirm,
      back: c.back, backKey: c.backKey, quit: c.quit, navUp: c.navUp, navDown: c.navDown, navLeft: c.navLeft, navRight: c.navRight, touchPause: c.touchPause,
    } });
  }
}
