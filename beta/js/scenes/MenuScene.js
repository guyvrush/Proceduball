// Menu principal con opciones seleccionables (la elegida parpadea).
//   EMPEZAR   -> 1 PLAYER · 2 PLAYER (bloqueado) · Volver
//   OPCIONES  -> Pantalla: ventana / completa · Demo boss: on / off ·
//                Configurar mando · Volver
//   SALIR     -> cierra el juego
class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  init(data) {
    let reopen = false;
    try { reopen = sessionStorage.getItem('burbujas.reopenOptions') === '1'; sessionStorage.removeItem('burbujas.reopenOptions'); } catch (e) {}
    this.page = (data && data.options) || reopen ? 'options' : 'main';
    // desde el selector de niveles: se va directo a elegir modo y se empieza en esa fase
    this.testLevel = (data && data.testLevel) || 0;
    if (this.testLevel) this.page = 'players';
    this.reopen = reopen;
    // la escena se reutiliza al volver de una partida: fuera lo que quedase de la vez anterior
    // (objetos ya destruidos, estado de la eleccion de personaje...)
    Object.assign(this, { starting: false, charUI: null, charFaces: null, charCursors: null, badge: null, recordText: null,
      coopOn: false, coopT: 0, cs: null, pending: null, sel: 0, netOpen: false });
    if (Net.role) Net.close(true);        // vuelta al menu: la partida en red se acaba
  }

  create() {
    Controls.attach(this);
    Touch.setMode('menu');
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff' };
    this.font = font;
    const RX = 690;   // columna derecha: logo y opciones

    // en 16:10 la camara se desplaza OY y el fondo se escala para cubrir la franja extra
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    // la ilustracion del menu es de alta resolucion: se suaviza al escalar (no pixel art duro)
    // Fondo por capas, como en la 3DS: cielo, bolas pequenas y medianas, prota, IT (solo en
    // el coop: entra deslizandose por la derecha) y bolas grandes delante. Las bolas flotan.
    const bsc = Math.max((CFG.H + 2 * CFG.OY) / 720, (CFG.W + 2 * CFG.OX) / 1280);
    this.bsc = bsc;
    const lin = (k) => { this.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR); return k; };
    const at = (fx, fy) => [CFG.W / 2 + (fx - 640) * bsc, CFG.H / 2 + (fy - 360) * bsc];
    this.bgLayers = [];
    const put = (k, fx, fy, ox, oy) => {
      const [x, y] = at(fx, fy);
      const im = this.add.image(x, y, lin(k)).setOrigin(ox, oy).setScale(bsc);
      im.baseX = x; im.baseY = y;
      this.bgLayers.push(im);
      return im;
    };
    put('menu_w_sky', 0, 0, 0, 0);
    const ball = (b, i) => { const im = put(b.k, b.x, b.y, 0.5, 0.5); im.fl = { i, amp: (b.d < 0 ? 12 : b.d < 4 ? 9 : 6) * bsc, sp: 0.9 + (i % 4) * 0.17 }; };
    MENU_LAYERS.balls.forEach((b, i) => { if (b.d >= 3) ball(b, i); });
    // el prota del menu se encoge y se recoloca para dejar sitio al logo y a IT; por el camino
    // se funde con el mismo dibujo sin la cuerda del gancho (que cruzaria el logo)
    this.heroLayer = put('menu_w_hero', MENU_LAYERS.hero[0], MENU_LAYERS.hero[1], 0, 0);
    this.heroLayer.fx = MENU_LAYERS.hero;
    this.prota2 = put('menu_w_hero2', MENU_LAYERS.hero2[0], MENU_LAYERS.hero2[1], 0, 0);
    this.prota2.fx = MENU_LAYERS.hero2;
    this.itLayer = put('menu_w_it', MENU_LAYERS.it[0], MENU_LAYERS.it[1], 0, 0);
    MENU_LAYERS.balls.forEach((b, i) => { if (b.d < 0) ball(b, i); });
    // IT empieza fuera de la pantalla por la derecha; coopT lo trae (y lo saca al volver)
    this.itOut = (CFG.W + CFG.OX) - this.itLayer.baseX + 20;
    this.coopT = 0;
    this.RX = RX;
    this.bgCoop = true;
    this.placeCoop();
    this.logoImg = this.add.image(RX, 18, 'logo').setOrigin(0.5, 0);

    // panel semitransparente detras de las opciones para que se lean
    this.panel = this.add.graphics();
    this.panel.fillStyle(0x0a0820, 0.55).fillRoundedRect(RX - 200, 236, 400, 210, 14);
    this.panel.lineStyle(2, 0xffd23f, 0.6).strokeRoundedRect(RX - 200, 236, 400, 210, 14);

    const best = Number(localStorage.getItem('burbujas.record') || 0);
    this.recordText = this.add.text(RX, 252, 'RÉCORD  ' + String(best).padStart(6, '0'), { ...font, fontSize: '16px', color: '#3bceac', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);

    this.itemTexts = [];
    for (let i = 0; i < 7; i++) {
      const t = this.add.text(RX, 300 + i * 40, '', { ...font, fontSize: '28px', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5);
      // en el movil las opciones se tocan directamente
      t.setInteractive().on('pointerdown', (ptr) => {
        if (!ptr.wasTouch || this.starting || i >= this.items().length) return;
        this.sel = i;
        this.refresh();
        this.pick();
      });
      this.itemTexts.push(t);
    }
    // nota pequena bajo una opcion (p. ej. "pulsa un boton en el mando" en 2 JUGADORES)
    this.itemHint = this.add.text(RX, 0, '', { ...font, fontSize: '14px', color: '#c4ccd8', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5);
    this.sel = this.reopen ? 1 : 0;

    this.help = this.add.text(RX, 456, Touch.enabled
      ? 'Toca una opción para elegirla\nJuega con el móvil en horizontal'
      : 'Mover: stick izq. / ← →    Apuntar: stick der. / ↑\n' +
      'Disparar: RT / ESPACIO    Saltar: A / Z\n' +
      'Dash: R1 / SHIFT    Navaja: X    Pausa: Start / P',
      { ...font, fontSize: '13px', color: '#e0e6f0', align: 'center', lineSpacing: 4, stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);
    this.padText = this.add.text(RX, 514, '', { ...font, fontSize: '12px', align: 'center', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);

    // en el movil se aparta de la esquina redondeada / isla de la pantalla
    const ver = this.add.text(CFG.W + CFG.OX - (CFG.TOUCH ? 34 : 8), CFG.H + CFG.OY - (CFG.TOUCH ? 10 : 6), '', { ...font, fontSize: '12px', color: '#c4ccd8', stroke: '#000', strokeThickness: 3 }).setOrigin(1, 1);
    // etiqueta del canal: BETA (naranja) o DEMO (la version oficial, de momento solo el acto 1)
    const tag = CFG.BETA ? 'BETA' : 'DEMO';
    ver.setColor(CFG.BETA ? '#ffb347' : '#7fe0ff');
    // etiqueta como la del arte de Steam, pegada a la esquina del logo
    const lg = this.logoImg;
    const bx = lg.x + lg.displayWidth / 2 - 6, by = lg.y + lg.displayHeight - 6;
    const bt = this.add.text(bx, by, tag, { fontFamily: 'Arial Black, Arial, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#000000' }).setOrigin(1, 1).setDepth(51);
    const bg = this.add.graphics().setDepth(50);
    const pw = bt.width + 22, ph = bt.height + 8;
    bg.fillStyle(CFG.BETA ? 0xff8c1e : 0x3bc8f0, 1).fillRoundedRect(bx - pw + 11, by - ph + 4, pw, ph, 8);
    bg.lineStyle(3, 0x000000, 1).strokeRoundedRect(bx - pw + 11, by - ph + 4, pw, ph, 8);
    this.badge = { bt, bg, bx, by };
    fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((j) => ver.setText(tag + ' v' + j.version)).catch(() => {});

    Music.play(this, 'music_menu');
    // si el navegador aun no deja sonar nada (movil recien abierto), se avisa de que basta con tocar
    this.soundHint = this.add.text(this.RX, 238, CFG.TOUCH ? '🔊 Toca la pantalla para activar el sonido' : '🔊 Haz clic o pulsa una tecla para activar el sonido', { fontFamily: 'Consolas, "Courier New", monospace', fontSize: '14px', color: '#ffd23f', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(30);
    this.soundHint.setVisible(this.sound.locked);
    this.sound.once('unlocked', () => this.soundHint && this.soundHint.active && this.soundHint.setVisible(false));
    this.starting = false;

    this.scale.on('enterfullscreen', () => this.refresh());
    this.scale.on('leavefullscreen', () => this.refresh());
    this.refresh();
  }

  // Aceptar la opcion seleccionada
  pick() {
    const startsGame = (this.page === 'char' && this.sel < Object.keys(CFG.CHARS).length);
    if (!startsGame) Sfx.play(this, 'sfx_accept');
    this.activate(0);
  }

  // EMPEZAR siempre arranca en la 1-1 (en la beta, el selector de niveles lleva a cualquier fase)
  startAt() { return this.testLevel || 1; }

  isFull() {
    return this.scale.isFullscreen || (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2);
  }

  items() {
    if (this.page === 'main') {
      if (Touch.enabled) return this.optIds().length > 1 ? ['EMPEZAR', 'OPCIONES'] : ['EMPEZAR'];
      return ['EMPEZAR', 'OPCIONES', 'SALIR'];
    }
    if (this.page === 'players') return ['SINGLE PLAYER', 'COOP', 'VOLVER'];
    if (this.page === 'mate') return ['1 JUGADOR + CPU', '2 JUGADORES', 'INALÁMBRICO', 'VOLVER'];
    if (this.page === 'sound') return ['MÚSICA: ' + Volume.music + '%', 'EFECTOS: ' + Volume.sfx + '%', 'VOLVER'];
    if (this.page === 'char') return [];
    if (this.page === 'char_old') return [...Object.values(CFG.CHARS).map((c) => (this.pending && this.pending.players.length > 1 ? 'P1: ' : '') + c.name), 'VOLVER'];
    const label = {
      0: () => 'PANTALLA: ' + (this.isFull() ? 'COMPLETA' : 'VENTANA'),
      1: () => 'FORMATO: ' + { auto: 'AUTO', '16:9': '16:9', '16:10': '16:10 (DECK)' }[CFG.ASPECT],
      2: () => 'SELECTOR DE NIVELES',
      3: () => 'CONFIGURAR MANDO',
      4: () => 'VOLVER',
      7: () => 'SONIDO',
    };
    return this.optIds().map((id) => label[id]());
  }

  // Opciones visibles: 0 pantalla, 1 formato, 7 sonido, 2 selector de niveles (solo beta),
  // 3 mando, 4 volver. En el movil no hay pantalla, formato ni mando.
  optIds() {
    const ids = Touch.enabled ? [7, 2, 4] : [0, 1, 7, 2, 3, 4];
    return CFG.BETA ? ids : ids.filter((id) => id !== 2);
  }

  refresh() {
    const list = this.items();
    this.sel = Phaser.Math.Clamp(this.sel, 0, list.length - 1);
    this.itemTexts.forEach((t, i) => {
      const locked = false;
      t.setText(list[i] ? (i === this.sel ? '▶ ' + list[i] + ' ◀' : list[i]) : '');
      t.setColor(locked ? '#7a7f8c' : i === this.sel ? '#ffd23f' : '#ffffff');
      t.setFontSize(this.page === 'main' ? 28 : this.page === 'options' && list.length > 5 ? 19 : 22);
      t.setY(this.page === 'options' ? (list.length > 5 ? 283 + i * 24 : 296 + i * 34) : this.page === 'mate' ? 290 + i * 40 : 300 + i * 40);
    });
    const hint = this.page === 'mate';
    this.itemHint.setText(hint ? (Touch.enabled ? 'con 2 mandos conectados' : 'pulsa un botón en el mando') : '').setY(290 + 40 + 21);
    if (this.charUI) this.charUI.setVisible(this.page === 'char');
    if (this.recordText) this.recordText.setVisible(this.page !== 'char');
  }

  go(page) {
    // coop inalambrico: el invitado deja de ver el menu del anfitrion al salir del selector
    if (this.page === 'char' && page !== 'char' && Mirror.scene === this) Mirror.stop(true);
    this.page = page;
    this.sel = 0;
    if (page === 'char') this.charStart();
    this.refresh();
    const coop = this.bgCoop && (page === 'mate' || (page === 'char' && this.pending && this.pending.players.length > 1));
    if (coop !== this.coopOn) {
      this.coopOn = coop;
      this.tweens.killTweensOf(this);
      this.tweens.add({ targets: this, coopT: coop ? 1 : 0, duration: 650, ease: 'Cubic.easeInOut', onUpdate: () => this.placeCoop() });
    }
  }

  // ------------------------------------------------------------------------------------------
  // Eleccion de personaje con las caras del marcador, una al lado de la otra. Cada jugador
  // humano mueve su indicador (J1 rojo, J2 turquesa) con su mando y acepta: esa cara queda
  // para el y el otro ya no puede cogerla; con B (Xbox) / A (Switch) la suelta. En single
  // player IT es un desbloqueable: en blanco y negro con un candado.
  // ------------------------------------------------------------------------------------------
  charStart() {
    if (Net.role === 'host' && !(this.pending && this.pending.players.some((p) => p.type === 'remote'))) Net.close(true);
    const ids = Object.keys(CFG.CHARS);
    // los que eligen: personas en este dispositivo y el invitado inalambrico (la CPU se lleva el libre)
    const humans = this.pending.players.filter((p) => p.type === 'human' || p.type === 'remote').length;
    this.cs = { ids, humans, sel: [0, Math.min(1, ids.length - 1)], lock: [null, null], single: this.pending.players.length === 1 };
    // el invitado ve este selector en su pantalla y mueve su cursor (J2)
    if (Net.role === 'host' && this.pending.players.some((p) => p.type === 'remote')) {
      Net.take(); Net.taps = [];
      Mirror.start(this);
    }
    // lo que se este pulsando al entrar (el boton con el que se eligio 2 JUGADORES) no cuenta
    // como aceptar: si no, el mando que lo pulso dejaba elegido su personaje nada mas entrar
    if (humans > 1) Controls.pollPlayers(humans); else Controls.poll();
    if (!this.charUI) this.makeCharUI();
    this.charUI.setVisible(true);
    this.charTitle.setText('ELIGE PERSONAJE');
  }

  faceKey(id) { return id === 'hero' ? 'face' : id + '_face'; }
  // por ahora IT se desbloquea mas adelante (en el selector de niveles, para probar, todo libre)
  charLocked(id) { return this.cs.single && id !== 'hero' && !this.testLevel; }

  makeCharUI() {
    const font = { fontFamily: 'Consolas, "Courier New", monospace', fontStyle: 'bold', stroke: '#000', strokeThickness: 5 };
    const ids = Object.keys(CFG.CHARS);
    // version en gris de cada cara, para los personajes bloqueados
    for (const id of ids) {
      const k = this.faceKey(id), gk = k + '_gray';
      if (this.textures.exists(gk) || !this.textures.exists(k)) continue;
      const src = this.textures.get(k).getSourceImage();
      const ct = this.textures.createCanvas(gk, src.width, src.height);
      const ctx = ct.getContext();
      ctx.drawImage(src, 0, 0);
      const d = ctx.getImageData(0, 0, src.width, src.height);
      for (let i = 0; i < d.data.length; i += 4) {
        const v = 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2];
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v * 0.8;
      }
      ctx.putImageData(d, 0, 0);
      ct.refresh();
    }
    const ui = this.add.container(0, 0).setDepth(20);
    this.charTitle = this.add.text(this.RX, 262, '', { ...font, fontSize: '18px', color: '#ffffff', strokeThickness: 4 }).setOrigin(0.5);
    ui.add(this.charTitle);
    this.charFrames = this.add.graphics();
    ui.add(this.charFrames);
    this.charFaces = ids.map((id, i) => {
      const x = this.RX + (i - (ids.length - 1) / 2) * 140;
      const img = this.add.image(x, 334, this.faceKey(id)).setOrigin(0.5);
      img.setScale(84 / img.height);
      const name = this.add.text(x, 384, CFG.CHARS[id].name, { ...font, fontSize: '16px', color: '#ffffff', strokeThickness: 4 }).setOrigin(0.5);
      // candado de desbloqueable
      const lock = this.add.graphics();
      lock.fillStyle(0x1b1b22, 1).fillRoundedRect(x - 15, 332, 30, 24, 4);
      lock.fillStyle(0xffd23f, 1).fillRoundedRect(x - 12, 335, 24, 18, 3);
      lock.lineStyle(5, 0x1b1b22, 1).beginPath().arc(x, 332, 10, Math.PI, 0).strokePath();
      lock.lineStyle(3, 0xffd23f, 1).beginPath().arc(x, 332, 10, Math.PI, 0).strokePath();
      lock.fillStyle(0x1b1b22, 1).fillRect(x - 2, 340, 4, 8);
      img.setInteractive().on('pointerdown', () => { if (this.page === 'char' && Touch.enabled) { this.cs.sel[0] = i; this.charAccept(0); } });
      ui.add([img, name, lock]);
      return { id, x, img, name, lock };
    });
    // indicadores J1 / J2: flecha que apunta a la cara y etiqueta debajo
    this.charCursors = [['J1', '#ff4040'], ['J2', '#3bd6c6']].map(([t, col]) => {
      const arrow = this.add.text(0, 0, '▲', { ...font, fontSize: '20px', color: col, strokeThickness: 4 }).setOrigin(0.5);
      const label = this.add.text(0, 0, t, { ...font, fontSize: '17px', color: col, strokeThickness: 4 }).setOrigin(0.5);
      ui.add([arrow, label]);
      return { arrow, label, col: Phaser.Display.Color.HexStringToColor(col).color };
    });
    // VOLVER (tocable y con el raton; con mando, B)
    this.charBackBtn = this.add.text(this.RX + 150, 428, 'VOLVER', { ...font, fontSize: '15px', color: '#ffffff', strokeThickness: 4 }).setOrigin(0.5);
    this.charBackBtn.setInteractive().on('pointerdown', () => { if (this.page === 'char' && !this.starting) { this.go(this.charBack || 'players'); Sfx.play(this, 'sfx_move'); } });
    ui.add(this.charBackBtn);
    this.charUI = ui;
  }

  charAccept(k) {
    const cs = this.cs, id = cs.ids[cs.sel[k]];
    if (this.charLocked(id)) { Sfx.play(this, 'sfx_move'); Toast.show(CFG.CHARS[id].name + ': bloqueado', 1500); return; }
    if (cs.lock.some((l, j) => j !== k && l === cs.sel[k])) { Sfx.play(this, 'sfx_move'); return; }   // ya es del otro
    cs.lock[k] = cs.sel[k];
    Sfx.play(this, 'sfx_accept');
    if (cs.lock.slice(0, cs.humans).every((l) => l !== null)) {
      // todos listos: los humanos llevan lo que han elegido y la CPU el personaje libre
      const taken = cs.lock.slice(0, cs.humans);
      let h = 0;
      this.pending.players.forEach((pl) => {
        if (pl.type === 'human' || pl.type === 'remote') pl.char = cs.ids[taken[h++]];
        else pl.char = cs.ids.find((x, j) => !taken.includes(j)) || cs.ids[0];
      });
      this.startGame(this.pending);
    }
  }

  charUpdate(time) {
    const cs = this.cs, n = cs.ids.length;
    const remote = this.pending.players.findIndex((p) => p.type === 'remote');
    const local = cs.humans - (remote >= 0 ? 1 : 0);
    const lc = local > 1 ? Controls.pollPlayers(local) : [Controls.poll()];
    const ctl = [];
    for (let k = 0, j = 0; k < cs.humans; k++) ctl.push(k === remote ? Net.take() : lc[j++] || {});
    // toques del invitado en su pantalla: una cara la elige; VOLVER deshace su eleccion
    if (remote >= 0) {
      for (const t of Net.taps || []) {
        const fi = this.charFaces.findIndex((f) => Math.abs(t.x - f.x) < 56 && t.y > 284 && t.y < 398);
        if (fi >= 0 && cs.lock[remote] === null) { cs.sel[remote] = fi; this.charAccept(remote); }
        else if (Math.abs(t.x - (this.RX + 150)) < 50 && Math.abs(t.y - 428) < 18 && cs.lock[remote] !== null) { cs.lock[remote] = null; Sfx.play(this, 'sfx_move'); }
        if (this.starting) break;
      }
      Net.taps = [];
      if (this.starting) return;
    }
    for (let k = 0; k < cs.humans; k++) {
      const c = ctl[k];
      if (cs.lock[k] === null) {
        if (c.navLeft || c.navRight) { const to = Phaser.Math.Clamp(cs.sel[k] + (c.navLeft ? -1 : 1), 0, n - 1);   // con tope, sin dar la vuelta
          if (to !== cs.sel[k]) { cs.sel[k] = to; Sfx.play(this, 'sfx_move', 0.7); } }
        if (c.confirm) this.charAccept(k);
        else if (c.back && k === 0) { this.go(this.charBack || 'players'); Sfx.play(this, 'sfx_move'); return; }
      } else if (c.back) { cs.lock[k] = null; Sfx.play(this, 'sfx_move'); }
      if (this.starting) break;
    }
    // dibujo: caras (gris + candado si esta bloqueada), marco del color de quien la tiene,
    // y los indicadores flotando
    const g = this.charFrames.clear();
    this.charFaces.forEach((f, i) => {
      const locked = this.charLocked(f.id);
      f.img.setTexture(locked ? this.faceKey(f.id) + '_gray' : this.faceKey(f.id));
      f.img.setScale(84 / f.img.height);
      f.lock.setVisible(locked);
      f.name.setColor(locked ? '#8a8f9c' : '#ffffff');
    });
    // recuadro de cada jugador siempre visible alrededor de la cara en la que esta (mas grueso
    // si ya la ha elegido); si los dos estan en la misma, el del J2 va desplazado para verse ambos
    for (let k = 0; k < cs.humans; k++) {
      const f = this.charFaces[cs.sel[k]];
      const off = k === 1 && cs.sel[0] === cs.sel[1] ? 6 : 0;
      g.lineStyle(cs.lock[k] !== null ? 6 : 3, this.charCursors[k].col, 1).strokeRoundedRect(f.x - 52 + off, 288 + off, 104, 106, 10);
    }
    const bob = Math.sin(time / 180) * 4;
    this.charCursors.forEach((cur, k) => {
      const on = k < cs.humans;
      cur.arrow.setVisible(on); cur.label.setVisible(on);
      if (!on) return;
      const both = cs.humans > 1 && cs.sel[0] === cs.sel[1];
      const x = this.charFaces[cs.sel[k]].x + (both ? (k ? 22 : -22) : 0);
      const locked = cs.lock[k] !== null;
      cur.arrow.setPosition(x, 406 + (locked ? 0 : bob));
      cur.label.setPosition(x, 426).setText(locked ? (k ? 'J2 ✓' : 'J1 ✓') : (k ? 'J2' : 'J1'));
    });
  }

  // t = 0: menu normal; t = 1: fondo coop y la columna de opciones en el centro. La camara se
  // desplaza para centrar las opciones y los fondos se recolocan para deslizarse a la vez.
  placeCoop() {
    const t = this.coopT, shift = (this.RX - CFG.W / 2) * t;
    this.cameras.main.setScroll(-CFG.OX + shift, -CFG.OY);
    // el fondo se queda quieto en pantalla (compensa el desplazamiento de la camara)
    this.bgShift = shift;
    for (const im of this.bgLayers) im.x = im.baseX + shift;
    const Mi = MENU_LAYERS.morph;
    this.itLayer.setScale(this.bsc * (Mi.its || 1));
    this.itLayer.x = this.itLayer.baseX + shift + this.itOut * (1 - t) + (Mi.itx || 0) * this.bsc;
    this.itLayer.y = this.itLayer.baseY + (Mi.ity || 0) * this.bsc;
    // A(t): p -> st * p + Tt, de la pose del menu (t = 0) a la del coop (t = 1)
    const M = MENU_LAYERS.morph, st = 1 + (M.s - 1) * t, tx = M.tx * t, ty = M.ty * t, bs = this.bsc;
    const place = (im, fx, fy, sc) => {
      im.setScale(bs * sc);
      im.setPosition(CFG.W / 2 + (fx - 640) * bs + shift, CFG.H / 2 + (fy - 360) * bs);
    };
    const h = this.heroLayer.fx;
    place(this.heroLayer, st * h[0] + tx, st * h[1] + ty, st);
    const p2 = this.prota2.fx;
    place(this.prota2, st * p2[0] + tx, st * p2[1] + ty, st);
    const fade = Phaser.Math.Clamp((t - 0.25) / 0.5, 0, 1);
    // el prota sin cuerda va siempre opaco por encima: solo se desvanece la cuerda del de
    // debajo (fundir los dos a la vez dejaba ver el fondo a traves del cuerpo a mitad)
    this.heroLayer.setAlpha(1 - fade);
    this.prota2.setAlpha(1);
    // en el coop el logo (con su etiqueta) mas pequeno y algo mas abajo, para que el gancho
    // no pise la pistola del prota
    if (!this.badge) return;
    const sc = 1 - 0.32 * t, dy = 68 * t, px = this.logoImg.x, py = 18;
    this.logoImg.setScale(sc).setY(py + dy);
    const b = this.badge;
    b.bt.setScale(sc).setPosition(px + (b.bx - px) * sc, py + (b.by - py) * sc + dy);
    b.bg.setScale(sc).setPosition(px * (1 - sc), py * (1 - sc) + dy);
  }

  activate(dir) {
    if (this.page === 'main') {
      if (dir) return;
      if (this.sel === 0) this.go('players');
      else if (this.sel === 1) this.go('options');
      else this.quit();
      return;
    }
    if (this.page === 'players') {
      if (dir) return;
      if (this.sel === 0) {
        // se elige personaje antes de empezar
        this.pending = { level: this.startAt(), players: [{ type: 'human' }] }; this.charBack = 'players'; this.go('char');
      }
      else if (this.sel === 1) this.go('mate');
      else if (this.testLevel) this.scene.start('LevelSelect');
      else this.go('main');
      return;
    }
    if (this.page === 'mate') {
      if (dir) return;
      // con la CPU se puede jugar en tactil; dos personas en el movil, cada una con su mando
      const need = this.sel === 1 ? (Touch.enabled ? 2 : 1) : 0;
      if (this.sel < 2 && Controls._pads().length < need) {
        Toast.show(Touch.enabled ? 'En el móvil el coop se juega con mando: conecta ' + (need > 1 ? '2 mandos' : 'un mando') + ' y pulsa un botón' : 'Conecta un mando y pulsa un botón para el P2', 2600);
        return;
      }
      if (this.sel < 2) {
        this.pending = { level: this.startAt(), mode: 'coop', players: [{ type: 'human' }, { type: this.sel === 0 ? 'cpu' : 'human' }] };
        this.charBack = 'mate'; this.go('char');
      } else if (this.sel === 2) this.openNet();
      else this.go('players');
      return;
    }
    if (this.page === 'sound') {
      if (this.sel < 2) { Volume.step(this.sel === 0 ? 'music' : 'sfx', dir); if (!dir) Sfx.play(this, 'sfx_move', 0.9); this.refresh(); }
      else if (!dir) { this.go('options'); this.sel = this.optIds().indexOf(7); this.refresh(); }
      return;
    }
    if (this.page === 'char') {
      if (dir) return;
      const ids = Object.keys(CFG.CHARS);
      if (this.sel < ids.length) {
        // el P1 elige; los demas llevan el otro personaje (o el mismo con otro color si no hay mas)
        const mine = ids[this.sel], rest = ids.filter((k) => k !== mine);
        this.pending.players.forEach((pl, i) => { pl.char = i === 0 ? mine : (rest[(i - 1) % rest.length] || mine); });
        this.startGame(this.pending);
      } else this.go(this.charBack || 'players');
      return;
    }
    // opciones (en el movil la lista es mas corta: se traduce a la posicion de la lista completa)
    const opt = this.optIds()[this.sel];
    if (opt === 0) {
      if (!this.scale.isFullscreen) this.scale.once('fullscreenfailed', () => Toast.show('Pulsa F (o F11) para cambiar la pantalla', 2500));
      this.scale.toggleFullscreen();
      setTimeout(() => this.refresh(), 300);
    } else if (opt === 1) {
      // formato de pantalla: el tamano del juego se fija al arrancar, asi que se recarga
      const opts = ['auto', '16:9', '16:10'];
      const next = opts[(opts.indexOf(CFG.ASPECT) + (dir || 1) + opts.length) % opts.length];
      try { localStorage.setItem('burbujas.aspect', next); sessionStorage.setItem('burbujas.reopenOptions', '1'); } catch (e) {}
      CFG.ASPECT = next;
      this.refresh();
      this.starting = true;
      this.cameras.main.fadeOut(250);
      this.time.delayedCall(300, () => location.reload());
      return;
    } else if (opt === 7) {
      if (!dir) { this.go('sound'); this.optBack = this.sel; }
      return;
    } else if (opt === 2) {
      if (!dir) this.scene.start('LevelSelect');
      return;
    } else if (opt === 3) {
      if (!dir) this.scene.start('PadSetup');
      return;
    } else if (!dir) {
      this.go('main');
      return;
    }
    this.refresh();
  }

  // Coop inalambrico: el anfitrion sigue a elegir personaje (el invitado se lleva el otro);
  // el invitado pasa a ver la partida del anfitrion
  openNet() {
    this.netOpen = true;
    NetUI.open(this, (role) => {
      this.netOpen = false;
      if (role === 'host') {
        Net.onLost = () => Toast.show('Se ha desconectado ' + (Net.remoteName || 'el invitado'), 2500);
        this.pending = { level: this.startAt(), mode: 'coop', players: [{ type: 'human' }, { type: 'remote' }] };
        this.charBack = 'mate'; this.go('char');
      } else if (role === 'guest') {
        Net.onLost = () => { const g = window.game; Toast.show('Partida terminada', 2500); g.scene.getScenes(true).forEach((s) => s.scene.start('Menu')); };
        this.scene.start('NetGuest');
      }
    });
  }

  // jingle de arcade, destello y a jugar
  startGame(data) {
    this.starting = true;
    Music.stop();
    Sfx.play(this, 'sfx_start');
    this.cameras.main.flash(300, 255, 230, 120);
    this.time.delayedCall(750, () => this.scene.start('Game', data));
  }

  quit() {
    Toast.show('Cerrando...', 1500);
    window.close();
    // si el navegador no deja cerrar (pestana normal), se avisa
    setTimeout(() => Toast.show('Cierra la ventana para salir (Alt+F4)', 3000), 400);
  }

  update(time) {
    // bolas del fondo flotando suavemente, cada una a su ritmo
    if (this.bgLayers) {
      const t = time / 1000;
      for (const im of this.bgLayers) {
        if (!im.fl) continue;
        const f = im.fl;
        im.x = im.baseX + this.bgShift + Math.sin(t * f.sp * 0.7 + f.i * 1.7) * f.amp * 0.5;
        im.y = im.baseY + Math.sin(t * f.sp + f.i * 2.3) * f.amp;
      }
    }
    if (this.netOpen) return;
    if (this.page === 'char' && !this.starting) { this.charUpdate(time); return; }
    const c = Controls.poll();
    WindowSize.handle(this, c);

    const n = this.items().length;
    if (this.starting) { this.itemTexts.forEach((t, i) => t.setAlpha(i === this.sel ? (Math.floor(time / 80) % 2 ? 1 : 0.2) : 1)); return; }
    if (c.navUp) { this.sel = (this.sel - 1 + n) % n; this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
    if (c.navDown) { this.sel = (this.sel + 1) % n; this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
    if ((c.navLeft || c.navRight) && ((this.page === 'options' && [0, 1].includes(this.optIds()[this.sel])) || (this.page === 'sound' && this.sel < 2))) { this.activate(c.navLeft ? -1 : 1); Sfx.play(this, 'sfx_move', 0.7); }
    if (c.confirm) this.pick();
    if (c.back && this.page === 'players' && this.testLevel) { this.scene.start('LevelSelect'); return; }
    if (c.back && this.page !== 'main') { this.go({ mate: 'players', char: this.charBack || 'players', sound: 'options' }[this.page] || 'main'); Sfx.play(this, 'sfx_move'); }

    // la opcion elegida parpadea
    const on = Math.floor(time / 260) % 2 === 0;
    this.itemTexts.forEach((t, i) => t.setAlpha(i === this.sel ? (on ? 1 : 0.35) : 1));

    const pad = Controls.raw()[0];
    if (pad) {
      const std = pad.mapping === 'standard' || Controls.isCustom(pad.pad);
      this.padText.setText('Mando: ' + Controls.padName() + (std ? '' : '\nNo reconocido del todo: OPCIONES > CONFIGURAR MANDO'));
      this.padText.setColor(std ? '#3bceac' : '#ffb347');
    } else {
      this.padText.setText(Touch.enabled ? '' : 'Mando: pulsa un botón para que se detecte');
      this.padText.setColor('#c4ccd8');
    }
  }
}
