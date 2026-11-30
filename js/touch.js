// Controles tactiles (movil / tablet). Capa HTML encima del juego:
//  - mitad izquierda: stick que aparece donde pones el pulgar (mover)
//  - derecha abajo: botones DISPARO (vertical), SALTO, NAVAJA y DASH
//  - derecha arriba: zona de apuntado: arrastra hacia donde quieras y dispara sola
//  - arriba: pausa (y menu cuando esta en pausa)
// En los menus la capa se oculta y se tocan las opciones directamente.
const Touch = {
  enabled: false,
  mode: 'menu',          // 'menu' | 'game'
  move: 0,
  aim: null,             // {x, y} mientras se arrastra en la zona de apuntado
  edges: {},             // pulsaciones de este frame
  held: {},

  init() {
    this.enabled = (navigator.maxTouchPoints || 0) > 0 && window.matchMedia('(pointer: coarse)').matches;
    if (!this.enabled) return;
    const css = document.createElement('style');
    css.textContent = `
      #tc{position:fixed;top:0;bottom:0;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);z-index:10;pointer-events:none;user-select:none;-webkit-user-select:none;font-family:Consolas,monospace}
      #tc.hide .g{display:none}
      #tc .zone{position:absolute;pointer-events:auto;touch-action:none}
      #tc .btn svg{width:62%;height:62%;pointer-events:none}
      #tc .btn{position:absolute;z-index:2;pointer-events:auto;touch-action:none;border-radius:50%;display:flex;align-items:center;justify-content:center;
        color:#fff;font-weight:bold;font-size:13px;text-shadow:0 1px 2px #000;background:rgba(20,20,40,.35);border:3px solid rgba(255,255,255,.55)}
      #tc .btn.on{background:rgba(255,210,63,.55)}
      #tc .knob{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid rgba(255,255,255,.7);display:none;pointer-events:none}
      #tc .ring{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid rgba(255,255,255,.35);display:none;pointer-events:none}
      #tc .hint{position:absolute;color:rgba(255,255,255,.75);font-size:12px;pointer-events:none;text-shadow:0 1px 3px #000;transition:opacity 1s}
      #tcrot{position:fixed;inset:0;z-index:20;background:#0b0e14;color:#ffd23f;display:none;align-items:center;justify-content:center;text-align:center;font:bold 20px Consolas,monospace;padding:20px}
      @media (orientation: portrait){ #tcrot{display:flex} }
    `;
    document.head.appendChild(css);
    const rot = document.createElement('div');
    rot.id = 'tcrot';
    rot.innerHTML = 'Gira el móvil<br>para jugar ⟳';
    document.body.appendChild(rot);

    const root = document.createElement('div');
    root.id = 'tc';
    root.className = 'hide';
    root.innerHTML = `
      <div class="zone g" id="tcMove" style="left:0;top:0;width:50%;height:100%"></div>
      <div class="zone g" id="tcAim" style="right:0;top:0;width:50%;height:100%"></div>
      <div class="hint g" id="tcHint" style="left:0;right:0;bottom:8px;text-align:center;font-size:13px">pulgar izquierdo: moverte · pulgar derecho: apuntar y disparar</div>
      <div class="btn g" id="tcFire"  style="right:92px;bottom:148px;width:62px;height:62px"><svg viewBox="0 0 40 40"><path d="M20 4 L28 14 H23 V24 H17 V14 H12 Z" fill="#fff"/><path d="M20 26 q-4 3 0 6 q4 3 0 6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg></div>
      <div class="btn g" id="tcJump"  style="right:88px;bottom:14px;width:70px;height:70px"><svg viewBox="0 0 40 40"><path d="M8 22 L20 10 L32 22" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 32 L20 20 L32 32" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/></svg></div>
      <div class="btn g" id="tcMelee" style="right:160px;bottom:78px;width:62px;height:62px"><svg viewBox="0 0 40 40"><path d="M9 33 L13 29" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M14 28 L33 7 L30 16 L17 30 Z" fill="#fff"/><path d="M11 25 L19 33" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg></div>
      <div class="btn g" id="tcDash"  style="right:16px;bottom:78px;width:62px;height:62px"><svg viewBox="0 0 40 40"><path d="M16 12 L30 20 L16 28 Z" fill="#fff"/><path d="M5 14 H13 M3 20 H13 M5 26 H13" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M6 33 H34" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/></svg></div>
      <div class="btn g" id="tcPause" style="left:50%;top:6px;margin-left:90px;width:40px;height:40px"><svg viewBox="0 0 40 40"><rect x="11" y="9" width="6" height="22" rx="2" fill="#fff"/><rect x="23" y="9" width="6" height="22" rx="2" fill="#fff"/></svg></div>
      <div class="btn" id="tcBack" style="left:50%;top:6px;margin-left:140px;width:40px;height:40px;display:none"><svg viewBox="0 0 40 40"><path d="M6 20 L20 8 L34 20" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 18 V32 H29 V18" stroke="#fff" stroke-width="4" fill="none" stroke-linejoin="round"/></svg></div>
      <div class="ring" id="tcRing"></div><div class="knob" id="tcKnob"></div>
      <div class="ring" id="tcRing2"></div><div class="knob" id="tcKnob2"></div>`;
    document.body.appendChild(root);
    this.root = root;

    const btn = (id, name) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.edges[name] = true; this.held[name] = true; el.classList.add('on'); });
      const up = () => { this.held[name] = false; el.classList.remove('on'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    };
    btn('tcFire', 'fire'); btn('tcJump', 'jump'); btn('tcMelee', 'melee'); btn('tcDash', 'dash');
    btn('tcPause', 'pause'); btn('tcBack', 'back');

    // stick flotante
    const stick = (zoneId, ringId, knobId, onMove, onEnd) => {
      const zone = document.getElementById(zoneId), ring = document.getElementById(ringId), knob = document.getElementById(knobId);
      let id = null, ox = 0, oy = 0, t0 = 0, far = 0;
      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (id !== null) return;
        id = e.pointerId; ox = e.clientX; oy = e.clientY; t0 = performance.now(); far = 0;
        Touch.edges.tap = true;   // cualquier toque sirve para cerrar mensajes
        try { zone.setPointerCapture(id); } catch (err) { /* sin captura */ }
        for (const el of [ring, knob]) { el.style.display = 'block'; el.style.left = ox + 'px'; el.style.top = oy + 'px'; }
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        let dx = e.clientX - ox, dy = e.clientY - oy;
        const d = Math.hypot(dx, dy), R = 55;
        far = Math.max(far, d / R);
        if (d > R) { dx *= R / d; dy *= R / d; }
        knob.style.left = (ox + dx) + 'px'; knob.style.top = (oy + dy) + 'px';
        onMove(dx / R, dy / R);
      });
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null; ring.style.display = knob.style.display = 'none';
        onEnd(performance.now() - t0 < 260 && far < 0.35);
      };
      zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    };
    stick('tcMove', 'tcRing', 'tcKnob', (x) => { this.move = Math.abs(x) < 0.25 ? 0 : Phaser.Math.Clamp(x * 1.3, -1, 1); }, () => { this.move = 0; });
    stick('tcAim', 'tcRing2', 'tcKnob2', (x, y) => {
      this.aim = Math.hypot(x, y) > 0.35 ? { x, y: Math.min(y, 0.3) } : null;
    }, (tap) => { this.aim = null; if (tap) this.edges.fire = true; });   // toque corto: disparo vertical
  },

  setMode(mode) {
    this.mode = mode;
    if (!this.enabled) return;
    this.root.classList.toggle('hide', mode !== 'game');
    const h = document.getElementById('tcHint');
    if (mode === 'game' && h) { h.style.opacity = '1'; clearTimeout(this._ht); this._ht = setTimeout(() => { h.style.opacity = '0'; }, 4000); }
    if (mode !== 'game') { this.move = 0; this.aim = null; this.held = {}; }
  },

  setPaused(p) {
    if (!this.enabled) return;
    document.getElementById('tcBack').style.display = p && this.mode === 'game' ? 'flex' : 'none';
  },

  // Lo pulsado desde el ultimo frame (y lo limpia)
  take() {
    const e = this.edges;
    this.edges = {};
    return e;
  },
};
