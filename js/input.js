// Entrada unificada: teclado y mando (Gamepad API).
// Cada escena llama a Controls.attach(this) en create() y a Controls.poll()
// una vez por frame.
//
// Controles de juego:
//   Mover:     stick izquierdo / cruceta        ·  ← → / A D
//   Apuntar:   stick derecho (doble stick)      ·  mantener ↑ (+ ← →)
//   Disparar:  gatillo RT / R2 (o LT / L2)      ·  ESPACIO / J
//   Saltar:    A (Xbox) / X (PlayStation)       ·  Z / K
//   Pausa:     Start                            ·  P
//   Los demas botones quedan libres para futuras habilidades.
//
// Asignaciones por mando: si el navegador reconoce el mando ("standard")
// se usa la disposicion estandar; si no (pasa en Linux con algunos mandos),
// se usa una suposicion, y desde Opciones > Configurar mando se puede
// grabar la buena. Se guarda por modelo de mando en localStorage.
//   { b: i }          boton i
//   { a: i, p: 1|-1 } eje i usado como boton (gatillo / cruceta), en ese sentido
//   { a: i, s: 1|-1 } eje de stick (s corrige el sentido)
const Controls = {
  keys: null,
  prev: {},
  pressed: {},

  STANDARD: {
    fire: [{ b: 7 }, { b: 6 }], jump: { b: 0 }, dash: { b: 5 }, melee: { b: 2 }, back: { b: 1 }, pause: { b: 9 }, select: { b: 8 },
    lx: { a: 0, s: 1 }, ly: { a: 1, s: 1 }, rx: { a: 2, s: 1 }, ry: { a: 3, s: 1 },
    up: { b: 12 }, down: { b: 13 }, left: { b: 14 }, right: { b: 15 },
  },
  // Movil (mandos por Bluetooth): mismo esquema que la 3DS. R1 dispara, L1 dash, R2 navaja,
  // L2 punetazos, abajo (A Xbox / B Switch) salta
  MOBILE: {
    fire: { b: 5 }, jump: { b: 0 }, dash: { b: 4 }, melee: { b: 7 }, fist: { b: 6 }, back: { b: 1 }, pause: { b: 9 }, select: { b: 8 },
    lx: { a: 0, s: 1 }, ly: { a: 1, s: 1 }, rx: { a: 2, s: 1 }, ry: { a: 3, s: 1 },
    up: { b: 12 }, down: { b: 13 }, left: { b: 14 }, right: { b: 15 },
  },
  // Orden tipico de Linux (joydev / xpad) cuando el navegador no conoce el mando
  GUESS: {
    fire: [{ a: 5, p: 1 }, { a: 2, p: 1 }], jump: { b: 0 }, dash: { b: 5 }, melee: { b: 2 }, back: { b: 1 }, pause: { b: 7 }, select: { b: 6 },
    lx: { a: 0, s: 1 }, ly: { a: 1, s: 1 }, rx: { a: 3, s: 1 }, ry: { a: 4, s: 1 },
    up: { a: 7, p: -1 }, down: { a: 7, p: 1 }, left: { a: 6, p: -1 }, right: { a: 6, p: 1 },
  },

  attach(scene) {
    this.keys = scene.input.keyboard.addKeys({
      left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', a: 'A', d: 'D', w: 'W', s: 'S',
    });
    this.pressed = {};
    scene.input.keyboard.on('keydown', (e) => {
      if (!e.repeat) this.pressed[e.code] = true;
    });
    // Clic izquierdo = disparar / aceptar. En la Steam Deck, si Steam aplica la
    // plantilla de "navegador web", el gatillo derecho llega como clic.
    scene.input.on('pointerdown', (ptr) => {
      // en pantallas tactiles los toques no cuentan como clic (hay botones propios)
      if (Touch.enabled && ptr.wasTouch) {
        if (Touch.mode === 'game') Touch.edges.tap = true;   // tocar la pantalla: aceptar mensajes
        return;
      }
      if (ptr.leftButtonDown()) this.pressed.Mouse0 = true;
    });
    // lo que ya estaba pulsado al cambiar de escena no cuenta como nuevo
    this.prev = { _block: true };
  },

  _pads() {
    if (!navigator.getGamepads) return [];
    return Array.from(navigator.getGamepads()).filter((p) => p && p.connected);
  },

  padName() {
    const pad = this._pads()[0];
    return pad ? pad.id.replace(/\s*\(.*\)\s*$/, '') : null;
  },

  // Asignacion en uso para un mando
  bindingFor(pad) {
    try {
      const saved = JSON.parse(localStorage.getItem('burbujas.pad.' + pad.id) || 'null');
      if (saved) return { ...this.baseFor(pad), ...saved };
    } catch (e) {}
    return this.baseFor(pad);
  },

  baseFor(pad) {
    if (pad.mapping !== 'standard') return this.GUESS;
    return CFG.TOUCH ? this.MOBILE : this.STANDARD;
  },

  isCustom(pad) {
    return !!localStorage.getItem('burbujas.pad.' + pad.id);
  },

  saveBinding(pad, bind) {
    localStorage.setItem('burbujas.pad.' + pad.id, JSON.stringify(bind));
  },

  resetBinding(pad) {
    localStorage.removeItem('burbujas.pad.' + pad.id);
  },

  // Valor 0..1 de una asignacion de tipo boton
  _btn(pad, bind) {
    if (!bind) return 0;
    if (Array.isArray(bind)) return Math.max(...bind.map((x) => this._btn(pad, x)));
    if (bind.b !== undefined) {
      const b = pad.buttons[bind.b];
      return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0;
    }
    if (bind.a !== undefined) {
      const v = pad.axes[bind.a] || 0;
      return Phaser.Math.Clamp(v * (bind.p || 1), 0, 1);
    }
    return 0;
  },

  // Valor -1..1 de un eje de stick
  _axis(pad, bind) {
    if (!bind || bind.a === undefined) return 0;
    const v = (pad.axes[bind.a] || 0) * (bind.s || 1);
    return Math.abs(v) < CFG.DEADZONE ? 0 : v;
  },

  // Flanco de subida con histeresis (para gatillos analogicos)
  _edge(name, value) {
    const was = this.prev[name] || false;
    const now = was ? value > 0.3 : value > 0.55;
    this.prev[name] = now;
    return now && !was && !this.prev._block;
  },

  // El navegador no deja sonar audio hasta que el jugador interactua con la pagina. Tocar o
  // pulsar una tecla lo activa; un boton de mando no siempre cuenta, pero se intenta.
  wakeAudio() {
    const snd = window.game && window.game.sound;
    if (!snd || !snd.locked || !snd.context || this._waking) return;
    this._waking = true;
    snd.context.resume().then(() => {
      this._waking = false;
      if (snd.context.state === 'running' && snd.locked) { snd.locked = false; snd.emit('unlocked', snd); }
    }).catch(() => { this._waking = false; });
  },

  rumble(ms, weak, strong) {
    // movil: vibracion del telefono en los golpes fuertes (Android; el iPhone no la permite desde la web)
    if (CFG.TOUCH && strong >= 0.5 && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* sin vibracion */ } }
    for (const pad of this._pads()) {
      const act = pad.vibrationActuator;
      if (!act || !act.playEffect) continue;
      try {
        const done = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong });
        if (done && done.catch) done.catch(() => {});
      } catch (e) { /* mando sin vibracion */ }
    }
  },

  // Lee teclado (useKeys), los mandos de la lista y el tactil (useTouch). pre separa el
  // estado de flancos de cada jugador cuando hay varios.
  _build(p, pads, useKeys, useTouch, pre) {
    const k = useKeys ? this.keys : { left: {}, right: {}, up: {}, down: {}, a: {}, d: {}, w: {}, s: {} };

    const kLeft = k.left.isDown || k.a.isDown;
    const kRight = k.right.isDown || k.d.isDown;
    let move = (kRight ? 1 : 0) - (kLeft ? 1 : 0);

    // Teclado: mantener arriba = plantarse y apuntar (vertical o 45 grados)
    const stance = k.up.isDown || k.w.isDown;
    const kAim = stance ? (kLeft && !kRight ? -1 : kRight && !kLeft ? 1 : 0) : 0;

    let fire = !!(p.Space || p.KeyJ || p.Mouse0);
    let jump = !!(p.KeyZ || p.KeyK);
    let dash = !!(p.ShiftLeft || p.ShiftRight || p.KeyL);
    let melee = !!(p.KeyX || p.KeyC);
    let fist = !!p.KeyB;   // punetazo / patada (B del mando; la V ya cambia el tamano de la ventana)
    let confirm = !!(p.Enter || p.NumpadEnter || p.Space || p.Mouse0);
    let back = !!(p.Escape || p.Backspace);
    let pause = !!p.KeyP;
    let touchPause = false;   // pausa pedida desde la pantalla tactil (manda siempre)
    let fullscreen = !!p.KeyF;
    const winSize = (p.KeyV || p.Equal || p.NumpadAdd || p.BracketRight) ? 1 : (p.Minus || p.NumpadSubtract || p.Slash) ? -1 : 0;
    let navUp = !!(p.ArrowUp || p.KeyW);
    let navDown = !!(p.ArrowDown || p.KeyS);
    let navLeft = !!(p.ArrowLeft || p.KeyA);
    let navRight = !!(p.ArrowRight || p.KeyD);

    let aim = null;
    const acc = { fire: 0, jump: 0, dash: 0, melee: 0, fist: 0, back: 0, quit: 0, pause: 0, select: 0, up: 0, down: 0, left: 0, right: 0 };
    let lyAll = 0, lxAll = 0;
    for (const pad of pads) {
      const B = this.bindingFor(pad);
      const lx = this._axis(pad, B.lx);
      const ly = this._axis(pad, B.ly);
      const rx = (pad.axes[B.rx.a] || 0) * (B.rx.s || 1);
      const ry = (pad.axes[B.ry.a] || 0) * (B.ry.s || 1);
      if (lx) move += lx;
      lxAll += lx; lyAll += ly;
      const dl = this._btn(pad, B.left), dr = this._btn(pad, B.right);
      if (dl > 0.5) move -= 1;
      if (dr > 0.5) move += 1;
      // stick derecho: apuntar (solo la mitad superior cuenta)
      if (Math.hypot(rx, ry) > CFG.AIM_STICK && ry < 0.35) aim = { x: rx, y: ry };
      for (const key of Object.keys(acc)) acc[key] = Math.max(acc[key], this._btn(pad, B[key] || (key === 'quit' ? { b: 3 } : key === 'fist' ? { b: 1 } : null)));
    }
    // navegacion de menus con el stick izquierdo
    acc.up = Math.max(acc.up, -lyAll);
    acc.down = Math.max(acc.down, lyAll);
    acc.left = Math.max(acc.left, -lxAll);
    acc.right = Math.max(acc.right, lxAll);

    if (pads.length && (acc.fire || acc.jump || acc.pause || acc.back || acc.dash)) this.wakeAudio();
    const padFire = this._edge(pre + 'fire', acc.fire);
    const padJump = this._edge(pre + 'jump', acc.jump);
    if (padFire) fire = true;
    if (padJump) jump = true;
    if (this._edge(pre + 'dash', acc.dash)) dash = true;
    if (this._edge(pre + 'melee', acc.melee)) melee = true;
    if (this._edge(pre + 'fist', acc.fist)) fist = true;
    if (padFire || padJump) confirm = true;
    const keyBack = back;   // ESC / Retroceso (en partida el boton B del mando no saca al menu)
    if (this._edge(pre + 'back', acc.back)) back = true;
    const quit = this._edge(pre + 'quit', acc.quit);   // Y / triangulo: salir al menu desde la pausa
    if (this._edge(pre + 'pause', acc.pause)) pause = true;
    if (this._edge(pre + 'select', acc.select)) fullscreen = true;
    if (this._edge(pre + 'up', acc.up)) navUp = true;
    if (this._edge(pre + 'down', acc.down)) navDown = true;
    if (this._edge(pre + 'left', acc.left)) navLeft = true;
    if (this._edge(pre + 'right', acc.right)) navRight = true;

    // controles tactiles
    let touchBack = false;
    if (Touch.enabled && useTouch) {
      const t = Touch.take();
      move += Touch.move;
      if (t.fire) fire = true;
      if (t.aim) aim = t.aim;   // gesto de deslizar: dispara en esa direccion
      if (t.jump) jump = true;
      if (t.dash) dash = true;
      if (t.melee) melee = true;
      if (t.fist) fist = true;
      if (t.pause) { pause = true; touchPause = true; }
      if (t.back) { back = true; touchBack = true; }
      if (t.fire || t.jump || t.dash || t.melee) confirm = true;
      if (t.tap) confirm = true;
    }

    return {
      move: Phaser.Math.Clamp(move, -1, 1),
      aim,            // {x, y} del stick derecho o null
      stance,         // teclado: plantado apuntando
      kAim,           // teclado: -1 / 0 / 1
      touchPause,
      fire,           // pulsado en este frame
      jump,
      dash,
      melee,
      fist,
      confirm,
      back,
      backKey: keyBack || touchBack,   // atras sin contar el mando
      quit,
      pause,
      fullscreen,
      winSize,
      navUp, navDown, navLeft, navRight,
    };
  },

  poll() {
    const p = this.pressed;
    this.pressed = {};
    const c = this._build(p, this._pads(), true, true, '');
    this.prev._block = false;
    return c;
  },

  // Varios jugadores en el mismo equipo: un mando por jugador. Si hay tantos mandos como
  // jugadores, el teclado (y el tactil) tambien manejan al P1; si falta uno, el P1 juega con
  // teclado / tactil y los mandos son del P2 en adelante.
  pollPlayers(n) {
    const p = this.pressed;
    this.pressed = {};
    const pads = this._pads();
    const out = [];
    const shift = pads.length >= n ? 0 : 1;
    for (let i = 0; i < n; i++) {
      const pi = i - shift;
      const list = pi >= 0 && pads[pi] ? [pads[pi]] : [];
      out.push(this._build(i === 0 ? p : {}, list, i === 0, i === 0, i ? 'p' + i + ':' : ''));
    }
    this.prev._block = false;
    return out;
  },

  // Estado en bruto de los mandos (para configurar y diagnosticar)
  raw() {
    return this._pads().map((pad) => ({
      pad,
      id: pad.id,
      mapping: pad.mapping,
      buttons: pad.buttons.map((b) => Math.max(b.value || 0, b.pressed ? 1 : 0)),
      axes: Array.from(pad.axes),
    }));
  },
};
