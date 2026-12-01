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
    this.reopen = reopen;
  }

  create() {
    Controls.attach(this);
    Touch.setMode('menu');
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff' };
    this.font = font;
    const RX = 690;   // columna derecha: logo y opciones

    // en 16:10 la camara se desplaza OY y el fondo se escala para cubrir la franja extra
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    this.add.image(CFG.W / 2, CFG.H / 2, 'menu_bg').setScale(Math.max(2, (CFG.H + 2 * CFG.OY) / 270, (CFG.W + 2 * CFG.OX) / 480));
    this.add.image(RX, 18, 'logo').setOrigin(0.5, 0);

    // panel semitransparente detras de las opciones para que se lean
    this.panel = this.add.graphics();
    this.panel.fillStyle(0x0a0820, 0.55).fillRoundedRect(RX - 200, 236, 400, 210, 14);
    this.panel.lineStyle(2, 0xffd23f, 0.6).strokeRoundedRect(RX - 200, 236, 400, 210, 14);

    const best = Number(localStorage.getItem('burbujas.record') || 0);
    this.add.text(RX, 252, 'RÉCORD  ' + String(best).padStart(6, '0'), { ...font, fontSize: '16px', color: '#3bceac', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);

    this.itemTexts = [];
    for (let i = 0; i < 5; i++) {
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
    this.sel = this.reopen ? 1 : 0;

    this.help = this.add.text(RX, 456, Touch.enabled
      ? 'Toca una opción para elegirla\nJuega con el móvil en horizontal'
      : 'Mover: stick izq. / ← →    Apuntar: stick der. / ↑\n' +
      'Disparar: RT / ESPACIO    Saltar: A / Z\n' +
      'Dash: R1 / SHIFT    Navaja: X    Pausa: Start / P',
      { ...font, fontSize: '13px', color: '#e0e6f0', align: 'center', lineSpacing: 4, stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);
    this.padText = this.add.text(RX, 514, '', { ...font, fontSize: '12px', align: 'center', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 0);

    const ver = this.add.text(CFG.W + CFG.OX - 8, CFG.H + CFG.OY - 6, '', { ...font, fontSize: '12px', color: '#c4ccd8', stroke: '#000', strokeThickness: 3 }).setOrigin(1, 1);
    if (CFG.BETA) {
      ver.setColor('#ffb347');
      this.add.text(-CFG.OX + 14, -CFG.OY + 10, 'BETA', { ...font, fontSize: '22px', color: '#1a1a1a', backgroundColor: '#ff8c1e', padding: { x: 8, y: 3 } }).setDepth(50);
    }
    fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((j) => ver.setText((CFG.BETA ? 'BETA ' : '') + 'v' + j.version)).catch(() => {});

    Music.play(this, 'music_menu');
    this.starting = false;

    this.scale.on('enterfullscreen', () => this.refresh());
    this.scale.on('leavefullscreen', () => this.refresh());
    this.refresh();
  }

  // Aceptar la opcion seleccionada
  pick() {
    const startsGame = this.page === 'players' && this.sel === 0;
    if (!startsGame) Sfx.play(this, 'sfx_accept');
    this.activate(0);
  }

  // Nivel en el que empieza la partida (opcion EMPEZAR EN): 1-1, boss del acto 1 o 2-1
  startAt() {
    if (!CFG.BETA) return 1;   // la version oficial se juega fase a fase desde el principio
    let v = Number(localStorage.getItem('burbujas.startAt'));
    if (!v && localStorage.getItem('burbujas.demoBoss') === '1') v = CFG.BOSS_EVERY;
    return [1, CFG.BOSS_EVERY, CFG.BOSS_EVERY + 1, CFG.BOSS_EVERY * 2, CFG.BOSS_EVERY * 2 + 1].includes(v) ? v : 1;
  }

  isFull() {
    return this.scale.isFullscreen || (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2);
  }

  items() {
    if (this.page === 'main') {
      if (Touch.enabled) return this.optIds().length > 1 ? ['EMPEZAR', 'OPCIONES'] : ['EMPEZAR'];
      return ['EMPEZAR', 'OPCIONES', 'SALIR'];
    }
    if (this.page === 'players') return ['1 PLAYER', '2 PLAYER (BLOQUEADO)', 'VOLVER'];
    const label = {
      0: () => 'PANTALLA: ' + (this.isFull() ? 'COMPLETA' : 'VENTANA'),
      1: () => 'FORMATO: ' + { auto: 'AUTO', '16:9': '16:9', '16:10': '16:10 (DECK)' }[CFG.ASPECT],
      2: () => 'EMPEZAR EN: ' + (isBossLevel(this.startAt()) ? 'BOSS ' + actOf(this.startAt()) : actName(this.startAt())),
      3: () => 'CONFIGURAR MANDO',
      4: () => 'VOLVER',
    };
    return this.optIds().map((id) => label[id]());
  }

  // Opciones visibles: 0 pantalla, 1 formato, 2 empezar en (solo beta), 3 mando, 4 volver.
  // En el movil solo tiene sentido elegir la fase de inicio.
  optIds() {
    const ids = Touch.enabled ? [2, 4] : [0, 1, 2, 3, 4];
    return CFG.BETA ? ids : ids.filter((id) => id !== 2);
  }

  refresh() {
    const list = this.items();
    this.sel = Phaser.Math.Clamp(this.sel, 0, list.length - 1);
    this.itemTexts.forEach((t, i) => {
      const locked = this.page === 'players' && i === 1;
      t.setText(list[i] ? (i === this.sel ? '▶ ' + list[i] + ' ◀' : list[i]) : '');
      t.setColor(locked ? '#7a7f8c' : i === this.sel ? '#ffd23f' : '#ffffff');
      t.setFontSize(this.page === 'main' ? 28 : 22);
      t.setY(this.page === 'options' ? 296 + i * 34 : 300 + i * 40);
    });
  }

  go(page) {
    this.page = page;
    this.sel = 0;
    this.refresh();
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
        // jingle de arcade, destello y a jugar
        this.starting = true;
        Music.stop();
        Sfx.play(this, 'sfx_start');
        this.cameras.main.flash(300, 255, 230, 120);
        this.time.delayedCall(750, () => this.scene.start('Game', { level: this.startAt() }));
      }
      else if (this.sel === 1) Toast.show('2 PLAYER: próximamente', 1800);
      else this.go('main');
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
    } else if (opt === 2) {
      const opts = [1, CFG.BOSS_EVERY, CFG.BOSS_EVERY + 1, CFG.BOSS_EVERY * 2, CFG.BOSS_EVERY * 2 + 1];
      const i = opts.indexOf(this.startAt());
      localStorage.setItem('burbujas.startAt', String(opts[(i + (dir || 1) + opts.length) % opts.length]));
    } else if (opt === 3) {
      if (!dir) this.scene.start('PadSetup');
      return;
    } else if (!dir) {
      this.go('main');
      return;
    }
    this.refresh();
  }

  quit() {
    Toast.show('Cerrando...', 1500);
    window.close();
    // si el navegador no deja cerrar (pestana normal), se avisa
    setTimeout(() => Toast.show('Cierra la ventana para salir (Alt+F4)', 3000), 400);
  }

  update(time) {
    const c = Controls.poll();
    WindowSize.handle(this, c);

    const n = this.items().length;
    if (this.starting) { this.itemTexts.forEach((t, i) => t.setAlpha(i === this.sel ? (Math.floor(time / 80) % 2 ? 1 : 0.2) : 1)); return; }
    if (c.navUp) { this.sel = (this.sel - 1 + n) % n; this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
    if (c.navDown) { this.sel = (this.sel + 1) % n; this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
    if (this.page === 'options' && (c.navLeft || c.navRight) && this.sel < 3) { this.activate(c.navLeft ? -1 : 1); Sfx.play(this, 'sfx_move', 0.7); }
    if (c.confirm) this.pick();
    if (c.back && this.page !== 'main') { this.go('main'); Sfx.play(this, 'sfx_move'); }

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
