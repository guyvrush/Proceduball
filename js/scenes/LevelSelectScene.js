// Selector de niveles (solo beta), igual que en la 3DS: de fondo, el escenario del acto
// elegido a pantalla completa, que se desliza en horizontal al cambiar de acto; en las fases
// de jefe, su cara en el centro. Arriba, una franja fina con el nombre de la fase; abajo, una
// columna de fases por acto (1-1, 1-2, JEFE).
class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelect');
  }

  create() {
    Controls.attach(this);
    Touch.setMode('menu');
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff', stroke: '#000', strokeThickness: 5 };
    this.acts = Math.min(CFG.ACTS.length, CFG.DEMO_LAST_ACT || CFG.ACTS.length);
    this.stages = CFG.BOSS_EVERY;
    this.FACES = ['boss0', 'boss2_j0', 'boss3_a0'];
    this.NAMES = [CFG.BOSS.NAME, CFG.BOSS2.NAME, CFG.BOSS3.NAME];

    // escenarios de cada acto, uno al lado del otro (se desliza el contenedor)
    const fullW = CFG.W + 2 * CFG.OX, fullH = CFG.H + 2 * CFG.OY;
    // cada escenario cubre la pantalla entera; si para cubrir el alto sale mas ancho que la
    // pantalla (formato con franjas arriba y abajo), la separacion entre escenarios usa ese
    // ancho para que el siguiente no asome por el borde
    const imgs = [];
    let maxW = fullW;
    for (let a = 0; a < this.acts; a++) {
      const key = CFG.ACTS[a].bg;
      if (!this.textures.exists(key)) { imgs.push(null); continue; }
      const src = this.textures.get(key).getSourceImage();
      const k = Math.max(fullW / src.width, fullH / src.height);
      imgs.push({ key, k });
      maxW = Math.max(maxW, src.width * k);
    }
    this.slideW = Math.ceil(maxW) + 20;
    this.slides = this.add.container(0, 0);
    imgs.forEach((im, a) => {
      if (im) this.slides.add(this.add.image(CFG.W / 2 + a * this.slideW, CFG.H / 2, im.key).setScale(im.k));
    });
    // cara del jefe
    this.face = this.add.image(CFG.W / 2, 190, this.FACES[0]).setVisible(false);

    // franja de arriba con el titulo
    this.add.rectangle(CFG.W / 2, -CFG.OY, fullW, 46 + CFG.OY, 0x0a0820, 0.7).setOrigin(0.5, 0);
    this.title = this.add.text(CFG.W / 2, 23, '', { ...font, fontSize: '26px', fontStyle: 'bold' }).setOrigin(0.5);

    // columnas de fases
    const colW = 170, gap = 34, x0 = CFG.W / 2 - (this.acts * colW + (this.acts - 1) * gap) / 2;
    this.cells = [];
    this.heads = [];
    for (let a = 0; a < this.acts; a++) {
      const x = x0 + a * (colW + gap);
      const head = this.add.text(x + colW / 2, 318, 'ACTO ' + (a + 1), { ...font, fontSize: '20px', fontStyle: 'bold' }).setOrigin(0.5);
      this.heads.push(head);
      const row = [];
      for (let st = 0; st < this.stages; st++) {
        const boss = st === this.stages - 1;
        const by = 340 + st * 56, bw = colW, bh = 46;
        const box = this.add.graphics();
        const t = this.add.text(x + bw / 2, by + bh / 2, boss ? 'JEFE' : (a + 1) + '-' + (st + 1), { ...font, fontSize: '24px', fontStyle: 'bold' }).setOrigin(0.5);
        const zone = this.add.zone(x, by, bw, bh).setOrigin(0).setInteractive();
        zone.on('pointerup', () => {
          if (this.starting) return;
          if (this.selA === a && this.selS === st) { this.go(); return; }
          this.selA = a; this.selS = st; this.refresh(); Sfx.play(this, 'sfx_move', 0.7);
        });
        row.push({ box, t, x, by, bw, bh, boss });
      }
      this.cells.push(row);
    }
    this.add.text(CFG.W / 2, 520, Touch.enabled ? 'Toca una fase para elegirla y otra vez para jugar' : 'A / ESPACIO: jugar    B / ESC: volver',
      { ...font, fontSize: '15px', color: '#e0e6f0', strokeThickness: 4 }).setOrigin(0.5);
    if (Touch.enabled) {
      const back = this.add.text(CFG.W - 16, 23, '✕', { ...font, fontSize: '26px' }).setOrigin(1, 0.5).setInteractive();
      back.on('pointerup', () => this.leave());
    }

    let last = Number(localStorage.getItem('burbujas.lastPicked')) || 1;
    if (last > this.acts * this.stages) last = 1;
    this.selA = actOf(last) - 1; this.selS = stageOf(last) - 1;
    this.view = this.selA;
    this.starting = false;
    Music.play(this, 'music_menu');
    this.refresh();
  }

  refresh() {
    this.cells.forEach((row, a) => row.forEach((c, st) => {
      const on = a === this.selA && st === this.selS;
      const cur = a === this.selA;
      c.box.clear();
      c.box.fillStyle(on ? 0xffd23f : cur ? 0x3a2f70 : 0x2a2150, on ? 1 : 0.88).fillRoundedRect(c.x, c.by, c.bw, c.bh, 8);
      c.box.lineStyle(2, 0x000000, 1).strokeRoundedRect(c.x, c.by, c.bw, c.bh, 8);
      c.t.setColor(on ? '#15102e' : c.boss ? '#ff8a8a' : '#ffffff').setStroke('#000', on ? 0 : 5);
    }));
    this.heads.forEach((h, a) => h.setColor(a === this.selA ? '#ffd23f' : '#c8c2e8'));
    const lv = this.selA * this.stages + this.selS + 1;
    const boss = this.selS === this.stages - 1;
    this.title.setText(actName(lv) + (boss ? '  ·  ' + this.NAMES[this.selA] : '')).setColor(boss ? '#ff6a6a' : '#ffffff');
    if (boss && this.textures.exists(this.FACES[this.selA])) {
      const key = this.FACES[this.selA];
      const src = this.textures.get(key).getSourceImage();
      this.face.setTexture(key).setScale(230 / src.height).setVisible(true);
    } else this.face.setVisible(false);
  }

  go() {
    if (this.starting) return;
    const level = this.selA * this.stages + this.selS + 1;
    try { localStorage.setItem('burbujas.lastPicked', String(level)); } catch (e) { /* sin guardar */ }
    this.starting = true;
    Sfx.play(this, 'sfx_accept');
    // se elige modo, compañero y personaje en el menu (como al empezar), saliendo en esta fase
    this.time.delayedCall(150, () => this.scene.start('Menu', { testLevel: level }));
  }

  leave() {
    Sfx.play(this, 'sfx_move');
    this.scene.start('Menu', { options: true });
  }

  update(time, delta) {
    const c = Controls.poll();
    WindowSize.handle(this, c);
    if (!this.starting) {
      let moved = false;
      // izquierda / derecha: acto (misma fase); arriba / abajo: fase dentro del acto
      if (c.navRight && this.selA < this.acts - 1) { this.selA++; moved = true; }
      if (c.navLeft && this.selA > 0) { this.selA--; moved = true; }
      if (c.navDown && this.selS < this.stages - 1) { this.selS++; moved = true; }
      if (c.navUp && this.selS > 0) { this.selS--; moved = true; }
      if (moved) { this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
      if (c.confirm) this.go();
      if (c.back) { this.leave(); return; }
    }
    // el escenario se desliza hasta el acto elegido; la cara del jefe va con su escenario
    this.view += (this.selA - this.view) * Math.min(1, delta / 110);
    if (Math.abs(this.selA - this.view) < 0.002) this.view = this.selA;
    this.slides.x = -this.view * this.slideW;
    this.face.x = CFG.W / 2 + (this.selA - this.view) * this.slideW;
    this.face.y = 190 + Math.sin(time / 260) * 3;
    const sel = this.cells[this.selA][this.selS];
    sel.t.setAlpha(this.starting ? (Math.floor(time / 80) % 2 ? 1 : 0.2) : 1);
  }
}
