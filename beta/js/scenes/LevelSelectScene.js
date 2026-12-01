// Selector de niveles (solo beta): una tarjeta por acto con la miniatura de su fondo y,
// debajo, sus fases (1, 2 y BOSS). Si hay mas actos de los que caben, la galeria se
// desplaza hacia la derecha (con el mando/teclado al moverse, o arrastrando en el movil).
class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelect');
  }

  create() {
    Controls.attach(this);
    Touch.setMode('menu');
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff', stroke: '#000', strokeThickness: 5 };

    // fondo: la ilustracion del menu, oscurecida
    const mt = this.textures.get('menu_bg');
    mt.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const mi = mt.getSourceImage();
    this.add.image(CFG.W / 2, CFG.H / 2, 'menu_bg').setScale(Math.max((CFG.H + 2 * CFG.OY) / mi.height, (CFG.W + 2 * CFG.OX) / mi.width)).setTint(0x55506a);
    this.add.text(CFG.W / 2, 34, 'SELECTOR DE NIVELES', { ...font, fontSize: '32px', fontStyle: 'bold', color: '#ffd23f' }).setOrigin(0.5);

    // tarjetas: 3 a la vista; el resto, desplazando
    this.CARD_W = 280; this.GAP = 30;
    this.VIEW_X = (CFG.W - (3 * this.CARD_W + 2 * this.GAP)) / 2;
    this.acts = CFG.ACTS.length;
    this.stages = CFG.BOSS_EVERY;   // 2 fases + boss
    this.gallery = this.add.container(this.VIEW_X, 0);
    this.cells = [];   // [acto][fase] -> { box, text }
    for (let a = 0; a < this.acts; a++) {
      const x = a * (this.CARD_W + this.GAP);
      const card = this.add.graphics();
      card.fillStyle(0x0a0820, 0.8).fillRoundedRect(x, 80, this.CARD_W, 290, 12);
      card.lineStyle(3, 0xffd23f, 0.7).strokeRoundedRect(x, 80, this.CARD_W, 290, 12);
      this.gallery.add(card);
      this.gallery.add(this.add.text(x + this.CARD_W / 2, 104, 'ACTO ' + (a + 1), { ...font, fontSize: '24px', fontStyle: 'bold' }).setOrigin(0.5));
      // miniatura del fondo del acto
      const key = CFG.ACTS[a].bg;
      if (this.textures.exists(key)) {
        const src = this.textures.get(key).getSourceImage();
        const tw = this.CARD_W - 24;
        const th = Math.round(tw * 9 / 16);
        const img = this.add.image(x + 12, 128, key).setOrigin(0).setScale(tw / src.width, th / src.height);
        this.gallery.add(img);
        const fr = this.add.graphics();
        fr.lineStyle(2, 0x000000, 1).strokeRect(x + 12, 128, tw, th);
        this.gallery.add(fr);
      }
      // fases
      const row = [];
      for (let st = 0; st < this.stages; st++) {
        const boss = st === this.stages - 1;
        const label = boss ? 'BOSS' : (a + 1) + '-' + (st + 1);
        const bw = 78, bx = x + 16 + st * (bw + 11), by = 300;
        const box = this.add.graphics();
        const t = this.add.text(bx + bw / 2, by + 26, label, { ...font, fontSize: boss ? '20px' : '22px', fontStyle: 'bold', color: boss ? '#ff8a8a' : '#ffffff' }).setOrigin(0.5);
        this.gallery.add(box); this.gallery.add(t);
        const zone = this.add.zone(bx, by, bw, 52).setOrigin(0).setInteractive();
        zone.on('pointerup', () => {
          if (this.dragged || this.starting) return;
          this.selA = a; this.selS = st; this.refresh();
          this.go();
        });
        this.gallery.add(zone);
        row.push({ box, t, bx, by, bw, boss });
      }
      this.cells.push(row);
    }

    // flechas si hay actos fuera de la vista
    this.arrowL = this.add.text(18, 245, '◀', { ...font, fontSize: '34px', color: '#ffd23f' }).setOrigin(0.5);
    this.arrowR = this.add.text(CFG.W - 18, 245, '▶', { ...font, fontSize: '34px', color: '#ffd23f' }).setOrigin(0.5);

    this.add.text(CFG.W / 2, 410, Touch.enabled
      ? 'Toca una fase para jugarla' + (this.acts > 3 ? ' · desliza para ver más actos' : '')
      : '← → ↑ ↓ elegir fase    A / ESPACIO jugar    B / ESC volver',
      { ...font, fontSize: '15px', color: '#e0e6f0', strokeThickness: 4 }).setOrigin(0.5);
    const back = this.add.text(CFG.W / 2, 456, '◀ VOLVER', { ...font, fontSize: '22px', fontStyle: 'bold' }).setOrigin(0.5).setInteractive();
    back.on('pointerup', () => { if (!this.dragged) this.leave(); });

    // arrastrar para desplazar la galeria (movil o raton)
    this.scrollX = 0; this.dragged = false;
    this.input.on('pointerdown', (p) => { this.dragFrom = p.x; this.dragStart = this.scrollX; this.dragged = false; });
    this.input.on('pointermove', (p) => {
      if (!p.isDown || this.dragFrom == null) return;
      const dx = p.x - this.dragFrom;
      if (Math.abs(dx) > 12) this.dragged = true;
      if (this.dragged) { this.scrollX = Phaser.Math.Clamp(this.dragStart - dx, 0, this.maxScroll()); this.free = true; }
    });
    this.input.on('pointerup', () => { this.dragFrom = null; this.time.delayedCall(0, () => { this.dragged = false; }); });

    let last = Number(localStorage.getItem('burbujas.lastPicked')) || 1;
    if (last > this.acts * this.stages) last = 1;
    this.selA = actOf(last) - 1; this.selS = stageOf(last) - 1;
    this.starting = false;
    Music.play(this, 'music_menu');
    this.refresh();
    this.scrollX = this.targetScroll();
  }

  maxScroll() { return Math.max(0, this.acts - 3) * (this.CARD_W + this.GAP); }

  // desplazamiento para que el acto elegido quede a la vista
  targetScroll() {
    const step = this.CARD_W + this.GAP;
    const first = Phaser.Math.Clamp(this.selA - 1, 0, Math.max(0, this.acts - 3));
    const cur = Math.round(this.scrollX / step);
    if (this.selA >= cur && this.selA <= cur + 2) return Phaser.Math.Clamp(cur * step, 0, this.maxScroll());
    return Phaser.Math.Clamp(first * step, 0, this.maxScroll());
  }

  refresh() {
    this.cells.forEach((row, a) => row.forEach((c, st) => {
      const on = a === this.selA && st === this.selS;
      c.box.clear();
      c.box.fillStyle(on ? 0xffd23f : c.boss ? 0x5a1f2e : 0x2a2150, 1).fillRoundedRect(c.bx, c.by, c.bw, 52, 8);
      c.box.lineStyle(2, 0x000000, 1).strokeRoundedRect(c.bx, c.by, c.bw, 52, 8);
      c.t.setColor(on ? '#1a1a1a' : c.boss ? '#ff8a8a' : '#ffffff').setStroke(on ? '#ffd23f' : '#000', on ? 0 : 5);
    }));
  }

  go() {
    if (this.starting) return;
    const level = this.selA * this.stages + this.selS + 1;
    try { localStorage.setItem('burbujas.lastPicked', String(level)); } catch (e) { /* sin guardar */ }
    this.starting = true;
    Music.stop();
    Sfx.play(this, 'sfx_start');
    this.cameras.main.flash(300, 255, 230, 120);
    this.time.delayedCall(700, () => this.scene.start('Game', { level }));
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
      if (c.navRight) {
        if (this.selS < this.stages - 1) this.selS++;
        else if (this.selA < this.acts - 1) { this.selA++; this.selS = 0; }
        moved = true;
      }
      if (c.navLeft) {
        if (this.selS > 0) this.selS--;
        else if (this.selA > 0) { this.selA--; this.selS = this.stages - 1; }
        moved = true;
      }
      if (c.navDown && this.selA < this.acts - 1) { this.selA++; moved = true; }
      if (c.navUp && this.selA > 0) { this.selA--; moved = true; }
      if (moved) { this.free = false; this.refresh(); Sfx.play(this, 'sfx_move', 0.7); }
      if (c.confirm) this.go();
      if (c.back) { this.leave(); return; }
    }
    // la galeria se desliza suave hasta el acto elegido (salvo si la estas arrastrando)
    if (!this.free) this.scrollX += (this.targetScroll() - this.scrollX) * Math.min(1, delta / 90);
    this.gallery.x = this.VIEW_X - this.scrollX;
    const max = this.maxScroll();
    this.arrowL.setVisible(this.scrollX > 4).setAlpha(Math.floor(time / 400) % 2 ? 1 : 0.5);
    this.arrowR.setVisible(this.scrollX < max - 4).setAlpha(Math.floor(time / 400) % 2 ? 1 : 0.5);
    // la fase elegida parpadea un poco
    const sel = this.cells[this.selA][this.selS];
    sel.t.setAlpha(this.starting ? (Math.floor(time / 80) % 2 ? 1 : 0.2) : 1);
  }
}
