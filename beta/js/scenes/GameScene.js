// Partida. El fondo, las bolas normales y el arpon se dibujan con un Graphics;
// el jugador, el boss, el fuego y las llamaradas son sprites.
class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.firstLevel = (data && data.level) || 1;
    // jugadores: [{ type: 'human' | 'cpu' }]; modo: classic (1 jugador) | coop | versus
    this.pdefs = (data && data.players) || [{ type: 'human' }];
    this.mode = (data && data.mode) || 'classic';
  }

  // Lo propio de cada jugador vive en su objeto; estas propiedades apuntan al jugador "en
  // curso" (this.player), asi el codigo de un jugador sirve para varios.
  get shot() { return this.player ? this.player.shot : null; }
  set shot(v) { if (this.player) this.player.shot = v; }
  get hearts() { return this.player ? this.player.hearts : 0; }
  set hearts(v) { if (this.player) this.player.hearts = v; }
  get continues() { return this.player ? this.player.continues : 0; }
  set continues(v) { if (this.player) this.player.continues = v; }
  get score() { return this.player ? this.player.score : 0; }
  set score(v) { if (this.player) this.player.score = v; }
  get legsSpr() { return this.player.legsSpr; }
  get playerSpr() { return this.player.playerSpr; }

  makePlayer(i, d) {
    const p = { x: CFG.W / 2, inv: 0, hurt: 0, face: 1, poseT: 0, walkDist: 0, moving: false, aimIdx: null, shotIdx: null,
      h: 0, vy: 0, vx: 0, air: false, land: 0, flashT: 0, flashX: 0, flashY: 0, dashT: -1, dashCd: 0, dashDir: 1, slashT: 0, slashCd: 0, fistT: 0, fistCd: 0, comboT: 0, fistStep: 0, fistEl: 0, comboNext: 0, fistDir: 1,
      idx: i, cpu: d.type === 'cpu', remote: d.type === 'remote', char: CFG.CHARS[d.char] ? d.char : 'hero', shot: null, hearts: CFG.LIVES, continues: CFG.CONTINUES, score: 0, downT: 0, out: false,
      color: CFG.PLAYER_COLORS[i], tint: CFG.PLAYER_TINTS[i], slashHits: new Set(), fistHits: new Set(), c: null };
    // Al andar el jugador son dos capas: piernas (ciclo de pasos) y torso
    // (apuntando o no). Quieto, saltando, etc. es un unico sprite.
    p.legsSpr = this.add.image(0, 0, 'legs0').setOrigin(0.5, 1).setDepth(5 - i * 0.02).setVisible(false);
    p.playerSpr = this.add.image(0, 0, 'idle0').setOrigin(0.5, 1).setDepth(5.5 - i * 0.02);
    // tinte solo si otro jugador anterior lleva el mismo personaje
    if (!this.pdefs.slice(0, i).some((o) => (o.char || 'hero') === p.char)) p.tint = null;
    if (p.tint) { p.legsSpr.setTint(p.tint); p.playerSpr.setTint(p.tint); }
    return p;
  }

  // textura del personaje del jugador en curso (el prota usa los nombres sin prefijo)
  ck(key, p) {
    const c = (p || this.player).char;
    if (c === 'hero') return key;
    const k = c + '_' + key;
    return this.textures.exists(k) ? k : key;
  }

  pmeta(key) {
    return SPRITE_META[this.ck(key)] || SPRITE_META[key];
  }

  coop() { return this.players && this.players.length > 1; }

  activePlayers() { return this.players.filter((p) => !p.out && !(p.downT > 0)); }

  nearestPlayer(x) {
    let best = null;
    for (const p of this.activePlayers()) if (!best || Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
    return best;
  }

  // A quien persiguen el jefe y sus ataques: cambia cada pocos segundos entre los que juegan
  targetPlayer(dt) {
    const act = this.activePlayers();
    if (!act.length) return this.target || this.players[0];
    this.targetT = (this.targetT || 0) - dt;
    if (!this.target || !act.includes(this.target) || this.targetT <= 0) {
      this.target = act.length > 1 ? Phaser.Utils.Array.GetRandom(act) : act[0];
      this.targetT = Phaser.Math.FloatBetween(3, 6);
    }
    return this.target;
  }

  respawn(p) {
    p.hearts = CFG.LIVES;
    p.inv = CFG.START_INVULNERABLE + 0.6;
    p.hurt = 0; p.poseT = 0; p.downT = 0;
    Object.assign(p, { h: 0, vy: 0, vx: 0, air: false, land: 0, knock: 0, dashT: -1, dashSlash: false, slashT: 0, fistT: 0 });
    this.spark(p.x, CFG.FLOOR - 40, p.color, 14);
  }

  // Marcador de un jugador: cara con sus vidas a la izquierda y corazones a la derecha.
  // Con varios jugadores, P1 a la izquierda, P2 a la derecha (P3 y P4 hacia el centro), los
  // puntos debajo de los corazones y la etiqueta Pn en el subsuelo, siguiendo al jugador.
  makeHud(p) {
    const n = this.players.length, i = p.idx;
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff', stroke: '#000000', strokeThickness: 5, fontStyle: 'bold' };
    const fs = n > 1 ? 0.6 : 0.78;
    const fw = 88 * fs;
    const bw = fw + 54 + CFG.LIVES * 30;
    const left = i % 2 === 0, k = Math.floor(i / 2);
    const x0 = (left ? 6 + k * (bw + 16) : CFG.W - 6 - bw - k * (bw + 16)) + CFG.OX;
    const hud = { x0, fs };
    hud.face = this.add.image(x0, 2, this.ck('face', p)).setOrigin(0, 0).setScale(fs).setDepth(9).setScrollFactor(0);
    if (p.tint) hud.face.setTint(p.tint);
    hud.cont = this.add.text(x0 + fw + 2, n > 1 ? 4 : 10, '', { ...font, fontSize: n > 1 ? '22px' : '26px' }).setDepth(9).setScrollFactor(0);
    hud.hearts = [];
    for (let j = 0; j < CFG.LIVES; j++) {
      hud.hearts.push(this.add.image(x0 + fw + 50 + j * 30, n > 1 ? 6 : 12, 'heart').setOrigin(0, 0).setScale(2.4).setDepth(9).setScrollFactor(0));
    }
    if (n > 1) {
      hud.score = this.add.text(x0 + fw + 2, 32, '', { ...font, fontSize: '18px', color: p.color, strokeThickness: 4 }).setDepth(9).setScrollFactor(0);
      hud.tag = this.add.text(0, 0, 'P' + (i + 1) + (p.cpu ? ' CPU' : ''), { ...font, fontSize: '15px', color: p.color, strokeThickness: 4 }).setOrigin(0.5).setDepth(9);
      hud.label = this.add.text(x0 + 2, 2 + 94 * fs - 2, 'P' + (i + 1), { ...font, fontSize: '13px', color: p.color, strokeThickness: 3 }).setOrigin(0, 1).setDepth(9.1).setScrollFactor(0);
    }
    p.hud = hud;
  }

  updateHud() {
    for (const p of this.players) {
      const h = p.hud;
      h.cont.setText('×' + Math.max(p.continues, 0));
      h.hearts.forEach((hrt, i) => hrt.setTexture(i < p.hearts && !p.out ? 'heart' : 'heart_empty'));
      const sad = p.hurt > 0 || p.downT > 0 || p.out || (this.players.length === 1 && (this.state === 'down' || this.state === 'over'));
      h.face.setTexture(this.ck(sad ? 'face_hurt' : 'face', p)).setAlpha(p.out ? 0.45 : 1);
      if (h.score) h.score.setText(String(p.score).padStart(6, '0'));
    }
  }

  create() {
    Controls.attach(this);
    // en el coop del movil se juega con mandos: sin controles tactiles en pantalla
    if (this.sound.locked && CFG.TOUCH) Toast.show('Toca la pantalla para activar el sonido', 3000);
    Touch.setMode(this.pdefs.filter((d) => d.type === 'human').length > 1 ? 'pads' : 'game');
    // en red: el invitado ve esta partida en directo; si se va, su personaje pasa a la CPU
    if (this.pdefs.some((d) => d.type === 'remote')) {
      if (!Net.call) Net.startStream();
      Net.onLost = () => {
        for (const p of this.players) if (p.remote) { p.remote = false; p.cpu = true; }
        Toast.show('Se ha desconectado ' + (Net.remoteName || 'el invitado') + ': ahora juega la CPU', 3000);
      };
    }
    this.events.once('shutdown', () => Touch.setPaused(false));
    // Fondo del acto (pantalla completa) y sus trabajadores
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);   // franjas extra: arriba/abajo (16:10) o a los lados (movil)
    this.bg = this.add.image(-CFG.OX, -CFG.OY, 'bg_act1').setOrigin(0).setScale(2).setDepth(-4).setVisible(false);
    this.workers = [];
    this.bgAct = null;
    // franja frontal de suelo: el jugador camina sobre ella
    this.ground = this.add.image(-CFG.OX, CFG.FLOOR - 4, this.extTexture(CFG.GROUND, 0, 1)).setOrigin(0).setScale(2).setDepth(-1);
    // en pantallas anchas: las franjas de los lados (fuera de la zona de juego) algo oscurecidas
    if (CFG.OX > 0) this.makeBezel();
    this.ballSprs = [];   // sprites reutilizables para dibujar las bolas
    this.g = this.add.graphics().setDepth(0);      // fondo liso, bolas, arpon
    this.fx = this.add.graphics().setDepth(8);     // particulas
    this.hud = this.add.graphics().setDepth(9).setScrollFactor(0).setPosition(CFG.OX, 0);    // barra del boss

    this.level = this.firstLevel;
    this.players = this.pdefs.map((d, i) => this.makePlayer(i, d));
    this.player = this.players[0];
    this.target = this.player;
    this.fballs = [];
    this.traps = [];
    this.trapG = this.add.graphics().setDepth(4.7);   // ondas del radiocasete y explosiones
    this.chain = { n: 0, t: 0, pop: 0 };
    this.scoreMult = 1; this.scoreMultT = 0;
    // arpon de cada jugador: p.shot = { x0, y0, dx, dy, len } - solo uno a la vez por jugador
    this.balls = [];           // { x, y, vx, vy, size, seq }
    this.enemies = [];         // enemigos de tierra { x, dir, hp, spd, hurt, spr }
    this.seenIntros = new Set();
    this.seq = 0;              // numeracion de las bolas (orden de mitosis)
    this.fires = [];           // { x, y, vx, vy, size, bounces, spr }
    this.particles = [];
    this.items = [];           // corazones que sueltan las bolas
    this.boss = null;
    this.state = 'play';       // play | clear | down (perdio una vida) | over
    this.timer = 0;
    this.paused = false;
    this.events.once('shutdown', () => this.clearTraps());   // que el radiocasete no siga sonando en el menu

    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff' };
    // HUD: retrato + vidas a la izquierda, puntos en el centro, corazones a la derecha
    const stroke = { stroke: '#000000', strokeThickness: 5 };
    for (const p of this.players) this.makeHud(p);
    this.hudScore = this.add.text(CFG.W / 2 + CFG.OX, 8, '', { ...font, fontSize: '26px', fontStyle: 'bold', ...stroke }).setOrigin(0.5, 0).setDepth(9).setScrollFactor(0);
    // multiplicador de puntos activo (tras un combo con los balones)
    this.hudMult = this.add.text(CFG.W / 2 + CFG.OX + 92, 10, '', { ...font, fontSize: '20px', fontStyle: 'bold', color: '#ffd23f', ...stroke }).setOrigin(0, 0).setDepth(9).setScrollFactor(0);
    // el xN grande junto al balon golpeado
    this.chainText = this.add.text(0, 0, '', { ...font, fontSize: '34px', fontStyle: 'bold', color: '#ffe14d', stroke: '#2a1200', strokeThickness: 6 }).setOrigin(0, 1).setDepth(8).setVisible(false);
    this.hudLevel = this.add.text(CFG.W / 2 + CFG.OX, 40, '', { ...font, fontSize: '15px', color: '#c4ccd8', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5, 0).setDepth(9).setScrollFactor(0);
    this.hudBoss = this.add.text(CFG.W / 2 + CFG.OX, 54, '', { ...font, fontSize: '13px', fontStyle: 'bold' }).setOrigin(0.5).setDepth(10).setScrollFactor(0);
    this.banner = this.add.text(CFG.W / 2, CFG.H / 2 - 30, '', { ...font, fontSize: '54px', fontStyle: 'bold', align: 'center', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(10);
    // menu de pausa: continuar, sonido (musica, efectos, volver) y salir al menu
    this.pauseTexts = [0, 1, 2, 3].map((i) => {
      const t = this.add.text(CFG.W / 2, CFG.H / 2 + 22 + i * 38, '', { ...font, fontSize: '24px', fontStyle: 'bold', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setDepth(61).setVisible(false);
      t.setInteractive().on('pointerdown', () => { if (!this.paused) return; this.pauseSel = i; this.pausePick(0); });
      return t;
    });
    this.pauseSel = 0;
    // velo oscuro detras del menu de pausa, por encima de todo lo demas
    this.pauseDim = this.add.rectangle(CFG.W / 2, CFG.H / 2, CFG.W + 2 * CFG.OX + 40, CFG.H + 2 * CFG.OY + 40, 0x000000, 0.55).setDepth(60).setVisible(false);
    this.subBanner = this.add.text(CFG.W / 2, CFG.H / 2 + 40, '', { ...font, fontSize: '20px', color: '#c4ccd8', align: 'center', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(10);

    this.startLevel();
  }

  // --------------------------------------------------------------------------
  // Niveles
  // --------------------------------------------------------------------------
  // Paso de fase. En el coop, al pasar de un acto al siguiente: transicion de choque de punos. El J1 entra por la izquierda y el
  // J2 por la derecha; al chocar, impacto y la pantalla a blanco con los dos en silueta gris;
  // se separan y salen, se prepara la fase siguiente detras del blanco y el blanco se desvanece.
  nextLevel() {
    // solo al cambiar de acto (tras ganar al jefe), para darle valor; entre fases normales no
    const actEnd = actOf(this.level + 1) !== actOf(this.level);
    this.refillLives(actEnd);
    const two = this.players.length > 1 && actEnd ? this.players.slice(0, 2) : null;
    const art = two && two.map((p) => {
      const b = CFG.CHARS[p.char].bump;
      const key = this.textures.exists(b.key) ? b.key : b.fallback;
      return this.textures.exists(key) ? { key, right: b.right } : null;
    });
    if (!art || art.some((a) => !a)) { this.level++; this.startLevel(); return; }
    this.bumpLock = true;
    this.showBanner('', '');                         // que ningun cartel tape el choque
    const W = CFG.W, H = CFG.H, OX = CFG.OX, cx = W / 2;
    const imgs = art.map((a, i) => {
      const left = i === 0;
      // apoyados en el borde de abajo: el dibujo los corta por la cintura
      const im = this.add.image(0, H + CFG.OY, a.key).setDepth(72);
      im.setScale(H / im.height);
      im.setFlipX(left !== a.right);                 // el de la izquierda mira a la derecha y viceversa
      im.setOrigin(left ? 1 : 0, 1);
      // los punos se encuentran en el centro (con algo de solape, el puno de cada dibujo va en su borde)
      im.meetX = cx + (left ? 1 : -1) * im.displayWidth * (a.key.startsWith('bump_') ? 0.01 : 0.06);
      im.outX = left ? -OX - 20 : W + OX + 20;
      im.x = im.outX;
      return im;
    });
    const white = this.add.rectangle(cx, H / 2, W + 2 * OX + 40, H + 2 * CFG.OY + 40, 0xffffff, 1).setDepth(71).setAlpha(0);
    const burst = this.add.graphics().setDepth(73).setPosition(cx, H / 2);
    // entrada en dos tiempos: la primera mitad del recorrido despacio, para ver bien las
    // ilustraciones, y la segunda rapida hasta el choque
    // y una pausa casi quietos, encarados, antes del golpe (para que se aprecien los dibujos)
    const SLOW = 1300, HOLD = 900, FAST = 200;
    // (la "mitad" es la del recorrido visible: al 50 % exacto aun no se ven las caras)
    imgs.forEach((im) => {
      im.midX = im.outX + (im.meetX - im.outX) * 0.72;
      im.holdX = im.outX + (im.meetX - im.outX) * 0.77;
    });
    this.tweens.chain({ targets: imgs, tweens: [
      { x: (t, k, v, i) => imgs[i].midX, duration: SLOW, ease: 'Sine.easeOut' },
      { x: (t, k, v, i) => imgs[i].holdX, duration: HOLD, ease: 'Sine.easeInOut' },
      { x: (t, k, v, i) => imgs[i].meetX, duration: FAST, ease: 'Cubic.easeIn' },
    ] });
    this.time.delayedCall(SLOW + HOLD + FAST, () => {
      // impacto: destello blanco, siluetas grises, estallido y temblor
      white.setAlpha(1);
      imgs.forEach((im) => im.setTintFill(0x8c8c98));
      this.cameras.main.shake(260, 0.012);
      Controls.rumble(220, 0.6, 1);
      Sfx.play(this, 'sfx_pop', 1);
      Sfx.play(this, 'sfx_hurt', 0.5);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, r0 = 30, r1 = 140 + (k % 2) * 70;
        burst.lineStyle(k % 2 ? 6 : 10, 0x8c8c98, 1).lineBetween(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * r1, Math.sin(a) * r1);
      }
      this.tweens.add({ targets: burst, alpha: 0, scale: 1.15, duration: 380 });
      // detras del blanco ya se prepara la fase siguiente
      this.level++;
      this.startLevel();
      this.tweens.add({ targets: imgs, x: (t, k, v, i) => imgs[i].outX, delay: 260, duration: 560, ease: 'Cubic.easeIn' });
      this.tweens.add({
        targets: white, alpha: 0, delay: 700, duration: 520, ease: 'Sine.easeIn',
        onComplete: () => { imgs.forEach((im) => im.destroy()); white.destroy(); burst.destroy(); this.bumpLock = false; },
      });
    });
  }

  // Vidas al pasar de fase. Al empezar acto (tras ganar al jefe), todos con las vidas llenas,
  // tambien en single player. En el coop, entre fases del mismo acto, el que se habia quedado
  // sin vidas vuelve con 1.
  refillLives(actEnd) {
    for (const p of this.players) {
      if (actEnd) Object.assign(p, { continues: CFG.CONTINUES, hearts: CFG.LIVES, out: false, downT: 0 });
      else if (p.out) Object.assign(p, { continues: 1, hearts: CFG.LIVES, out: false, downT: 0 });
    }
  }

  startLevel() {
    this.clearFires();
    for (const it of this.items || []) it.spr.destroy();
    this.items = [];
    this.destroyBoss();
    this.balls = [];
    this.clearEnemies();
    this.seq = 0;
    this.levelT = 0;
    this.lastMitosis = -99;
    // jugadores repartidos por el suelo (los caidos vuelven con los corazones llenos)
    const inGame = this.players.filter((q) => !q.out);
    for (const q of this.players) {
      if (q.downT > 0) { q.downT = 0; q.hearts = CFG.LIVES; }
      q.shot = null;
      q.x = this.players.length > 1 ? CFG.W * (inGame.indexOf(q) + 1) / (inGame.length + 1) : CFG.W / 2;
      q.inv = CFG.START_INVULNERABLE;
      q.hurt = 0;
      q.poseT = 0;
      Object.assign(q, { h: 0, vy: 0, vx: 0, air: false, land: 0, knock: 0, dashT: -1, dashCd: 0, slashT: 0, dashSlash: false, fistT: 0, fistCd: 0, comboT: 0 });
    }
    this.player = this.players.find((q) => !q.out) || this.players[0];
    this.target = this.player;
    this.state = 'play';
    Touch.setFist(this.fistOn());
    this.setBackground();
    // reglas especiales de esta fase y contador de bolas rotas por tamano
    this.rules = CFG.LEVEL_RULES[actOf(this.level) + '-' + stageOf(this.level)] || {};
    this.pops = [0, 0, 0, 0];
    this.dropped = false;
    this.waves = CFG.ENEMY_WAVES[actOf(this.level) + '-' + stageOf(this.level)] || null;
    this.fwaves = CFG.FBALL_WAVES[actOf(this.level) + '-' + stageOf(this.level)] || null;
    this.fballT = this.fwaves ? this.fwaves.FIRST : 0;
    this.clearFballs(); this.clearTraps();
    this.enemyT = this.waves ? this.waves.FIRST : 0;
    Music.play(this, isBossLevel(this.level) ? 'music_boss' : 'music_level');

    if (this.finaleLevel !== this.level) this.finaleDone = false;
    if (isBossLevel(this.level) && this.finaleDone && CFG.FINALE && actOf(this.level) === CFG.FINALE.ACT) {
      // si pierdes una vida contra el jefe final, vuelves directamente a el
      this.bg.setTexture(this.extTexture(CFG.FINALE.BG, 1, 0));
      this.ground.setTexture(this.extTexture(CFG.FINALE.GROUND, 0, 1));
      this.bgAct = null;
      this.createBoss('final');
      this.showBanner('¡JEFE FINAL!', this.boss.cfg.NAME, 1.8);
    } else if (isBossLevel(this.level)) {
      this.createBoss();
      this.showBanner(actName(this.level), '¡JEFE! · ' + this.boss.cfg.NAME, 1.8);
    } else {
      const sizes = levelBalls(this.level);
      this.refSize = Math.max(...sizes);
      const speed = Math.min(1 + 0.04 * (this.level - 1), 1.5);
      this.balls = sizes.map((size, i) => ({
        x: (CFG.W * (i + 1)) / (sizes.length + 1),
        y: CFG.TOP + 110,
        vx: CFG.BALL_SPEED_X * speed * (i % 2 ? -1 : 1),
        vy: 0,
        size,
        base: CFG.BALL_SPEED_X * speed,
        age: 0,
        seq: ++this.seq,
      }));
      this.showBanner(actName(this.level), '', 1.4);
    }
    // mensaje de introduccion de la fase (una vez por partida): el juego espera a un boton
    const key = actOf(this.level) + '-' + stageOf(this.level);
    if (CFG.INTROS[key] && !this.seenIntros.has(key)) {
      this.seenIntros.add(key);
      this.showIntro(CFG.INTROS[key]);
    }
  }

  // --------------------------------------------------------------------------
  // Mensajes de introduccion (panel pixel art que espera a cualquier boton)
  // --------------------------------------------------------------------------
  showIntro(info) {
    this.hideIntro();
    this.state = 'intro';
    this.introWait = 0.5;   // evita que el boton con el que se empezo lo cierre al instante
    const cx = CFG.W / 2 + CFG.OX, cy = CFG.H / 2;
    const W = 600, H = info.balls ? 300 : info.icons ? 290 : 200;
    const objs = [];
    const g = this.add.graphics().setDepth(20).setScrollFactor(0);
    // sombra, borde grueso de "pixel" y fondo
    g.fillStyle(0x000000, 0.55).fillRect(0, 0, CFG.W + 2 * CFG.OX, CFG.H + 2 * CFG.OY);
    g.fillStyle(0x000000, 1).fillRect(cx - W / 2 + 6, cy - H / 2 + CFG.OY + 6, W, H);
    g.fillStyle(0xffd23f, 1).fillRect(cx - W / 2, cy - H / 2 + CFG.OY, W, H);
    g.fillStyle(0x15102e, 1).fillRect(cx - W / 2 + 6, cy - H / 2 + CFG.OY + 6, W - 12, H - 12);
    g.fillStyle(0x2a2150, 1).fillRect(cx - W / 2 + 6, cy - H / 2 + CFG.OY + 6, W - 12, 48);
    objs.push(g);
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff', stroke: '#000', strokeThickness: 5 };
    const top = cy - H / 2 + CFG.OY;
    objs.push(this.add.text(cx, top + 30, info.title, { ...font, fontSize: '28px', fontStyle: 'bold', color: '#ffd23f' }).setOrigin(0.5));
    objs.push(this.add.text(cx, top + 66, (Touch.enabled && info.touchText) || info.text, { ...font, fontSize: '17px', align: 'center', lineSpacing: 4, strokeThickness: 4 }).setOrigin(0.5, 0));
    if (info.balls) {
      // las cuatro bolas, marcando cuales hacen mitosis en esta fase
      const y = top + H - 100;
      [3, 2, 1, 0].forEach((size, i) => {
        const x = cx - 180 + i * 120;
        const img = this.add.image(x, y, 'ball' + size).setScrollFactor(0).setDepth(21);
        img.setScale(46 / img.height);
        objs.push(img);
        const yes = this.mitosisSizes().includes(size);
        objs.push(this.add.text(x, y + 34, yes ? 'MITOSIS' : 'NO', { ...font, fontSize: '13px', color: yes ? '#ff8a8a' : '#9dff9d', strokeThickness: 3 }).setOrigin(0.5, 0));
      });
    }
    if (info.icons) {
      // imagenes que lo explican mejor que el texto
      const y = top + H - 92, n = info.icons.length;
      info.icons.forEach((ic, i) => {
        const x = cx + (i - (n - 1) / 2) * 170;
        const img = this.add.image(x, y, ic.key).setOrigin(0.5, 1).setScrollFactor(0).setDepth(21);
        img.setScale(Math.min((ic.h || 80) / img.height, 120 / img.width));
        objs.push(img);
        objs.push(this.add.text(x, y + 8, ic.label, { ...font, fontSize: '13px', color: '#ffd23f', strokeThickness: 3 }).setOrigin(0.5, 0));
      });
    }
    this.introPrompt = this.add.text(cx, top + H - 24, Touch.enabled ? 'Toca la pantalla para empezar' : 'Pulsa cualquier botón para empezar', { ...font, fontSize: '15px', color: '#3bceac', strokeThickness: 3 }).setOrigin(0.5);
    objs.push(this.introPrompt);
    for (const o of objs) o.setScrollFactor(0).setDepth(Math.max(o.depth, 20));
    this.introObjs = objs;
  }

  hideIntro() {
    for (const o of this.introObjs || []) o.destroy();
    this.introObjs = null;
  }

  // Marcos laterales tipo recreativa / emulador retro para pantallas anchas (movil):
  // trozos de la ilustracion del menu a cada lado y un filo dorado junto a la zona de juego
  makeBezel() {
    const ox = CFG.OX, H = CFG.H + 2 * CFG.OY, y0 = -CFG.OY;
    this.textures.get('menu_bg').setFilter(Phaser.Textures.FilterMode.LINEAR);
    const tex = this.textures.get('menu_bg').getSourceImage();
    const sc = H / tex.height;                 // la ilustracion ocupa todo el alto
    const cw = ox / sc;                         // ancho del recorte en pixeles de la textura
    const left = this.add.image(-ox, y0, 'menu_bg').setOrigin(0).setScale(sc).setDepth(8.5);
    left.setCrop(0, 0, cw, tex.height);
    const right = this.add.image(CFG.W + ox - tex.width * sc, y0, 'menu_bg').setOrigin(0).setScale(sc).setDepth(8.5);
    right.setCrop(tex.width - cw, 0, cw, tex.height);
    for (const im of [left, right]) im.setTint(0xb8b0c8);   // algo apagados para no distraer
    const g = this.add.graphics().setDepth(8.6);
    // sombra hacia el centro, filo oscuro y linea dorada en el borde de la zona de juego
    for (let i = 0; i < 14; i++) {
      g.fillStyle(0x000000, 0.045 * (14 - i));
      g.fillRect(-1 - i - 1, y0, 1, H);
      g.fillRect(CFG.W + i + 1, y0, 1, H);
    }
    g.fillStyle(0x0b0e14, 1).fillRect(-6, y0, 6, H).fillRect(CFG.W, y0, 6, H);
    g.fillStyle(0xffd23f, 1).fillRect(-4, y0, 2, H).fillRect(CFG.W + 2, y0, 2, H);
    g.fillStyle(0x8a5a10, 1).fillRect(-2, y0, 1, H).fillRect(CFG.W + 1, y0, 1, H);
  }

  // Copia de una textura alargada OY/2 px por arriba (top) y/o por abajo (bottom)
  // repitiendo en espejo sus filas del borde: rellena la franja extra del 16:10.
  extTexture(key, top, bottom) {
    const e = CFG.OY / 2, ex = CFG.OX / 2;
    if (!e && !ex) return key;
    const k = key + '_ext';
    if (this.textures.exists(k)) return k;
    const src = this.textures.get(key).getSourceImage();
    const w = src.width, h = src.height;
    const H = h + e * (top + bottom);
    const ct = this.textures.createCanvas(k, w + 2 * ex, H);
    const c = ct.getContext();
    const y0 = e * top;
    c.drawImage(src, ex, y0);
    for (let i = 0; i < e; i++) {
      if (top) c.drawImage(src, 0, Math.min(i, h - 1), w, 1, ex, y0 - 1 - i, w, 1);
      if (bottom) c.drawImage(src, 0, Math.max(h - 1 - i, 0), w, 1, ex, y0 + h + i, w, 1);
    }
    // a los lados: columnas en espejo
    const cv = ct.getSourceImage();
    for (let i = 0; i < ex; i++) {
      c.drawImage(cv, ex + Math.min(i, w - 1), 0, 1, H, ex - 1 - i, 0, 1, H);
      c.drawImage(cv, ex + Math.max(w - 1 - i, 0), 0, 1, H, ex + w + i, 0, 1, H);
    }
    ct.refresh();
    return k;
  }


  setBackground() {
    const act = actInfo(this.level);
    this.bgInfo = act && this.textures.exists(act.bg) ? act : null;
    this.bg.setVisible(!!this.bgInfo);
    if (this.bgAct === act) return;
    this.bgAct = act;
    if (this.bgInfo) this.bg.setTexture(this.extTexture(act.bg, 1, 0));
    // franja de suelo: la del acto (cesped del estadio) o la general
    const gk = this.bgInfo && act.ground && this.textures.exists(act.ground) ? act.ground : CFG.GROUND;
    this.ground.setTexture(this.extTexture(gk, 0, 1));
    // partes de las sillas que tapan a los clientes sentados
    if (this.bgFront) { this.bgFront.destroy(); this.bgFront = null; }
    if (this.bgInfo && act.front && this.textures.exists(act.front)) {
      this.bgFront = this.add.image(0, 0, act.front).setOrigin(0).setScale(2).setDepth(-2.9);
    }
    // un trabajador por mesa, en las posiciones fijas del acto
    for (const w of this.workers) w.spr.destroy();
    this.workers = ((this.bgInfo && act.workers) || []).map((w) => {
      const key = w.type === 'waiter' ? 'waiter0' : w.type === 'citizen' ? (w.back ? 'citb' : 'cit') + w.c + '_0' : 'wf' + w.v + '_sit';
      const spr = this.add.image(w.x, w.y, key).setOrigin(0.5, 1).setScale(act.workerScale || 2).setDepth(-3);
      if (w.type === 'citizen') {
        // anclado por la espalda (sobre el respaldo) y con el culo a la altura del asiento
        const ox = (w.back ? CFG.CITIZEN_BACK_OX : CFG.CITIZEN_OX)[w.c] / spr.width;
        const butt = (w.back ? CFG.CITIZEN_BACK_BUTT : CFG.CITIZEN_BUTT)[w.c];
        spr.setFlipX(!!w.flip).setOrigin(w.flip ? 1 - ox : ox, 1).setY(w.y + butt + 1);
      }
      if (w.type === 'waiter') spr.setDepth(-2.8);
      return { v: w.v, c: w.c, pre: w.back ? 'citb' : 'cit', type: w.type || 'worker', pose: 'sit', next: Phaser.Math.FloatBetween(1, 4), cheer: 0, kind: null, spr };
    });
  }

  // --------------------------------------------------------------------------
  // Trabajadores de la oficina
  // --------------------------------------------------------------------------
  updateWorkers(dt, time) {
    for (const w of this.workers) {
      if (w.type === 'citizen') {
        // cliente: sentado, o celebrando (puno arriba fijo, o subiendo y bajando)
        let f = 0;
        if (w.cheer > 0) {
          w.cheer -= dt;
          f = w.kind === 'fist' ? (Math.floor(w.cheer / 0.14) % 2 ? 2 : 1) : 2;
        }
        w.spr.setTexture(w.pre + w.c + '_' + f);
        continue;
      }
      if (w.type === 'waiter') {
        // camarero: quieto, o aplaudiendo (alterna manos abiertas / juntas) o con el puno en alto
        let f = 0;
        if (w.cheer > 0) {
          w.cheer -= dt;
          f = w.kind === 'fist' ? 3 : (Math.floor(w.cheer / 0.11) % 2 ? 1 : 2);
        }
        w.spr.setTexture('waiter' + f);
        continue;
      }
      if (w.cheer > 0) {
        w.cheer -= dt;
        // puno: arriba y abajo; brazos: arriba todo el rato
        w.pose = w.kind === 'fist' ? (Math.floor(w.cheer / 0.14) % 2 ? 'fist' : 'sit') : 'arms';
        if (w.cheer <= 0) { w.pose = 'sit'; w.next = Phaser.Math.FloatBetween(1, 3); }
      } else {
        w.next -= dt;
        if (w.next <= 0) {
          // se inclina hacia el monitor un rato, o vuelve a erguirse
          w.pose = w.pose === 'lean' ? 'sit' : 'lean';
          w.next = w.pose === 'lean' ? Phaser.Math.FloatBetween(0.8, 2.5) : Phaser.Math.FloatBetween(1.5, 5);
        }
      }
      w.spr.setTexture('wf' + w.v + '_' + w.pose);
    }
  }

  // n trabajadores al azar celebran (o todos si n es mayor que la plantilla)
  cheer(n) {
    const pool = Phaser.Utils.Array.Shuffle(this.workers.filter((w) => w.type !== 'waiter')).slice(0, n);
    for (const w of pool) {
      w.kind = Math.random() < 0.5 ? 'fist' : 'arms';
      w.cheer = Phaser.Math.FloatBetween(0.7, 1.1);
    }
    // el camarero se apunta siempre: casi siempre aplaude, a veces levanta el puno
    for (const w of this.workers) {
      if (w.type !== 'waiter' || w.cheer > 0.3) continue;
      w.kind = Math.random() < 0.25 ? 'fist' : 'clap';
      w.cheer = Phaser.Math.FloatBetween(0.9, 1.3);
    }
  }

  setPaused(on) {
    this.paused = on;
    for (const o of this.traps) if (o.snd) { if (on) o.snd.pause(); else o.snd.resume(); }   // el radiocasete tambien se pausa
    Touch.setPaused(on);
    this.pauseSel = 0;
    this.pausePage = 'main';
    this.pauseTexts.forEach((t) => t.setVisible(on));
    this.pauseDim.setVisible(on);
    if (on) { this.showBanner('PAUSA', ''); this.banner.setY(CFG.H / 2 - 70).setDepth(61); this.refreshPause(); }
    else { this.showBanner('', ''); this.banner.setY(CFG.H / 2 - 30).setDepth(10); }
  }

  pauseItems() {
    return this.pausePage === 'sound'
      ? ['MÚSICA: ' + Volume.music + '%', 'EFECTOS: ' + Volume.sfx + '%', 'VOLVER']
      : ['CONTINUAR', 'SONIDO', 'SALIR AL MENÚ'];
  }

  refreshPause() {
    const items = this.pauseItems();
    this.pauseTexts.forEach((t, i) => {
      const sel = i === this.pauseSel;
      const vol = this.pausePage === 'sound' && i < 2;
      const arrows = vol && !Touch.enabled ? ['◀ ', ' ▶'] : ['▶ ', ' ◀'];
      t.setText(!items[i] ? '' : sel ? arrows[0] + items[i] + arrows[1] : items[i]).setColor(sel ? '#ffd23f' : '#ffffff');
    });
  }

  // dir: -1 / 1 baja o sube el volumen; 0 = aceptar (en los volumenes, +10 dando la vuelta)
  pausePick(dir) {
    const i = this.pauseSel;
    if (this.pausePage === 'sound') {
      if (i === 2) { if (!dir) { this.pausePage = 'main'; this.pauseSel = 1; Sfx.play(this, 'sfx_move', 0.7); this.refreshPause(); } return; }
      Volume.step(i === 0 ? 'music' : 'sfx', dir);
      Sfx.play(this, 'sfx_move', 0.9);
      this.refreshPause();
      return;
    }
    if (dir) return;
    if (i === 0) this.setPaused(false);
    else if (i === 1) { this.pausePage = 'sound'; this.pauseSel = 0; Sfx.play(this, 'sfx_move', 0.7); this.refreshPause(); }
    else if (i === 2) this.scene.start('Menu');
  }

  showBanner(text, sub, seconds) {
    this.banner.setText(text);
    this.subBanner.setText(sub || '');
    this.bannerTime = seconds || Infinity;
  }

  levelCleared(bonus) {
    this.state = 'clear';
    for (const e of this.enemies) this.spark(e.x, CFG.FLOOR - 30, 0xffffff, 8);
    this.clearEnemies();
    this.timer = bonus > 1000 ? 2.6 : 1.6;
    this.addScore(bonus);
    this.showBanner('¡NIVEL SUPERADO!', '+' + bonus + ' puntos');
  }

  // --------------------------------------------------------------------------
  // Bucle
  // --------------------------------------------------------------------------
  update(time, delta) {
    const dt = Math.min(delta, 34) / 1000;
    // mandos: uno por jugador humano (con un solo humano, todo controla al P1, como siempre)
    const humans = this.players.filter((p) => !p.cpu && !p.remote);
    const cs = humans.length > 1 ? Controls.pollPlayers(humans.length) : [Controls.poll()];
    humans.forEach((p, i) => { p.c = cs[i]; });
    for (const p of this.players) if (p.remote) p.c = Net.take();
    const pcs = this.players.filter((p) => !p.cpu).map((p) => p.c || {});   // mandos de personas (locales y en red)
    const c = { ...cs[0] };
    for (const o of cs.slice(1)) for (const k of ['pause', 'confirm', 'quit', 'fire', 'jump', 'dash', 'melee']) c[k] = c[k] || o[k];

    WindowSize.handle(this, c);
    // Atras (ESC): pausa; estando en pausa, otra vez ESC sale al menu.
    // Con mando, B no hace nada en partida: se sale desde la pausa con Y / triangulo.
    if (c.backKey || ((this.paused || this.state === 'over') && c.quit)) {
      if (this.paused || this.state === 'over') { this.scene.start('Menu'); return; }
      if (this.state === 'play') c.pause = true;
    }

    if (this.state === 'over') {
      // Game Over: se continua desde la primera fase del mismo acto
      if (c.confirm) {
        this.level = (actOf(this.level) - 1) * CFG.BOSS_EVERY + 1;
        for (const p of this.players) Object.assign(p, { hearts: CFG.LIVES, continues: CFG.CONTINUES, score: 0, out: false, downT: 0 });
        this.startLevel();
      }
      this.updateParticles(dt);
      this.updateWorkers(dt, time);
      this.draw(time);
      return;
    }
    if (this.state === 'end') {
      if (c.confirm || c.backKey) { this.scene.start('Menu'); return; }
      this.updateParticles(dt);
      this.updateWorkers(dt, time);
      this.draw(time);
      return;
    }
    if (this.state === 'down') {
      // perdio una vida: se repite la misma fase con los corazones llenos
      this.timer -= dt;
      this.updateParticles(dt);
      if (this.timer <= 0) { this.hearts = CFG.LIVES; this.startLevel(); }
      this.draw(time);
      return;
    }

    if (this.state === 'intro') {
      this.introWait -= dt;
      this.introPrompt.setAlpha(Math.floor(time / 450) % 2 ? 1 : 0.35);
      const any = c.confirm || c.fire || c.jump || c.dash || c.melee || c.pause;
      if (this.introWait <= 0 && any) {
        this.hideIntro();
        this.state = 'play';
        Sfx.play(this, 'sfx_accept');
      }
      this.updateWorkers(dt, time);
      this.draw(time);
      return;
    }

    // la pausa es de quien la pone: solo ese jugador la maneja y la quita con su mando; la
    // pantalla tactil puede siempre
    let pc = {}, justPaused = false;
    if (!this.paused) {
      const k = pcs.findIndex((x) => x.pause);
      if (k >= 0) { this.pauseOwner = k; this.setPaused(true); justPaused = true; }
    } else {
      pc = pcs[this.pauseOwner] || pcs[0];
      if (pc.pause || pcs.some((x) => x.touchPause)) { this.setPaused(false); pc = {}; }
    }
    if (this.paused && !justPaused) {
      const c = pc;
      const n = this.pauseItems().length;
      if (c.navUp) { this.pauseSel = (this.pauseSel + n - 1) % n; Sfx.play(this, 'sfx_move', 0.7); this.refreshPause(); }
      if (c.navDown) { this.pauseSel = (this.pauseSel + 1) % n; Sfx.play(this, 'sfx_move', 0.7); this.refreshPause(); }
      if ((c.navLeft || c.navRight) && this.pausePage === 'sound' && this.pauseSel < 2) this.pausePick(c.navLeft ? -1 : 1);
      else if (c.confirm) this.pausePick(0);
      else if (c.back && this.pausePage === 'sound') { this.pausePage = 'main'; this.pauseSel = 1; Sfx.play(this, 'sfx_move', 0.7); this.refreshPause(); }
      if (this.scene.isActive() === false) return;
    }
    if (this.paused) { this.draw(time); return; }
    if (this.bumpLock) { this.draw(time); return; }     // transicion de choque de punos en marcha

    if (this.bannerTime !== Infinity) {
      this.bannerTime -= dt;
      if (this.bannerTime <= 0) this.showBanner('', '');
    }

    this.updateParticles(dt);
    this.updateWorkers(dt, time);

    if (this.state === 'clear') {
      this.timer -= dt;
      if (this.boss) this.updateBoss(dt, time);
      if (this.enemies.length) this.updateEnemies(dt, time);   // los minions reventando
      if (this.timer <= 0) this.nextLevel();
      this.draw(time);
      return;
    }

    for (const p of this.players) {
      this.player = p;
      if (p.out) continue;
      if (p.downT > 0) { p.downT -= dt; if (p.downT <= 0) this.respawn(p); continue; }
      if (p.cpu) p.c = this.botControls(p, dt);
      this.updatePlayer(p.c, dt);
      this.updateShot(dt);
    }
    this.player = this.targetPlayer(dt);
    this.levelT += dt;
    this.updateBalls(dt);
    this.updateEnemies(dt, time);
    this.updateFires(dt, time);
    this.updateItems(dt, time);
    if (this.boss) this.updateBoss(dt, time);
    this.updatePracticeBalls(dt);
    if (this.fballs.length) this.updateFballs(dt, time);
    this.updateTraps(dt, time);
    this.updateChain(dt);
    for (const p of this.activePlayers()) { this.player = p; this.checkCollisions(); }
    this.player = this.target || this.players[0];
    this.draw(time);
  }

  // --------------------------------------------------------------------------
  // Jugador y arpon
  // --------------------------------------------------------------------------
  // Indice de AIM_ANGLES mas cercano a un angulo (grados sobre la horizontal)
  nearestAim(deg) {
    let best = 0;
    AIM_ANGLES.forEach((a, i) => { if (Math.abs(a - deg) < Math.abs(AIM_ANGLES[best] - deg)) best = i; });
    return best;
  }

  updatePlayer(c, dt) {
    const p = this.player;
    const VERT = AIM_ANGLES.length - 1;
    if (p.inv > 0) p.inv -= dt;
    if (p.hurt > 0) p.hurt -= dt;
    if (p.poseT > 0) p.poseT -= dt;
    if (p.land > 0) p.land -= dt;
    if (p.flashT > 0) p.flashT -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.slashCd > 0) p.slashCd -= dt;

    // Navajazo: hacia donde mira; mientras dura no se dispara
    const MEL = CFG.MELEE;
    if (p.slashT > 0) {
      p.slashT -= dt;
      if (p.slashT <= 0) p.slashCd = MEL.COOLDOWN;
    } else if (c.melee && p.dashT < 0 && p.hurt <= 0 && p.slashCd <= 0 && p.fistT <= 0) {
      p.slashT = MEL.TIME;
      p.slashDir = p.face;
      p.slashHits = new Set();
      p.poseT = 0;
      Sfx.play(this, CFG.CHARS[p.char].sfxSlash || 'sfx_slash', 0.8 * (CFG.CHARS[p.char].sfxSlashVol || 1));
    }

    // Punetazos y patadas (desde el acto 3): combo derecha, izquierda, derecha y patada
    // pulsando seguido; en el aire, patada voladora. Mientras dura no se dispara ni se anda.
    const FI = CFG.FIST;
    if (p.fistCd > 0) p.fistCd -= dt;
    if (p.comboT > 0) p.comboT -= dt;
    if (p.fistBuf > 0) p.fistBuf -= dt;
    if (c.fist && this.fistOn()) p.fistBuf = FI.BUFFER;
    if (p.fistT > 0) {
      p.fistT -= dt; p.fistEl += dt;
      if (p.fistT <= 0) {
        if (p.fistStep >= FI.STEPS.length - 1) { p.comboNext = 0; p.comboT = 0; p.fistCd = FI.COOLDOWN; }
        else { p.comboNext = p.fistStep + 1; p.comboT = FI.COMBO; }
      }
    }
    if (p.fistT <= 0 && p.fistBuf > 0 && this.fistOn() && p.slashT <= 0 && p.dashT < 0 && p.hurt <= 0 && p.fistCd <= 0) {
      p.fistBuf = 0;
      p.fistStep = p.air ? -1 : p.comboT > 0 ? p.comboNext : 0;
      const S = this.fistCfg();
      p.fistEl = 0;
      p.fistT = S.dur.reduce((a, b) => a + b, 0);
      p.fistDir = Math.abs(c.move) > 0.2 ? Math.sign(c.move) : p.face;
      p.face = p.fistDir;
      p.fistHits = new Set();
      p.comboT = 0; p.poseT = 0;
      const chs = CFG.CHARS[p.char];
      if (chs.sfxFist) Sfx.play(this, p.fistStep === 3 ? chs.sfxFist2 : chs.sfxFist, (p.fistStep === 3 ? 0.7 : 0.5) * (chs.sfxFistVol || 1));
      else Sfx.play(this, 'sfx_slash', p.fistStep === 3 ? 0.7 : 0.45);
    }

    // Dash: carrerilla y deslizarse por el suelo (no se apunta, ni salta, ni dispara)
    const D = CFG.DASH;
    if (p.dashT < 0 && c.dash && !p.air && p.hurt <= 0 && p.dashCd <= 0) {
      p.dashT = 0;
      p.dashDir = Math.abs(c.move) > 0.2 ? Math.sign(c.move) : p.face;
      p.face = p.dashDir;
      p.land = 0; p.poseT = 0;
      Sfx.play(this, 'sfx_dash', 0.9);
      Controls.rumble(140, 0.25, 0.45);
    }
    if (p.dashT >= 0) {
      p.dashT += dt;
      const f = this.dashFrame();
      // navajazo en mitad del dash: hasta que empieza a levantarse
      if (c.melee && !p.dashSlash && f >= 0 && f <= 2 && p.hurt <= 0) {
        p.dashSlash = true;
        p.dashSlashT = 0;
        p.slashDir = p.dashDir;
        p.slashHits = new Set();
        Sfx.play(this, CFG.CHARS[p.char].sfxDashSlash || 'sfx_slash', 0.8 * (CFG.CHARS[p.char].sfxSlashVol || 1));
      }
      if (p.dashSlash) p.dashSlashT += dt;
      if (f < 0) {
        p.dashT = -1;
        p.dashSlash = false;
        p.dashCd = D.COOLDOWN;
      } else {
        let k = 1;
        if (f >= D.FADE_FROM) {
          const t0 = D.FRAMES.slice(0, D.FADE_FROM).reduce((a, b) => a + b, 0);
          const tl = D.FRAMES.slice(D.FADE_FROM).reduce((a, b) => a + b, 0);
          k = Math.max(0, 1 - (p.dashT - t0) / tl);
        }
        const half = CFG.PLAYER_W * D.WIDTH / 2;
        p.x = Phaser.Math.Clamp(p.x + p.dashDir * D.SPEED * k * dt, half, CFG.W - half);
        p.moving = false;
        p.aimIdx = null;
        return;
      }
    }

    // Apuntar: stick derecho (doble stick) o teclado (mantener arriba)
    let aimIdx = null;
    let aimFace = 0;
    if (c.aim) {
      const up = -c.aim.y;
      let deg = Math.atan2(up, Math.abs(c.aim.x)) * 180 / Math.PI;
      if (Math.abs(c.aim.x) < 0.22 && up > 0) deg = 90;
      aimIdx = this.nearestAim(Math.max(0, deg));
      if (Math.abs(c.aim.x) >= 0.22) aimFace = Math.sign(c.aim.x);
    } else if (c.stance) {
      aimIdx = c.kAim === 0 ? VERT : this.nearestAim(45);
      aimFace = c.kAim;
    }
    p.aimIdx = aimIdx;

    // Movimiento (en el aire sigue el arco del salto)
    const half = CFG.PLAYER_W / 2;
    let move = 0;
    if (p.air) {
      // en el aire se puede corregir algo la trayectoria (salvo si te ha
      // despedido el fuego)
      if (!p.knock) {
        const target = c.move * CFG.PLAYER_SPEED * CFG.AIR_MAX;
        p.vx += (target - p.vx) * Math.min(1, CFG.AIR_CONTROL * dt) * (c.move ? 1 : 0.35);
      }
      p.x += p.vx * dt;
    } else {
      // el aterrizaje se ve, pero moverse o saltar lo termina al instante
      if (p.land > 0 && (Math.abs(c.move) > 0.2 || c.jump)) p.land = 0;
      move = c.stance || p.land > 0 || p.fistT > 0 ? 0 : c.move;
      p.x += move * CFG.PLAYER_SPEED * dt;
    }
    p.x = Phaser.Math.Clamp(p.x, half, CFG.W - half);
    p.moving = !p.air && Math.abs(move) > 0.05;
    if (aimFace) p.face = aimFace;
    else if (aimIdx === null && p.moving) p.face = move > 0 ? 1 : -1;
    if (p.moving) {
      // si anda hacia atras mientras apunta, el ciclo de pasos va al reves
      const dir = Math.sign(move) === p.face ? 1 : -1;
      p.walkDist += dir * Math.abs(move) * CFG.PLAYER_SPEED * dt;
    }

    // Salto: vertical, o en arco si se estaba moviendo
    if (c.jump && !p.air && p.land <= 0) {
      p.air = true;
      p.vy = -CFG.JUMP_SPEED;
      p.vx = move * CFG.PLAYER_SPEED;
    }
    if (p.air) {
      p.vy += CFG.JUMP_GRAVITY * dt;
      p.h -= p.vy * dt;
      if (p.h <= 0) {
        p.h = 0; p.vy = 0; p.air = false; p.knock = 0;
        p.land = CFG.LAND_TIME;
        Controls.rumble(60, 0.3, 0.1);
      }
    }

    if (c.fire && !this.shot && p.hurt <= 0 && p.slashT <= 0 && p.fistT <= 0) this.shoot(aimIdx === null ? VERT : aimIdx);
  }

  // Frame del dash (0..4) segun el tiempo, o -1 si ya ha terminado
  // Sprite del dash con navajazo (o null si no hay navajazo): prepara, corta, se queda
  // con el cuchillo extendido mientras se desliza y se levanta
  dashSlashKey() {
    const p = this.player;
    if (!p.dashSlash) return null;
    const f = this.dashFrame();
    if (f < 0 || f >= 4) return null;
    const st = p.dashSlashT;
    if (f === 3) return 'dslash3';
    if (st < 0.06 || f < 2) return 'dslash0';
    return st < 0.16 ? 'dslash1' : 'dslash2';
  }

  // Caja de golpe del cuchillo en este momento (navajazo normal o desde el dash), o null
  slashBox() {
    const p = this.player, MEL = CFG.MELEE;
    const feet = CFG.FLOOR - p.h;
    const key = this.dashSlashKey();
    if (key === 'dslash1' || key === 'dslash2') {
      const DS = CFG.DASH_SLASH;
      const a = p.x - p.slashDir * DS.BACK, b = p.x + p.slashDir * DS.REACH;
      return { lo: Math.min(a, b), hi: Math.max(a, b), top: feet - DS.HEIGHT, bot: feet + 6, dir: p.slashDir };
    }
    const st = MEL.TIME - p.slashT;
    if (p.slashT > 0 && st >= MEL.HIT_FROM && st <= MEL.HIT_TO) {
      const reachX = p.x + p.slashDir * MEL.REACH;
      return { lo: Math.min(p.x, reachX) - 4, hi: Math.max(p.x, reachX) + 4, top: feet - MEL.HEIGHT, bot: feet + 6, dir: p.slashDir };
    }
    return null;
  }

  fistOn() { return actOf(this.level) >= CFG.FIST.FROM_ACT; }

  // Paso del combo en curso (-1: patada voladora)
  fistCfg() {
    const p = this.player;
    return p.fistStep < 0 ? CFG.FIST.AIR : CFG.FIST.STEPS[p.fistStep];
  }

  // Frame del golpe en curso
  fistFrame() {
    const S = this.fistCfg(), el = this.player.fistEl;
    let acc = 0;
    for (let i = 0; i < S.dur.length; i++) { acc += S.dur[i]; if (el < acc) return i; }
    return S.dur.length - 1;
  }

  // Caja de golpe del punetazo / patada en este momento, o null
  fistBox() {
    const p = this.player;
    if (p.fistT <= 0) return null;
    const S = this.fistCfg();
    if (this.fistFrame() !== S.hit) return null;
    const feet = CFG.FLOOR - p.h;
    const a = p.x, b = p.x + p.fistDir * S.REACH;
    return { lo: Math.min(a, b) - 4, hi: Math.max(a, b) + 4, top: feet - S.TOP, bot: feet - S.BOT, dir: p.fistDir, finisher: !!S.finisher };
  }

  dashFrame() {
    let t = this.player.dashT;
    if (t < 0) return -1;
    const F = CFG.DASH.FRAMES;
    for (let i = 0; i < F.length; i++) { if (t < F[i]) return i; t -= F[i]; }
    return -1;
  }

  // Sprite completo del jugador quieto apuntando con el indice de angulo idx
  aimKey(idx, flash) {
    const VERT = AIM_ANGLES.length - 1;
    if (idx === VERT) return flash ? 'back1' : 'back0';
    return 'aim' + idx;
  }

  // Torso al andar: apuntando (idx) o normal (null). En vertical se usa el
  // apuntado mas alto, porque de espaldas no casa con las piernas de perfil.
  torsoKey(idx) {
    if (idx === null || idx === undefined) return 'torw';
    return 'tor' + Math.min(idx, 5);
  }

  legsKey() {
    return 'legs' + (((Math.floor((this.player.walkDist / CFG.WALK_STRIDE) * 8) % 8) + 8) % 8);
  }

  // Altura en pantalla de la cadera cuando anda (donde se apoya el torso)
  hipY() {
    return CFG.FLOOR + 1 - this.player.h - this.pmeta(this.legsKey()).hip + (CFG.CHARS[this.player.char].overlap ?? CFG.TORSO_OVERLAP);
  }

  shoot(idx) {
    const p = this.player;
    const VERT = AIM_ANGLES.length - 1;
    let x0, y0;
    if (p.moving) {
      const m = this.pmeta(this.torsoKey(idx)).muzzle;
      x0 = p.x + m[0] * p.face;
      y0 = this.hipY() + m[1];
    } else {
      const m = (this.pmeta(this.aimKey(idx, true)) || {}).muzzle || [0, -60];
      x0 = p.x + m[0] * (idx === VERT ? 1 : p.face);
      y0 = CFG.FLOOR + 1 - p.h + m[1];
    }
    const ang = AIM_ANGLES[idx] * Math.PI / 180;
    const sdx = idx === VERT ? 0 : Math.cos(ang) * p.face, sdy = -Math.sin(ang);
    const mx = x0, my = y0;
    // el disparo vertical sale desde el suelo para que no pasen bolas rasas
    // (los diagonales salen del arma, como siempre)
    if (sdx === 0) y0 = CFG.FLOOR;
    this.shot = { x0, y0, dx: sdx, dy: sdy, len: 0, t: 0 };
    p.shotIdx = idx;
    p.poseT = CFG.SHOOT_POSE_TIME;
    p.flashT = 0.08;
    p.flashX = mx; p.flashY = my;
    Sfx.play(this, 'sfx_shot', 0.6);
    const r = CFG.RUMBLE_SHOT;
    Controls.rumble(r.ms, r.weak, r.strong);
  }

  shotTip() {
    const s = this.shot;
    return { x: s.x0 + s.dx * s.len, y: s.y0 + s.dy * s.len };
  }

  updateShot(dt) {
    if (!this.shot) return;
    this.shot.len += CFG.SHOT_SPEED * dt;
    this.shot.t += dt;
    const t = this.shotTip();
    if (t.y <= CFG.TOP || t.x <= 0 || t.x >= CFG.W) {
      this.spark(Phaser.Math.Clamp(t.x, 2, CFG.W - 2), Math.max(t.y, CFG.TOP + 2), 0xc4ccd8, 5);
      this.shot = null;
    }
  }

  // --------------------------------------------------------------------------
  // Jugador de la CPU (companero para probar el multijugador). Devuelve lo mismo que
  // Controls.poll(): se mueve hacia una bola, se aparta de lo que le va a caer encima y
  // dispara en vertical cuando el arpon la va a pillar. No es perfecto a proposito: piensa
  // cada poco (tiempo de reaccion) y a veces duda.
  // --------------------------------------------------------------------------
  botControls(p, dt) {
    const c = { move: 0, aim: null, stance: false, kAim: 0, fire: false, jump: false, dash: false, melee: false, fist: false };
    const bt = p.bot || (p.bot = { think: 0, wantX: p.x, fireCd: 0.6, flee: false, dashDir: 0 });
    bt.think -= dt; bt.fireCd -= dt;
    const W = CFG.W, half = CFG.PLAYER_W / 2, step = 0.05;
    // lo que hace dano: bolas, fuego, balones del jefe y minions
    const hz = [];
    for (const b of this.balls) hz.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: CFG.BALL_RADIUS[b.size], g: CFG.GRAVITY, bh: CFG.BALL_BOUNCE[b.size] });
    for (const f of this.fires) hz.push({ x: f.x, y: f.y, vx: f.vx, vy: f.vy, r: CFG.FIRE.RADIUS[f.size], g: CFG.GRAVITY, bh: 120 });
    for (const f of this.fballs) if (!f.flying && !(f.hold > 0)) hz.push({ x: f.x, y: f.y, vx: f.vx, vy: f.vy, r: f.r, g: 0, bh: 0 });
    for (const e of this.enemies) if (!e.dead) hz.push({ x: e.x, y: CFG.FLOOR - 30, vx: 0, vy: 0, r: 26, g: 0, bh: 0 });
    // segundos hasta que algo le daria si se quedase en x (Infinity: nada)
    const danger = (x, horizon) => {
      let first = Infinity;
      for (const h of hz) {
        let hx = h.x, hy = h.y, vx = h.vx, vy = h.vy;
        for (let t = 0; t <= horizon && t < first; t += step) {
          if (Math.abs(hx - x) < h.r + half + 8 && hy + h.r > CFG.FLOOR - CFG.PLAYER_H - 6) { first = t; break; }
          vy += h.g * step; hx += vx * step; hy += vy * step;
          if (hx < h.r) { hx = h.r; vx = Math.abs(vx); }
          if (hx > W - h.r) { hx = W - h.r; vx = -Math.abs(vx); }
          if (hy > CFG.FLOOR - h.r) { hy = CFG.FLOOR - h.r; vy = h.bh ? -Math.sqrt(2 * h.g * h.bh) : -Math.abs(vy); }
          if (hy < CFG.TOP + h.r) { hy = CFG.TOP + h.r; vy = Math.abs(vy); }
        }
      }
      return first;
    };
    const others = this.activePlayers().filter((q) => q !== p);
    const boss = this.boss && this.boss.state !== 'dead' && this.boss.state !== 'enter' ? this.bossEllipse() : null;

    if (bt.think <= 0) {
      bt.think = Phaser.Math.FloatBetween(0.08, 0.16);
      const here = danger(p.x, 1);
      let tx = null;
      const heart = p.hearts < CFG.LIVES && this.items.find((it) => it.landed && Math.abs(it.x - p.x) < 320);
      if (heart) tx = heart.x;
      else if (this.balls.length) {
        // la bola mas a mano, mejor si no es la que persigue el companero
        let best = null, bestCost = Infinity;
        for (const b of this.balls) {
          const near = others.reduce((m, q) => Math.min(m, Math.abs(q.x - b.x)), 999);
          const cost = Math.abs(b.x - p.x) + Math.max(0, 160 - near) * 1.2 - b.size * 25;
          if (cost < bestCost) { bestCost = cost; best = b; }
        }
        const r = CFG.BALL_RADIUS[best.size];
        // se adelanta a la bola, pero si viene baja se espera a un lado
        const ahead = best.x + best.vx * 0.45;
        tx = best.y > CFG.FLOOR - 150 ? ahead - Math.sign(best.vx || 1) * (r + 50) : ahead;
      } else if (boss) tx = boss.x + Phaser.Math.Between(-30, 30);
      // si algo le va a caer encima, al hueco mas seguro cercano
      bt.flee = here < 0.75;
      if (bt.flee) {
        let bestX = p.x, bestT = here;
        for (const d of [-220, -150, -90, -45, 45, 90, 150, 220]) {
          const x = Phaser.Math.Clamp(p.x + d, half, W - half);
          const t = danger(x, 1) - Math.abs(d) / CFG.PLAYER_SPEED * 0.6;
          if (t > bestT) { bestT = t; bestX = x; }
        }
        tx = bestX;
        // ya no da tiempo a andar: dash por debajo hacia el hueco
        if (here < 0.3 && p.dashCd <= 0 && !p.air && p.dashT < 0) { bt.dashDir = Math.sign(bestX - p.x) || (Math.random() < 0.5 ? -1 : 1); c.dash = true; }
      }
      bt.wantX = tx === null ? p.x : Phaser.Math.Clamp(tx, half, W - half);
    }
    const dx = bt.wantX - p.x;
    c.move = Math.abs(dx) > 10 ? Math.sign(dx) : 0;
    if (c.dash) c.move = bt.dashDir;

    // disparo vertical: el arpon sube a SHOT_SPEED; dispara si la bola estara encima entonces
    if (!p.shot && bt.fireCd <= 0 && !p.air && p.dashT < 0) {
      let go = false;
      for (const b of this.balls) {
        const t = Math.max(0, (CFG.FLOOR - b.y) / CFG.SHOT_SPEED);
        if (Math.abs(b.x + b.vx * t - p.x) < CFG.BALL_RADIUS[b.size] * 0.9) { go = true; break; }
      }
      if (!go && boss && Math.abs(boss.x - p.x) < boss.rx * 0.7) go = true;
      if (go && Math.random() < 0.85) { c.fire = true; c.move = 0; bt.fireCd = Phaser.Math.FloatBetween(0.2, 0.45); }
    }
    // cuerpo a cuerpo: bola baja o minion pegados, de cara a ellos
    if (p.slashT <= 0 && p.slashCd <= 0 && p.dashT < 0) {
      const close = this.balls.find((b) => Math.abs(b.x - p.x) < CFG.MELEE.REACH + CFG.BALL_RADIUS[b.size] && b.y > CFG.FLOOR - 70 - CFG.BALL_RADIUS[b.size])
        || this.enemies.find((e) => !e.dead && Math.abs(e.x - p.x) < CFG.MELEE.REACH + 10);
      if (close && Math.random() < 0.6) { p.face = Math.sign(close.x - p.x) || p.face; c.melee = true; }
    }
    return c;
  }

  // Distancia de un punto al segmento del arpon
  shotDist(px, py) {
    const s = this.shot;
    const t = Phaser.Math.Clamp((px - s.x0) * s.dx + (py - s.y0) * s.dy, 0, s.len);
    return Math.hypot(px - (s.x0 + s.dx * t), py - (s.y0 + s.dy * t));
  }

  // --------------------------------------------------------------------------
  // Bolas normales
  // --------------------------------------------------------------------------
  moveBall(b, dt) {
    const r = (b.radii || CFG.BALL_RADIUS)[b.size];
    b.vy += CFG.GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x - r < 0) { b.x = r; b.vx = Math.abs(b.vx); }
    if (b.x + r > CFG.W) { b.x = CFG.W - r; b.vx = -Math.abs(b.vx); }
    if (b.y - r < CFG.TOP) { b.y = CFG.TOP + r; b.vy = Math.abs(b.vy); }
    if (b.y + r > CFG.FLOOR) {
      b.y = CFG.FLOOR - r;
      // Cada tamano rebota a una altura parecida, pero con algo de azar en
      // la altura y en la velocidad lateral para que no sea previsible.
      const h = CFG.BALL_BOUNCE[b.size] * (1 + Phaser.Math.FloatBetween(-CFG.BOUNCE_H, CFG.BOUNCE_H));
      b.vy = -Math.sqrt(2 * CFG.GRAVITY * h);
      const base = b.base || Math.abs(b.vx);
      const dir = Math.sign(b.vx) || (Math.random() < 0.5 ? -1 : 1);
      b.vx = dir * base * Phaser.Math.FloatBetween(CFG.BOUNCE_VX[0], CFG.BOUNCE_VX[1]);
      return true;   // ha rebotado en el suelo
    }
    return false;
  }

  // Peso de una bola medido en "bolas grandes" = las mas grandes con las que
  // empieza la fase (valen 1; cada tamano menor vale la mitad)
  ballWeight(size) {
    return Math.pow(2, size - (this.refSize || 0));
  }

  // tamanos que hacen mitosis en esta fase (regla de la fase > regla del acto > general)
  mitosisSizes() {
    const M = CFG.MITOSIS;
    return this.rules.mitosisSizes || (M.SIZES_BY_ACT || {})[actOf(this.level)] || M.SIZES;
  }

  mitosisCap() {
    return CFG.MITOSIS.CAP + (this.level - 1) * CFG.MITOSIS.CAP_PER_LEVEL;
  }

  // Si esta bola puede dividirse ahora sin pasarse del tope
  canSplit(b) {
    const load = this.balls.reduce((acc, o) => acc + this.ballWeight(o.size), 0);
    return load + this.ballWeight(b.size) <= this.mitosisCap() + 1e-6;
  }

  updateBalls(dt) {
    const M = CFG.MITOSIS;
    // Turnos de mitosis: cuando una bola cumple su tiempo empieza a temblar solo si le toca.
    // Solo una bola puede estar "en turno" a la vez, entre una mitosis y la siguiente pasan
    // al menos GAP s, y si varias esperan va primero la de numero mas bajo. Las demas esperan
    // quietas justo antes del temblor.
    const EVERY = this.coop() ? CFG.COOP.MITOSIS_EVERY : M.EVERY;
    const startWobble = EVERY - M.WOBBLE;
    let turn = this.balls.find((b) => b.turn) || null;
    let next = null;
    for (const b of this.balls) {
      this.moveBall(b, dt);
      if (!this.mitosisSizes().includes(b.size)) { b.age = 0; continue; }
      b.age = (b.age || 0) + dt;
      if (b.turn || b.age < startWobble) continue;
      if (!this.canSplit(b)) { b.age = 0; continue; }
      b.age = startWobble;   // esperando turno
      if (!next || (b.seq || 0) < (next.seq || 0)) next = b;
    }
    if (!turn && next && this.levelT - this.lastMitosis >= (M.GAP || 0) - M.WOBBLE) {
      next.turn = true;
      turn = next;
    }
    if (turn && turn.age >= EVERY) {
      // mitosis: dos bolas del mismo tamano que se separan (la de la izquierda con numero mas bajo)
      const b = turn;
      const r = CFG.BALL_RADIUS[b.size];
      const speed = Math.max(Math.abs(b.vx), b.base || 0);
      this.balls.splice(this.balls.indexOf(b), 1);
      for (const dir of [-1, 1]) {
        this.balls.push({ x: Phaser.Math.Clamp(b.x + dir * r * 0.6, r, CFG.W - r), y: b.y, vx: dir * speed, vy: Math.min(b.vy, -160), size: b.size, base: b.base, age: 0, seq: ++this.seq });
      }
      this.lastMitosis = this.levelT;
      this.spark(b.x, b.y, CFG.BALL_COLOR[b.size], 8);
      Controls.rumble(80, 0.25, 0.1);
    }
  }

  popBall(ball) {
    this.balls.splice(this.balls.indexOf(ball), 1);
    this.addScore(CFG.BALL_POINTS[ball.size]);
    this.spark(ball.x, ball.y, CFG.BALL_COLOR[ball.size], 10);
    if (ball.size > 0) {
      const size = ball.size - 1;
      const speed = Math.abs(ball.vx);
      for (const dir of [-1, 1]) {
        this.balls.push({ x: ball.x + dir * CFG.BALL_RADIUS[size], y: ball.y, vx: dir * speed, vy: -220, size, base: ball.base || speed, age: 0, seq: ++this.seq });
      }
    }
    this.cheer(Phaser.Math.Between(1, 3));
    Sfx.play(this, 'sfx_pop', 0.8);
    if (Math.random() < CFG.HEART_DROP.CHANCE) this.dropHeart(ball.x, ball.y);
    // regla de fase: tras romper N bolas de un tamano cae una bola nueva desde arriba
    this.pops[ball.size]++;
    const db = this.rules.dropBall;
    if (db && !this.dropped && this.pops[db.afterPops.size] >= db.afterPops.count) {
      this.dropped = true;
      const r = CFG.BALL_RADIUS[db.size];
      const x = Phaser.Math.Between(140, CFG.W - 140);
      const dir = this.player.x < x ? -1 : 1;
      const speed = CFG.BALL_SPEED_X * Math.min(1 + 0.04 * (this.level - 1), 1.5);
      this.balls.push({ x, y: CFG.TOP + r + 2, vx: dir * speed, vy: 0, size: db.size, base: speed, age: 0, seq: ++this.seq });
      this.spark(x, CFG.TOP + r, CFG.BALL_COLOR[db.size], 14);
      this.cameras.main.shake(150, 0.004);
    }
  }

  // --------------------------------------------------------------------------
  // Bolas de fuego (no se rompen; se encogen y se apagan solas)
  // --------------------------------------------------------------------------
  spawnFire(x, y, vx) {
    const size = CFG.FIRE.SIZE;
    const spr = this.add.image(x, y, 'fireL0').setScale(2).setDepth(3);
    Sfx.play(this, 'sfx_fire', 0.9);
    this.fires.push({ x, y, vx, vy: 60, size, bounces: 0, spr, base: Math.abs(vx), radii: CFG.FIRE.RADIUS });
  }

  updateFires(dt, time) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if (this.moveBall(f, dt)) {
        f.bounces++;
        if (f.size > 0 && f.bounces >= CFG.FIRE.BOUNCES_BIG) {
          f.size--; f.bounces = 0;
          this.spark(f.x, f.y, 0xff9a1e, 6);
        } else if (f.size === 0 && f.bounces >= CFG.FIRE.BOUNCES_SMALL) {
          this.puff(f);
          this.fires.splice(i, 1);
          continue;
        }
      }
      const key = (f.size > 0 ? 'fireL' : 'fireS') + (Math.floor(time / 90 + i) % 3);
      f.spr.setTexture(key).setPosition(Math.round(f.x), Math.round(f.y));
      // estela de chispas
      if (Math.random() < dt * 14) this.particles.push({ x: f.x + Phaser.Math.Between(-4, 4), y: f.y, vx: -f.vx * 0.1, vy: -30, life: 0.35, max: 0.35, color: 0xff7a1a, size: 2 });
    }
  }

  puff(f) {
    this.spark(f.x, f.y, 0x6b5a5a, 8);
    f.spr.destroy();
  }

  clearFires() {
    for (const f of this.fires) f.spr.destroy();
    this.fires = [];
  }

  // --------------------------------------------------------------------------
  // Boss
  // --------------------------------------------------------------------------
  createBoss(kind) {
    if (!kind && actOf(this.level) === 2) { this.createHead(); return; }
    if (!kind && actOf(this.level) === 3) { this.createMouth(); return; }
    const B = kind === 'final' ? { ...CFG.BOSS, NAME: CFG.FINALE.NAME } : CFG.BOSS;
    const spr = this.add.image(CFG.W / 2, -120, 'boss0').setScale(B.SCALE).setDepth(4);
    const flames = [-1, 1].map((side) => this.add.image(0, 0, 'flame0')
      .setOrigin(side < 0 ? 1 : 0, 0.5)
      .setFlipX(side < 0)
      .setScale(0, B.SCALE)
      .setRotation(side * Phaser.Math.DegToRad(B.FLAME_ANGLE))
      .setDepth(6)
      .setVisible(false));
    this.boss = {
      kind: 'demon', cfg: B,
      spr, flames,
      x: CFG.W / 2, y: -120,
      hp: B.HP, max: B.HP,
      dir: Math.random() < 0.5 ? -1 : 1,
      state: 'enter', t: 0,
      spitT: 1.5, spat: false,
      slamT: Phaser.Math.FloatBetween(B.SLAM_MIN * 0.5, B.SLAM_MAX * 0.5),
      flash: 0, flameLen: 0, bob: 0,
    };
  }

  destroyBoss() {
    if (!this.boss) return;
    this.boss.spr.destroy();
    this.boss.flames.forEach((f) => f.destroy());
    this.boss = null;
    this.clearFballs();
    this.clearTraps();
  }

  bossFloorY() {
    // centro del sprite tal que las orejas quedan a FLAME_HEIGHT sobre el suelo
    // (la barbilla se mete por debajo del suelo, sin problema)
    const S = CFG.BOSS.SCALE;
    return CFG.FLOOR - CFG.BOSS.FLAME_HEIGHT - (33 - this.boss.spr.height / 2) * S;
  }

  updateBoss(dt, time) {
    if (this.boss.kind === 'head') { this.updateHead(dt, time); return; }
    if (this.boss.kind === 'mouth') { this.updateMouth(dt, time); return; }
    const b = this.boss;
    const B = CFG.BOSS;
    b.t += dt;
    if (b.flash > 0) b.flash -= dt;
    const rage = b.hp / b.max <= B.RAGE_AT;
    let frame = 0;
    let shake = 0;

    const drift = (k) => {
      b.x += b.dir * B.SPEED * k * dt;
      if (b.x < B.MARGIN) { b.x = B.MARGIN; b.dir = 1; }
      if (b.x > CFG.W - B.MARGIN) { b.x = CFG.W - B.MARGIN; b.dir = -1; }
    };
    // flota subiendo y bajando por la mitad superior (dos ondas: menos previsible)
    const hover = () => { b.bob += dt; return B.Y + Math.sin(b.bob * 0.9) * B.Y_AMP + Math.sin(b.bob * 2.3) * 10; };

    switch (b.state) {
      case 'enter':
        b.y = Phaser.Math.Linear(-120, B.Y, Phaser.Math.Easing.Cubic.Out(Math.min(b.t / 1.4, 1)));
        if (b.t >= 1.4) this.bossState('float');
        break;

      case 'float':
        drift(1);
        b.y = hover();
        b.spitT -= dt;
        if (rage) b.slamT -= dt;
        if (rage && b.slamT <= 0) this.bossState('warn');
        else if (b.spitT <= 0) this.bossState('spit');
        break;

      case 'spit': {
        drift(0.4);
        b.y = hover();
        const t = b.t;
        frame = t < 0.12 ? 1 : t < 0.26 ? 2 : t < 0.55 ? 3 : t < 0.68 ? 2 : t < 0.8 ? 1 : 0;
        if (t >= 0.3 && !b.spat) {
          b.spat = true;
          const mouth = this.bossMouth();
          const toward = this.player.x < b.x ? -1 : 1;
          const dir = Math.random() < 0.75 ? toward : -toward;
          this.spawnFire(mouth.x, mouth.y, dir * CFG.BALL_SPEED_X * Phaser.Math.FloatBetween(0.85, 1.15));
          this.spark(mouth.x, mouth.y, 0xffc23f, 8);
        }
        if (t >= 0.85) {
          b.spitT = Phaser.Math.FloatBetween(B.SPIT_MIN, B.SPIT_MAX) * (rage ? B.RAGE_SPIT_FACTOR : 1) / (this.coop() ? CFG.COOP.FIRE_RATE : 1);
          this.bossState('float');
        }
        break;
      }

      case 'warn':
        b.y = hover();
        shake = 2;
        frame = 1;
        if (b.t >= B.SLAM_WARN) { b.fromY = b.y; this.bossState('down'); }
        break;

      case 'down':
        b.y = Phaser.Math.Linear(b.fromY, this.bossFloorY(), Phaser.Math.Easing.Quadratic.In(Math.min(b.t / B.SLAM_DOWN, 1)));
        frame = 2;
        if (b.t >= B.SLAM_DOWN) {
          this.cameras.main.shake(220, 0.012);
          const r = CFG.RUMBLE_SLAM;
          Controls.rumble(r.ms, r.weak, r.strong);
          for (let i = 0; i < 14; i++) this.particles.push({ x: b.x + Phaser.Math.Between(-60, 60), y: CFG.FLOOR - 2, vx: Phaser.Math.Between(-160, 160), vy: Phaser.Math.Between(-160, -40), life: 0.5, max: 0.5, color: 0x8a7f74, size: 3 });
          this.bossState('flame');
        }
        break;

      case 'flame':
        b.y = this.bossFloorY();
        frame = 3;
        shake = 1;
        // las llamaradas crecen rapido, se mantienen y se recogen al final
        b.flameLen = Math.min(b.t / 0.15, 1, (B.FLAME_TIME - b.t) / 0.15);
        if (b.t >= B.FLAME_TIME) {
          b.flameLen = 0;
          b.fromY = b.y;
          this.bossState('up');
        }
        break;

      case 'up':
        b.y = Phaser.Math.Linear(b.fromY, B.Y, Phaser.Math.Easing.Quadratic.InOut(Math.min(b.t / B.SLAM_UP, 1)));
        if (b.t >= B.SLAM_UP) {
          b.bob = 0;
          b.slamT = Phaser.Math.FloatBetween(B.SLAM_MIN, B.SLAM_MAX);
          b.spitT = Math.min(b.spitT, 1);
          this.bossState('float');
        }
        break;

      case 'dead':
        frame = 2;
        shake = 3;
        b.flameLen = 0;
        if (Math.random() < dt * 18) {
          const ex = b.x + Phaser.Math.Between(-60, 60);
          const ey = b.y + Phaser.Math.Between(-70, 70);
          this.spark(ex, ey, Phaser.Utils.Array.GetRandom([0xffd23f, 0xff7a1a, 0xffffff, 0xee4266]), 12);
        }
        b.spr.setAlpha(Math.max(0, 1 - b.t / 1.8));
        b.y += 20 * dt;
        if (b.t >= 1.8) {
          this.destroyBoss();
          if (CFG.DEMO_END_AFTER_BOSS && actOf(this.level) >= CFG.DEMO_LAST_ACT) this.endDemo(B.POINTS_KILL);
          else this.levelCleared(B.POINTS_KILL);
          return;
        }
        break;
    }

    // dibujo
    const sx = shake ? Phaser.Math.Between(-shake, shake) : 0;
    const furious = b.hp / b.max <= B.RAGE_AT && b.state !== 'dead';
    const tex = frame === 3 ? 'boss3' : furious ? 'boss_rage' : 'boss' + frame;
    b.spr.setTexture(tex).setPosition(Math.round(b.x + sx), Math.round(b.y));
    if (b.flash > 0 || (b.state === 'dead' && Math.floor(time / 60) % 2)) b.spr.setTintFill(0xffffff);
    else if (b.state === 'warn' && Math.floor(time / 70) % 2) b.spr.setTint(0xffa060);
    else b.spr.clearTint();

    const fkey = 'flame' + (Math.floor(time / 70) % 4);
    b.flames.forEach((f, i) => {
      const side = i ? 1 : -1;
      const ear = this.bossEar(side);
      f.setVisible(b.flameLen > 0).setTexture(fkey).setPosition(Math.round(ear.x), Math.round(ear.y)).setScale(B.SCALE * b.flameLen, B.SCALE);
    });
  }

  // --------------------------------------------------------------------------
  // Boss del acto 2: la cabeza (b.y = barbilla, b.x = centro)
  // --------------------------------------------------------------------------
  createHead() {
    const B = CFG.BOSS2;
    const spr = this.add.image(CFG.W / 2, -40, 'boss2_j0').setOrigin(0.5, 124 / 128).setScale(B.SCALE).setDepth(4);
    this.boss = {
      kind: 'head', cfg: B, spr, flames: [],
      x: CFG.W / 2, y: -40, vx: 0, vy: 0,
      hp: B.HP, max: B.HP,
      dir: Math.random() < 0.5 ? -1 : 1,
      state: 'enter', t: 0, spat: false,
      flash: 0, flameLen: 0, frame: 'j0',
      jumps: 0, breeds: 0, pending: 0, spawned: 0,
      tx: CFG.W / 2, ty: B.Y, retarget: 0,
    };
  }

  headFloorY() { return CFG.FLOOR + 3; }

  headEllipse() {
    const b = this.boss, S = b.cfg.SCALE;
    const d = b.cfg.DIMS[b.frame] || [80, 92];
    return { x: b.x, y: b.y - d[1] * S / 2, rx: d[0] * S * 0.43, ry: d[1] * S * 0.46 };
  }

  // salto pesado: alto y con poco recorrido, apuntando a donde esta el jugador
  headLaunch(vy) {
    const b = this.boss, B = b.cfg;
    const fy = this.headFloorY();
    // tiempo hasta volver al suelo desde la altura actual
    const T = (-vy + Math.sqrt(vy * vy + 2 * B.GRAVITY * Math.max(0, fy - b.y))) / B.GRAVITY;
    const dx = Phaser.Math.Clamp(this.player.x - b.x, -B.JUMP_DX, B.JUMP_DX);
    b.vy = vy;
    b.vx = dx / Math.max(T, 0.2);
    this.bossState('air');
  }

  headBreedable() {
    const st = this.boss.state;
    return st === 'dart' || st === 'seek' || st === 'flutter' || st === 'rest';
  }

  updateHead(dt, time) {
    const b = this.boss, B = b.cfg;
    b.t += dt;
    if (b.flash > 0) b.flash -= dt;
    const fy = this.headFloorY();
    const xmin = B.MARGIN, xmax = CFG.W - B.MARGIN;
    let frame = 'j0';
    let shake = 0;
    if (b.pending > 0 && this.headBreedable() && this.state === 'play') { b.pending--; b.spawned = 0; this.bossState('breed'); }

    switch (b.state) {
      case 'enter':
        b.y = Phaser.Math.Linear(-40, B.Y, Phaser.Math.Easing.Cubic.Out(Math.min(b.t / 1.3, 1)));
        frame = 'j3';
        if (b.t >= 1.3) this.bossState('dart');
        break;

      case 'dart':
        // vuela muy rapido de un lado a otro, arriba
        b.x += b.dir * B.DART_SPEED * dt;
        if (b.x < xmin) { b.x = xmin; b.dir = 1; }
        if (b.x > xmax) { b.x = xmax; b.dir = -1; }
        b.y = B.Y + Math.sin(b.t * 11) * 10;
        frame = 'j3';
        if (b.t >= B.DART_TIME) this.bossState('seek');
        break;

      case 'seek': {
        // flota levemente buscando donde empezar (se acerca al jugador)
        const k = Math.min(1, dt * 1.8);
        b.x += (Phaser.Math.Clamp(this.player.x, xmin, xmax) - b.x) * k;
        b.y += (B.Y - b.y) * k + Math.sin(b.t * 5) * 0.6;
        frame = 'j0';
        if (b.t >= (b.seekTime || B.SEEK_TIME)) { b.seekTime = 0; b.jumps = B.JUMPS; this.headLaunch(-220); }
        break;
      }

      case 'squash':
        b.y = fy;
        frame = 'j1';
        if (b.t >= B.SQUASH_TIME) {
          if (b.jumps > 0) this.headLaunch(-Math.sqrt(2 * B.GRAVITY * B.JUMP_HEIGHT));
          else { b.fromY = fy; this.bossState('rise'); }
        }
        break;

      case 'air':
        b.vy += B.GRAVITY * dt;
        b.x = Phaser.Math.Clamp(b.x + b.vx * dt, xmin - 30, xmax + 30);
        b.y += b.vy * dt;
        frame = b.vy < -260 ? 'j2' : b.vy < 260 ? 'j3' : 'j4';
        if (b.y >= fy) {
          // impacto: se queda aplastado, tiembla toda la pantalla y vibra fuerte
          b.y = fy; b.vy = 0; b.vx = 0;
          b.jumps--;
          this.cameras.main.shake(320, 0.02);
          const r = CFG.RUMBLE_STOMP;
          Controls.rumble(r.ms, r.weak, r.strong);
          Sfx.play(this, 'sfx_hurt', 0.5);
          for (let i = 0; i < 18; i++) this.particles.push({ x: b.x + Phaser.Math.Between(-80, 80), y: CFG.FLOOR - 2, vx: Phaser.Math.Between(-220, 220), vy: Phaser.Math.Between(-220, -50), life: 0.55, max: 0.55, color: Phaser.Utils.Array.GetRandom([0x8a7f74, 0x6b625a, 0xa39a90]), size: Phaser.Math.Between(3, 5) });
          this.bossState('impact');
        }
        break;

      case 'impact':
        b.y = fy;
        frame = 'j5';
        if (b.t >= B.IMPACT_HOLD) this.bossState('squash');
        break;

      case 'rise':
        b.y = Phaser.Math.Linear(b.fromY, B.Y, Phaser.Math.Easing.Quadratic.Out(Math.min(b.t / 0.55, 1)));
        frame = b.t < 0.35 ? 'j2' : 'j3';
        if (b.t >= 0.55) { b.retarget = 0; this.bossState('flutter'); }
        break;

      case 'flutter': {
        // revolotea nervioso: cambia de rumbo cada poco, dificil de acertar
        b.retarget -= dt;
        if (b.retarget <= 0) {
          b.tx = Phaser.Math.Between(xmin, xmax);
          b.ty = B.Y + Phaser.Math.Between(-15, 60);
          b.retarget = Phaser.Math.FloatBetween(0.18, 0.38);
        }
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        if (d > 4) { const v = Math.min(d, B.FLUTTER_SPEED * dt); b.x += dx / d * v; b.y += dy / d * v; }
        frame = Math.floor(time / 90) % 2 ? 'j3' : 'j0';
        shake = 2;
        if (b.t >= B.FLUTTER_TIME) this.bossState('rest');
        break;
      }

      case 'rest':
        // flota casi quieto: el momento de darle
        b.y += (B.Y + 40 - b.y) * Math.min(1, dt * 3);
        b.y += Math.sin(b.t * 2.2) * 0.4;
        frame = 'j0';
        if (b.t >= B.REST_TIME) { b.seekTime = B.SEEK_TIME * 0.5; this.bossState('seek'); }
        break;

      case 'breed': {
        // aprieta la cara, bizco y sudando... y brotan minions como de una fuente
        const t = b.t;
        frame = t < 0.15 ? 'p0' : t < 0.5 ? 'p1' : t < 1.8 ? (Math.floor(t / 0.08) % 2 ? 'p3' : 'p2') : 'p4';
        if (t >= 0.5 && t < 1.8) {
          shake = 2;
          if (Math.random() < dt * 14) {
            const side = Math.random() < 0.5 ? -1 : 1;
            this.particles.push({ x: b.x + side * Phaser.Math.Between(40, 70), y: b.y - Phaser.Math.Between(90, 150), vx: side * Phaser.Math.Between(60, 160), vy: Phaser.Math.Between(-160, -40), life: 0.6, max: 0.6, color: Phaser.Utils.Array.GetRandom([0x9ad8ff, 0xd8f2ff]), size: 3 });
          }
        }
        const nMin = B.BREED_MINIONS + (this.coop() ? CFG.COOP.BREED_EXTRA : 0);
        const due = t < 0.85 ? 0 : Math.min(nMin, 1 + Math.floor((t - 0.85) / (0.68 / nMin)));
        while (b.spawned < due) {
          b.spawned++;
          this.spawnMinionFrom(b.x, b.y - 92 * B.SCALE * 0.9, this.coop() ? { i: b.spawned - 1, n: nMin } : null);
          this.spark(b.x, b.y - 92 * B.SCALE * 0.9, 0xf6f1e4, 8);
          Controls.rumble(80, 0.4, 0.2);
        }
        if (t >= 2.2) { b.seekTime = B.SEEK_TIME * 0.6; this.bossState('seek'); }
        break;
      }

      case 'dead':
        frame = 'p2';
        shake = 3;
        if (Math.random() < dt * 18) {
          this.spark(b.x + Phaser.Math.Between(-60, 60), b.y - Phaser.Math.Between(20, 160), Phaser.Utils.Array.GetRandom([0xffd23f, 0xff7a1a, 0xffffff, 0xee4266]), 12);
        }
        b.spr.setAlpha(Math.max(0, 1 - b.t / 1.8));
        b.y += 25 * dt;
        if (b.t >= 1.8) {
          this.destroyBoss();
          this.clearEnemies();
          if (CFG.DEMO_END_AFTER_BOSS && actOf(this.level) >= CFG.DEMO_LAST_ACT) this.endDemo(B.POINTS_KILL);
          else this.levelCleared(B.POINTS_KILL);
          return;
        }
        break;
    }

    b.frame = frame;
    const sx = shake ? Phaser.Math.Between(-shake, shake) : 0;
    b.spr.setTexture('boss2_' + frame).setPosition(Math.round(b.x + sx), Math.round(b.y));
    if (b.flash > 0 || (b.state === 'dead' && Math.floor(time / 60) % 2)) b.spr.setTintFill(0xffffff);
    else b.spr.clearTint();
  }

  // --------------------------------------------------------------------------
  // Boss del acto 3: la cabeza que vomita balones (b.y = barbilla, b.x = centro)
  // --------------------------------------------------------------------------
  createMouth() {
    const B = CFG.BOSS3;
    const spr = this.add.image(CFG.W / 2, -60, 'boss3_a0').setOrigin(0.5, 93 / 96).setScale(B.SCALE).setDepth(4);
    this.boss = {
      kind: 'mouth', cfg: B, spr, flames: [],
      x: CFG.W / 2, y: -60, hp: B.HP, max: B.HP,
      state: 'enter', t: 0, flash: 0, flameLen: 0, frame: 'a0',
      tx: CFG.W / 2, ty: B.Y_MIN, moveFor: 1.2, hurtT: 0, spat: false,
    };
    this.fballs = [];
  }

  mouthEllipse() {
    const b = this.boss, S = b.cfg.SCALE;
    return { x: b.x, y: b.y - 46 * S, rx: 33 * S * 0.92, ry: 46 * S * 0.92 };
  }

  mouthPoint() {
    const b = this.boss;
    return { x: b.x, y: b.y - 22 * b.cfg.SCALE };
  }

  updateMouth(dt, time) {
    const b = this.boss, B = b.cfg;
    b.t += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.hurtT > 0) b.hurtT -= dt;
    const xmin = B.MARGIN, xmax = CFG.W - B.MARGIN;
    let frame = Math.floor(time / 2600) % 5 === 0 && time % 2600 < 140 ? 'a1' : 'a0';   // parpadea de vez en cuando

    switch (b.state) {
      case 'enter':
        b.y = Phaser.Math.Linear(-60, B.Y_MIN + 20, Phaser.Math.Easing.Cubic.Out(Math.min(b.t / 1.2, 1)));
        if (b.t >= 1.2) { b.moveFor = 0.8; this.bossState('move'); }
        break;

      case 'move': {
        // vuela rapido de un punto a otro de la mitad de arriba
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        if (d < 8) {
          b.tx = Phaser.Math.Between(xmin, xmax);
          b.ty = Phaser.Math.Between(B.Y_MIN, B.Y_MAX);
        } else {
          const v = Math.min(d, B.MOVE_SPEED * dt * Math.min(1, d / 60 + 0.35));
          b.x += dx / d * v; b.y += dy / d * v;
        }
        if (b.t >= b.moveFor && this.state === 'play') {
          const T = B.TRAPS, frac = b.hp / b.max;
          const chance = T.CHANCE[0] + (T.CHANCE[1] - T.CHANCE[0]) * (1 - frac);
          b.item = Math.random() < chance || this.fballs.length >= (this.coop() ? Math.round(B.MAX_BALLS * CFG.COOP.FBALL_RATE) : B.MAX_BALLS) ? Phaser.Utils.Array.GetRandom(T.KINDS) : 'ball';
          if ((b.item === 'beam' || b.item === 'radio') && this.traps.some((o) => o.type === b.item)) b.item = 'bomb';   // una viga / un radiocasete cada vez
          b.dur = B.VOMIT.slice();
          if (b.item === 'beam') b.dur[4] = T.BEAM.OUT + 0.15;   // tragasables: la viga sale despacio
          b.spat = false; this.bossState('vomit');
        }
        break;
      }

      case 'vomit': {
        // se para, se le llenan los carrillos y suelta el balon como una bola de pelo
        const D = b.dur || B.VOMIT;
        let acc = 0, i = 0;
        while (i < D.length - 1 && b.t >= acc + D[i]) { acc += D[i]; i++; }
        frame = 'v' + i;
        if ((i === 3 || i === 4) && b.item !== 'beam') b.x += Phaser.Math.Between(-1, 1);
        if (b.item === 'beam' && i === 4 && !b.spat) { b.spat = true; this.spawnTrap('beam'); }
        if (i === 5 && !b.spat) { b.spat = true; if (b.item === 'ball' || !b.item) this.spawnFball(); else this.spawnTrap(b.item); }
        const total = D.reduce((a, c) => a + c, 0);
        if (b.t >= total) { b.moveFor = Phaser.Math.FloatBetween(B.MOVE_TIME[0], B.MOVE_TIME[1]) / (this.coop() ? CFG.COOP.FBALL_RATE : 1); this.bossState('move'); }
        break;
      }

      case 'dead':
        frame = 'a2';
        if (Math.random() < dt * 18) {
          this.spark(b.x + Phaser.Math.Between(-60, 60), b.y - Phaser.Math.Between(20, 150), Phaser.Utils.Array.GetRandom([0xffd23f, 0xff7a1a, 0xffffff, 0xee4266]), 12);
        }
        b.spr.setAlpha(Math.max(0, 1 - b.t / 1.8));
        b.y += 25 * dt;
        if (b.t >= 1.8) {
          this.destroyBoss();
          if (CFG.FINALE && actOf(this.level) === CFG.FINALE.ACT && !this.finaleDone) { this.startFinale(); return; }   // ¡sorpresa!
          if (CFG.DEMO_END_AFTER_BOSS && actOf(this.level) >= CFG.DEMO_LAST_ACT) this.endDemo(B.POINTS_KILL);
          else this.levelCleared(B.POINTS_KILL);
          return;
        }
        break;
    }
    if (b.hurtT > 0 && b.state !== 'vomit' && b.state !== 'dead') frame = 'a2';

    b.frame = frame;
    b.spr.setTexture('boss3_' + frame).setPosition(Math.round(b.x), Math.round(b.y));
    if (b.flash > 0 || (b.state === 'dead' && Math.floor(time / 60) % 2)) b.spr.setTintFill(0xffffff);
    else b.spr.clearTint();
  }

  // balon recien vomitado: sale hacia el jugador (mas o menos) y rebota por toda la pantalla
  spawnFball() {
    const B = CFG.BOSS3, m = this.mouthPoint();
    let ang = Math.atan2(CFG.FLOOR - 30 - m.y, this.player.x - m.x) + Phaser.Math.FloatBetween(-0.45, 0.45);
    if (Math.abs(Math.cos(ang)) < 0.25) ang += 0.4 * (Math.random() < 0.5 ? -1 : 1);   // que no salga vertical
    const spr = this.add.image(m.x, m.y, 'fball4').setScale(B.BALL_SCALE).setDepth(4.6);
    this.fballs.push({ x: m.x, y: m.y, vx: Math.cos(ang) * B.BALL_SPEED, vy: Math.sin(ang) * B.BALL_SPEED, r: B.BALL_R, spr, age: 0, back: 0, rot: 0 });
    for (let k = 0; k < 6; k++) this.particles.push({ x: m.x, y: m.y, vx: Phaser.Math.Between(-90, 90), vy: Phaser.Math.Between(-40, 120), life: 0.5, max: 0.5, color: 0xd8f2ff, size: 3 });
    Sfx.play(this, 'sfx_pop', 0.4);
  }

  updateFballs(dt, time) {
    const B = CFG.BOSS3;
    const top = 4, floor = CFG.FLOOR;
    const keep = this.player;
    const boxes = this.activePlayers().map((q) => { this.player = q; return { q, fbx: this.fistBox(), sbx: this.slashBox() }; });
    this.player = keep;
    for (let i = this.fballs.length - 1; i >= 0; i--) {
      const f = this.fballs[i];
      f.age += dt;
      if (f.flashT > 0) f.flashT -= dt;
      if (f.hold > 0) {
        // congelado tras un golpe: si no le das otra vez, sale disparado
        f.hold -= dt;
        if (f.hold <= 0) this.launchFball(f);
      } else {
        f.x += f.vx * dt; f.y += f.vy * dt;
      }
      if (f.flying && f.home && this.boss && this.boss.state !== 'dead') {
        // persigue un poco al boss mientras lo tenga delante (nunca da la vuelta)
        const e = this.bossEllipse();
        if (Math.sign(e.x - f.x) === Math.sign(f.vx)) {
          const want = Math.atan2(e.y - f.y, e.x - f.x), cur = Math.atan2(f.vy, f.vx);
          const na = cur + Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - cur), -CFG.JUGGLE.HOMING * dt, CFG.JUGGLE.HOMING * dt);
          const sp = Math.hypot(f.vx, f.vy);
          f.vx = Math.cos(na) * sp; f.vy = Math.sin(na) * sp;
        } else f.home = false;
      }
      if (f.flying) {
        // golpeado: va recto y se pierde fuera de la pantalla
        if (f.x < -60 || f.x > CFG.W + 60 || f.y < -60 || f.y > floor + 60) { f.spr.destroy(); this.fballs.splice(i, 1); continue; }
      } else {
        // rebota en paredes, techo y suelo
        if (f.x < f.r) { f.x = f.r; f.vx = Math.abs(f.vx); }
        if (f.x > CFG.W - f.r) { f.x = CFG.W - f.r; f.vx = -Math.abs(f.vx); }
        if (f.y < top + f.r) { f.y = top + f.r; f.vy = Math.abs(f.vy); }
        if (f.y > floor - f.r) { f.y = floor - f.r; f.vy = -Math.abs(f.vy); }
        // navajazo: lo revienta
        if (boxes.some(({ sbx }) => sbx && f.x + f.r > sbx.lo && f.x - f.r < sbx.hi && f.y + f.r > sbx.top && f.y - f.r < sbx.bot)) { this.popFball(f); continue; }
      }
      // punetazo / patada: lo congela en el aire (malabares); la patada final lo lanza
      const hb = boxes.find(({ q, fbx }) => fbx && !f.flying && !q.fistHits.has(f) && f.x + f.r > fbx.lo && f.x - f.r < fbx.hi && f.y + f.r > fbx.top && f.y - f.r < fbx.bot);
      if (hb) {
        const fbx = hb.fbx, p = hb.q;
        p.fistHits.add(f);
        f.hits = (f.hits || 0) + 1;
        f.hold = CFG.JUGGLE.HOLD;
        f.dir = fbx.dir;
        f.flashT = 0.12;
        f.x += fbx.dir * 4;
        this.chainHit(f);
        this.cameras.main.shake(70, 0.004 + 0.002 * Math.min(f.hits, 5));
        Controls.rumble(70, 0.35, 0.3);
        this.spark(f.x - fbx.dir * f.r * 0.6, f.y, 0xffffff, 8);
        Sfx.play(this, 'sfx_pop', 0.35);
        if (fbx.finisher) this.launchFball(f);
      }
      if (f.flying) {
        // revienta las bolas de colores que pille por el camino (varias)
        for (const bl of this.balls.slice()) {
          const r = CFG.BALL_RADIUS[bl.size] + f.r * 0.8;
          if ((bl.x - f.x) ** 2 + (bl.y - f.y) ** 2 < r * r) this.popBall(bl);
        }
        // y si le da al boss le quita un 10%
        const b = this.boss;
        if (b && b.state !== 'dead' && b.state !== 'enter' && this.bossEllipse) {
          const e = this.bossEllipse();
          if (((f.x - e.x) / (e.rx + f.r)) ** 2 + ((f.y - e.y) / (e.ry + f.r)) ** 2 < 1) {
            this.popFball(f);
            this.cameras.main.shake(160, 0.012);
            this.hitBoss(B.DEFLECT_DMG);
            continue;
          }
        }
      }
      if (!(f.hold > 0)) f.rot += dt * (f.vx > 0 ? 1 : -1) * 10;
      const fr = f.age < 0.45 ? 4 : ((Math.floor(f.rot) % 4) + 4) % 4;
      f.spr.setTexture('fball' + fr).setPosition(Math.round(f.x), Math.round(f.y));
      if (f.flashT > 0) f.spr.setTintFill(0xffffff);
      else if (f.flying || f.hold > 0) f.spr.setTint(0xfff2a8); else f.spr.clearTint();
      if (f === this.chain.ball) this.chainText.setPosition(f.x + f.r + 4, f.y - f.r + 6);
    }
  }

  // sale disparado en la direccion del golpe (mas rapido cuantos mas golpes lleva). Se
  // desvia un poco hacia el boss o hacia una bola si estan DELANTE; si no, se pierde.
  launchFball(f) {
    const B = CFG.BOSS3, J = CFG.JUGGLE;
    const dir = f.dir || 1;
    const base = dir > 0 ? J.UP : Math.PI - J.UP;
    let ang = base, best = J.AIM_MAX;
    const targets = [];
    const b = this.boss;
    f.home = false;
    if (b && b.state !== 'dead') {
      const e = this.bossEllipse();
      const a = Math.atan2(e.y - f.y, e.x - f.x);
      const fromH = Math.abs(Phaser.Math.Angle.Wrap(a - (dir > 0 ? 0 : Math.PI)));
      // el balon esta entre el jugador y el boss y no hace falta mandarlo casi vertical: va a por el
      if (Math.sign(e.x - f.x) === dir && fromH <= J.BOSS_MAX_ANGLE) { ang = a; best = -1; f.home = true; }
    }
    if (best >= 0) for (const bl of this.balls) targets.push({ x: bl.x, y: bl.y });
    for (const t of targets) {
      if (Math.sign(t.x - f.x) !== dir) continue;          // solo lo que esta delante
      const a = Math.atan2(t.y - f.y, t.x - f.x);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(a - base));
      if (diff < best) { best = diff; ang = a; }
    }
    const sp = B.BALL_SPEED * (J.LAUNCH_BASE + J.LAUNCH_PER_HIT * Math.max(0, (f.hits || 1) - 1));
    f.vx = Math.cos(ang) * sp; f.vy = Math.sin(ang) * sp;
    f.hold = 0;
    f.flying = true;
    f.hits = 0;
    this.cameras.main.shake(110, 0.008);
    Controls.rumble(110, 0.6, 0.5);
    Sfx.play(this, 'sfx_pop', 0.6);
  }

  // --------------------------------------------------------------------------
  // Trampas del Vomitabalones: bomba TLU, viga "Lamas" y radiocasete
  // --------------------------------------------------------------------------
  spawnTrap(type) {
    const T = CFG.BOSS3.TRAPS, m = this.mouthPoint();
    const dir = this.player.x < m.x ? -1 : 1;
    if (type === 'bomb') {
      const spr = this.add.image(m.x, m.y, 'bombf0').setScale(T.BOMB.SCALE).setOrigin(0.5, 68.5 / 79).setDepth(4.6);
      this.traps.push({ type, spr, x: m.x, y: m.y + 20, vx: dir * Phaser.Math.Between(0, 40), vy: 40, t: 0, w: 24 * T.BOMB.SCALE, h: 26 * T.BOMB.SCALE, ground: false, sq: 0 });
    } else if (type === 'radio') {
      const spr = this.add.image(m.x, m.y, 'radiof0').setScale(T.RADIO.SCALE).setOrigin(0.5, 77 / 83).setDepth(4.6);
      this.traps.push({ type, spr, x: m.x, y: m.y + 20, vx: dir * Phaser.Math.Between(40, 160), vy: -Phaser.Math.Between(80, 200), t: 0, w: 72 * T.RADIO.SCALE, h: 42 * T.RADIO.SCALE, ground: false, waves: 0, waveT: 0.35, pulse: 9 });
    } else if (type === 'beam') {
      // sale de la boca como un tragasables; la base (punta de abajo) es el pivote
      const spr = this.add.image(m.x, m.y, 'beam').setScale(T.BEAM.SCALE).setOrigin(0, 0.5).setAngle(-90).setDepth(4.55);
      // volcara hacia el lado del jugador; si es a la izquierda sale ya invertida para que el
      // letrero se lea bien cuando quede tumbada
      const bdir = this.player.x < m.x ? -1 : 1;
      spr.setFlip(bdir < 0, bdir < 0);
      this.traps.push({ type, spr, x: m.x, y: m.y, len: 0, state: 'out', t: 0, vy: 0, ang: -90, dir: bdir, w: 28, h: 0 });
    }
    Sfx.play(this, 'sfx_pop', 0.4);
  }

  updateTraps(dt, time) {
    const T = CFG.BOSS3.TRAPS, p = this.player;
    const g = this.trapG;
    g.clear();
    const keep = this.player;
    const boxes = this.activePlayers().map((q) => { this.player = q; return { fbx: this.fistBox(), sbx: this.slashBox() }; });
    this.player = keep;
    const hurt = (q) => { this.player = q; if (q.inv <= 0 && this.state === 'play') this.hitPlayer(); this.player = keep; };
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const o = this.traps[i];
      o.t += dt;
      if (o.dead) { this.traps.splice(i, 1); continue; }

      if (o.type === 'bomb' || o.type === 'radio') {
        const C = o.type === 'bomb' ? T.BOMB : T.RADIO;
        // cae, rebota un poco y se queda en el suelo
        if (!o.ground || o.vy !== 0) {
          o.vy += C.GRAVITY * dt;
          o.x += o.vx * dt; o.y += o.vy * dt;
          if (o.x < o.w / 2) { o.x = o.w / 2; o.vx = Math.abs(o.vx); }
          if (o.x > CFG.W - o.w / 2) { o.x = CFG.W - o.w / 2; o.vx = -Math.abs(o.vx); }
          if (o.y >= CFG.FLOOR) {
            o.y = CFG.FLOOR;
            const bounce = o.type === 'bomb' ? C.BOUNCE : 0.35;
            if (Math.abs(o.vy) > 140) {
              o.vy = -o.vy * bounce; o.vx *= 0.5;
              if (o.type === 'bomb') { o.sq = 0.09; this.cameras.main.shake(70, 0.004); Sfx.play(this, 'sfx_hurt', 0.18); }   // golpe de metal pesado
            } else { o.vy = 0; o.vx = 0; o.ground = true; }
          }
        }
        // golpearla con la navaja o los punos
        const hit = boxes.some(({ fbx, sbx }) => { const box = fbx || sbx; return box && o.x + o.w / 2 > box.lo && o.x - o.w / 2 < box.hi && o.y > box.top && o.y - o.h < box.bot; });
        if (o.type === 'bomb') {
          if (hit) { this.explodeBomb(o); continue; }   // ¡trampa! te explota en la cara
          // la chispa baja por la mecha y al final se infla como un globo (ojo de pez) y explota
          const burn = C.FUSE - C.SWELL;
          const key = o.t < burn ? 'bombf' + Math.min(3, Math.floor(o.t / burn * 4)) : 'bombs' + Math.min(2, Math.floor((o.t - burn) / C.SWELL * 3));
          o.spr.setTexture(key).setPosition(Math.round(o.x), Math.round(o.y));
          if (o.sq > 0) o.sq -= dt;
          const q = Math.max(0, o.sq) / 0.09;   // aplastamiento al rebotar
          o.spr.setScale(C.SCALE * (1 + 0.14 * q), C.SCALE * (1 - 0.16 * q));
          if (o.t >= C.FUSE) { this.explodeBomb(o); continue; }
        } else {
          if (o.ground) {
            // al caer se pone a sonar (la musica baja mientras tanto)
            if (!o.played) {
              o.played = true;
              o.snd = this.sound.add('sfx_radio', { volume: Volume.sfxLevel() });
              o.snd.play();
              o.playT = 0;
              if (Music.current) Music.current.setVolume(Volume.musicLevel() * C.DUCK);
            }
            o.playT += dt;
            if (o.playT >= C.PLAY) this.stopRadio(o);   // se acaba la cancion: la musica vuelve
            // suelta ondas sonicas a ras de suelo hacia los dos lados
            o.waveT -= dt;
            if (o.waveT <= 0 && o.playT < C.PLAY - 0.5) {
              o.waves++; o.waveT = C.EVERY; o.pulse = 0;
              (o.wl = o.wl || []).push({ x: o.x, d: -1 }, { x: o.x, d: 1 });
              this.cameras.main.shake(60, 0.003);
              Sfx.play(this, 'sfx_pop', 0.3);
            }
            // los conos de los altavoces vibran y se salen con cada onda
            o.pulse += dt;
            const fr = o.pulse < 0.09 ? 2 : o.pulse < 0.18 ? 3 : o.pulse < 0.3 ? 4 : (o.waveT < 0.1 && o.playT < C.PLAY - 0.5 ? 1 : 0);
            o.spr.setTexture('radiof' + fr);
          }
          o.spr.setPosition(Math.round(o.x), Math.round(o.y));
          for (const w of o.wl || []) {
            w.x += w.d * C.SPEED * dt;
            // ondas azules: tres arcos
            for (let k = 0; k < 3; k++) {
              const r = 10 + k * 9;
              g.lineStyle(3, k === 0 ? 0xbfe8ff : 0x3aa0ff, 1 - k * 0.25);
              const fx = w.x - w.d * k * 7;          // borde delantero del arco
              g.beginPath();
              if (w.d > 0) g.arc(fx - r, CFG.FLOOR, r, -1.25, 0, false);
              else g.arc(fx + r, CFG.FLOOR, r, Math.PI, Math.PI + 1.25, false);
              g.strokePath();
            }
            for (const q of this.activePlayers()) if (Math.abs(w.x - q.x) < 18 && q.h < C.WAVE_H) hurt(q);
          }
          if (o.wl) o.wl = o.wl.filter((w) => w.x > -40 && w.x < CFG.W + 40);
          if (o.playT >= C.PLAY && (!o.wl || !o.wl.length)) { this.breakTrap(o, true); continue; }
        }
      } else if (o.type === 'beam') {
        const C = T.BEAM, S = C.SCALE;
        const fullLen = C.LEN;
        if (o.state === 'out') {
          // asoma de la boca y se alarga hacia abajo
          const m = this.boss ? this.mouthPoint() : { x: o.x, y: o.y - o.len };
          o.len = Math.min(fullLen, fullLen * (o.t / C.OUT));
          o.x = m.x; o.y = m.y + o.len;
          if (o.t >= C.OUT) { o.state = 'fall'; o.t = 0; o.vy = 0; }
        } else if (o.state === 'fall') {
          o.vy += C.GRAVITY * dt; o.y += o.vy * dt;
          if (o.y >= CFG.FLOOR) {
            o.y = CFG.FLOOR; o.state = 'stand'; o.t = 0;
            this.cameras.main.shake(120, 0.008);
            Sfx.play(this, 'sfx_hurt', 0.4);
          }
        } else if (o.state === 'stand') {
          o.ang = -90 + Math.sin(o.t * 30) * 2 * Math.min(1, o.t * 3) + o.dir * 6 * (o.t / C.STAND);
          if (o.t >= C.STAND) { o.state = 'topple'; o.t = 0; }
        } else if (o.state === 'topple') {
          const k = Math.min(1, (o.t / C.TOPPLE) ** 2);
          o.ang = -90 + o.dir * (6 + 84 * k);
          if (k >= 1) {
            // ¡zas! le cae encima a quien este debajo
            o.state = 'lie'; o.t = 0;
            this.cameras.main.shake(260, 0.018);
            const r = CFG.RUMBLE_STOMP; Controls.rumble(r.ms, r.weak, r.strong);
            Sfx.play(this, 'sfx_hurt', 0.6);
            const a = o.x, b = o.x + o.dir * fullLen;
            for (const q of this.activePlayers()) if (q.x > Math.min(a, b) - 10 && q.x < Math.max(a, b) + 10 && q.h < 40) hurt(q);
            for (let n = 0; n < 16; n++) this.particles.push({ x: o.x + o.dir * Phaser.Math.Between(0, fullLen), y: CFG.FLOOR - 2, vx: Phaser.Math.Between(-120, 120), vy: Phaser.Math.Between(-200, -40), life: 0.5, max: 0.5, color: 0x8a7f74, size: 4 });
          }
        } else if (o.state === 'lie') {
          o.spr.setAlpha(o.t < C.LIE ? 1 : Math.max(0, 1 - (o.t - C.LIE) / 0.4));
          if (o.t >= C.LIE + 0.4) { o.spr.destroy(); this.traps.splice(i, 1); continue; }
        }
        o.spr.setPosition(Math.round(o.x), Math.round(o.y)).setAngle(o.ang);
        o.spr.setCrop(0, 0, Math.max(1, (o.state === 'out' ? o.len : fullLen) / S), o.spr.height);
      }
    }
  }

  explodeBomb(o) {
    const C = CFG.BOSS3.TRAPS.BOMB, p = this.player;
    o.dead = true;
    const cx = o.x, cy = o.y - o.h / 2;
    // animacion de la explosion (frames 6-9) en el sitio de la bomba
    const ex = o.spr.setAngle(0).clearTint().setTexture('bombf6').setDepth(6);
    [7, 8, 9].forEach((f, k) => this.time.delayedCall(90 * (k + 1), () => { if (ex.active) ex.setTexture('bombf' + f); }));
    this.tweens.add({ targets: ex, alpha: 0, delay: 300, duration: 160, onComplete: () => ex.destroy() });
    this.cameras.main.shake(260, 0.02);
    Controls.rumble(300, 1, 1);
    Sfx.play(this, 'sfx_hurt', 0.7);
    for (let k = 0; k < 14; k++) this.particles.push({ x: cx, y: cy, vx: Phaser.Math.Between(-280, 280), vy: Phaser.Math.Between(-300, 80), life: 0.5, max: 0.5, color: Phaser.Utils.Array.GetRandom([0xffd23f, 0xff7a1a, 0x555555]), size: Phaser.Math.Between(3, 5) });
    // dana al jugador si esta cerca y revienta las bolas de alrededor
    for (const q of this.activePlayers()) {
      const pc = { x: q.x, y: CFG.FLOOR - q.h - CFG.PLAYER_H / 2 };
      if (Math.hypot(pc.x - cx, pc.y - cy) < C.RADIUS + 20 && q.inv <= 0 && this.state === 'play') { this.player = q; this.hitPlayer(); this.player = p; }
    }
    for (const bl of this.balls.slice()) if (Math.hypot(bl.x - cx, bl.y - cy) < C.RADIUS + CFG.BALL_RADIUS[bl.size]) this.popBall(bl);
  }

  breakTrap(o, quiet) {
    o.dead = true;
    this.stopRadio(o);
    if (!quiet) {
      for (let k = 0; k < 14; k++) this.particles.push({ x: o.x, y: o.y - o.h / 2, vx: Phaser.Math.Between(-200, 200), vy: Phaser.Math.Between(-240, 60), life: 0.5, max: 0.5, color: Phaser.Utils.Array.GetRandom([0x555a66, 0xaa2a40, 0xd8e0ee]), size: 4 });
      Sfx.play(this, 'sfx_pop', 0.6);
      this.addScore(200);
    }
    this.tweens.add({ targets: o.spr, alpha: 0, duration: quiet ? 300 : 60, onComplete: () => o.spr.destroy() });
  }

  // el radiocasete deja de sonar (si lo rompes se corta en seco) y la musica vuelve
  stopRadio(o) {
    if (!o.snd) return;
    o.snd.stop(); o.snd.destroy(); o.snd = null;
    if (Music.current && !(this.traps || []).some((t) => t !== o && t.snd)) Music.current.setVolume(Volume.musicLevel());
  }

  clearTraps() {
    for (const o of this.traps || []) { this.stopRadio(o); if (o.spr && o.spr.active) o.spr.destroy(); }
    this.traps = [];
    if (this.trapG) this.trapG.clear();
  }

  // balones de practica (fase 3-1): caen desde arriba de vez en cuando
  updatePracticeBalls(dt) {
    const W = this.fwaves;
    if (!W || this.state !== 'play') return;
    this.fballT -= dt;
    if (this.fballT > 0) return;
    this.fballT = Phaser.Math.FloatBetween(W.EVERY[0], W.EVERY[1]);
    if (this.fballs.filter((f) => !f.flying).length >= W.MAX) return;
    const B = CFG.BOSS3;
    const x = Phaser.Math.Between(120, CFG.W - 120);
    const ang = Math.PI / 2 + Phaser.Math.FloatBetween(0.35, 0.7) * (x > CFG.W / 2 ? 1 : -1);
    const spr = this.add.image(x, -20, 'fball0').setScale(B.BALL_SCALE).setDepth(4.6);
    this.fballs.push({ x, y: -20 + B.BALL_R + 6, vx: Math.cos(ang) * B.BALL_SPEED * 0.8, vy: Math.sin(ang) * B.BALL_SPEED * 0.8, r: B.BALL_R, spr, age: 1, rot: 0 });
  }

  // cada golpe a un balon suma al multiplicador (x2, x3...); hay CHAIN_TIME para enlazar otro
  chainHit(f) {
    const J = CFG.JUGGLE, ch = this.chain;
    ch.n++;
    ch.t = J.CHAIN_TIME;
    ch.ball = f;
    ch.pop = 0.18;
    this.chainText.setText('×' + (ch.n + 1)).setVisible(true).setAlpha(1);
    this.addScore(J.HIT_POINTS * ch.n);
  }

  // el multiplicador se disipa: multiplica los puntos durante BONUS_TIME
  updateChain(dt) {
    const ch = this.chain;
    if (this.scoreMultT > 0) { this.scoreMultT -= dt; if (this.scoreMultT <= 0) this.scoreMult = 1; }
    if (ch.n <= 0) return;
    ch.t -= dt;
    if (ch.pop > 0) ch.pop -= dt;
    this.chainText.setScale(1 + Math.max(0, ch.pop) * 3).setAlpha(Math.min(1, ch.t / 0.8));
    if (ch.ball && !this.fballs.includes(ch.ball)) ch.ball = null;
    if (ch.t <= 0) {
      const m = ch.n + 1;
      if (m >= this.scoreMult || this.scoreMultT <= 0) { this.scoreMult = m; this.scoreMultT = CFG.JUGGLE.BONUS_TIME; }
      this.showBanner('×' + m + ' PUNTOS', CFG.JUGGLE.BONUS_TIME + ' segundos', 1.2);
      ch.n = 0; ch.ball = null;
      this.chainText.setVisible(false);
    }
  }

  addScore(n) {
    this.score += Math.round(n * (this.scoreMultT > 0 ? this.scoreMult : 1));
  }

  popFball(f) {
    const i = this.fballs.indexOf(f);
    if (i < 0) return;
    this.fballs.splice(i, 1);
    f.spr.destroy();
    for (let k = 0; k < 12; k++) this.particles.push({ x: f.x, y: f.y, vx: Phaser.Math.Between(-200, 200), vy: Phaser.Math.Between(-200, 120), life: 0.5, max: 0.5, color: Phaser.Utils.Array.GetRandom([0xffffff, 0x222222, 0xf0e6dc]), size: Phaser.Math.Between(3, 5) });
    this.addScore(50);
    Sfx.play(this, 'sfx_pop', 0.7);
  }

  clearFballs() {
    for (const f of this.fballs || []) f.spr.destroy();
    this.fballs = [];
  }

  // ¡Sorpresa! El estadio se vuelve infernal y sale el jefe final
  startFinale() {
    const F = CFG.FINALE;
    this.finaleDone = true; this.finaleLevel = this.level;
    this.state = 'clear'; this.timer = Infinity;
    Music.stop();
    for (const q of this.players) q.inv = 6;
    this.cameras.main.shake(2200, 0.012);
    Controls.rumble(1800, 0.6, 1);
    this.time.delayedCall(500, () => this.showBanner('¿¡QUÉ!?', 'Algo se despierta bajo el estadio...', 1.8));
    this.time.delayedCall(1500, () => {
      // el estadio arde
      this.cameras.main.flash(500, 255, 60, 20);
      this.bg.setTexture(this.extTexture(F.BG, 1, 0));
      this.ground.setTexture(this.extTexture(F.GROUND, 0, 1));
      this.bgAct = null;
      for (let k = 0; k < 40; k++) this.particles.push({ x: Phaser.Math.Between(0, CFG.W), y: CFG.FLOOR - 4, vx: Phaser.Math.Between(-60, 60), vy: Phaser.Math.Between(-420, -120), life: 1.1, max: 1.1, color: Phaser.Utils.Array.GetRandom([0xff3b1f, 0xff8a1f, 0xffd23f]), size: Phaser.Math.Between(3, 6) });
      Sfx.play(this, 'sfx_hurt', 0.8);
    });
    this.time.delayedCall(3200, () => {
      Music.play(this, 'music_boss');
      this.createBoss('final');
      this.showBanner('¡JEFE FINAL!', F.NAME, 1.8);
      this.state = 'play';
      this.timer = 0;
    });
  }

  // minion lanzado al aire desde la cabeza del boss (cae y se pone a andar)
  // spread {i, n}: en el coop se reparten por todo el ancho (cada uno apunta a su franja)
  spawnMinionFrom(x, y, spread) {
    const E = CFG.ENEMY;
    const spr = this.add.image(x, y, 'minion0').setOrigin(0.5, 1).setDepth(4.5);
    let vx = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(70, 230), spreadVy = 0;
    if (spread) {
      const order = [...Array(spread.n).keys()].sort((a, c) => ((a * 7) % spread.n) - ((c * 7) % spread.n));   // alterna lados
      const slot = order[spread.i];
      const tx = 60 + (CFG.W - 120) * (slot + 0.5) / spread.n + Phaser.Math.Between(-25, 25);
      // tiempo de vuelo hasta el suelo con el salto que va a dar
      const h0 = Math.max(1, CFG.FLOOR - y), v0 = 460;
      const tf = (v0 + Math.sqrt(v0 * v0 + 2 * E.GRAVITY * h0)) / E.GRAVITY;
      vx = (tx - x) / tf;
      spreadVy = v0;
    }
    this.enemies.push({ x, dir: Math.sign(vx), hp: E.HP, spd: Phaser.Math.Between(E.SPEED[0], E.SPEED[1]), hurt: 0, kx: 0, walk: 0,
      h: Math.max(1, CFG.FLOOR - y), vy: -(spreadVy || Phaser.Math.Between(380, 540)), vx, hopCd: 0.8, bob: 0, spr });
  }

  bossState(s) {
    this.boss.state = s;
    this.boss.t = 0;
    this.boss.spat = false;
  }

  // Posiciones en pantalla de puntos del sprite del boss (pixeles del sprite)
  bossPoint(px, py) {
    const b = this.boss;
    const s = CFG.BOSS.SCALE;
    return { x: b.x + (px - b.spr.width / 2) * s, y: b.y + (py - b.spr.height / 2) * s };
  }

  bossMouth() { return this.bossPoint(35, 74); }

  bossEar(side) { return side < 0 ? this.bossPoint(4, 33) : this.bossPoint(67, 33); }

  // Caja de colision del boss: elipse centrada en la cara (sin las orejas)
  bossEllipse() {
    if (this.boss.kind === 'head') return this.headEllipse();
    if (this.boss.kind === 'mouth') return this.mouthEllipse();
    const c = this.bossPoint(36, 46);
    return { x: c.x, y: c.y, rx: 46, ry: 72 };
  }

  hitBoss(dmg) {
    const b = this.boss;
    const B = b.cfg;
    b.hp -= dmg || B.SHOT_DMG || 1;
    if (b.kind === 'mouth') b.hurtT = dmg > 1 ? 0.45 : 0.15;
    b.flash = 0.07;
    this.addScore(B.POINTS_HIT);
    if (Math.random() < 0.35) this.cheer(1);
    const r = CFG.RUMBLE_BOSS_HIT;
    Controls.rumble(r.ms, r.weak, r.strong);
    if (b.kind === 'head' && b.hp > 0) {
      // cada 20% de vida perdida: fase de reproducirse
      const n = Math.floor((1 - b.hp / b.max) / B.BREED_EVERY + 1e-6);
      if (n > b.breeds) { b.pending += n - b.breeds; b.breeds = n; }
    }
    if (b.hp <= 0) {
      b.hp = 0;
      this.bossState('dead');
      this.shot = null;
      this.cameras.main.shake(900, 0.01);
      this.cameras.main.flash(250, 255, 240, 200);
      const rd = CFG.RUMBLE_BOSS_DIE;
      Controls.rumble(rd.ms, rd.weak, rd.strong);
      for (const f of this.fires) this.puff(f);
      this.fires = [];
      this.state = 'clear';
      this.timer = Infinity;    // lo cierra la animacion de muerte
      this.showBanner('¡' + B.NAME + ' DERROTADO!', '');
      for (const e of this.enemies) if (!e.dead) { e.dead = 1.05; e.spr.setAngle(0); }   // los minions revientan con el
      this.cheer(99);
      for (const w of this.workers) w.cheer = 2.6;
    }
  }

  // --------------------------------------------------------------------------
  // Colisiones
  // --------------------------------------------------------------------------
  playerRect() {
    const p = this.player;
    const df = this.dashFrame();
    if (df >= 0) {
      // deslizandose: caja baja (y algo mas ancha) para pasar por debajo de las bolas
      const h = CFG.PLAYER_H * CFG.DASH.HITBOX[df];
      const w = CFG.PLAYER_W * (df >= 1 && df <= 3 ? CFG.DASH.WIDTH : 1);
      return { left: p.x - w / 2, top: CFG.FLOOR - h, right: p.x + w / 2, bottom: CFG.FLOOR };
    }
    const h = p.air ? CFG.PLAYER_H * 0.85 : p.land > 0 ? CFG.PLAYER_H * 0.7 : CFG.PLAYER_H;
    return { left: p.x - CFG.PLAYER_W / 2, top: CFG.FLOOR - p.h - h, right: p.x + CFG.PLAYER_W / 2, bottom: CFG.FLOOR - p.h };
  }

  circleHitsPlayer(x, y, r) {
    const R = this.playerRect();
    const nx = Phaser.Math.Clamp(x, R.left, R.right);
    const ny = Phaser.Math.Clamp(y, R.top, R.bottom);
    return (x - nx) ** 2 + (y - ny) ** 2 < r * r;
  }

  // --------------------------------------------------------------------------
  // Enemigos de tierra (acto 2): entran por un lado y van a por el jugador
  // --------------------------------------------------------------------------
  clearEnemies() {
    for (const e of this.enemies || []) e.spr.destroy();
    this.enemies = [];
  }

  spawnEnemy() {
    const E = CFG.ENEMY;
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side < 0 ? -20 : CFG.W + 20;
    // minion: peluche en pijama (frames minion0 normal, 1 golpeado, 2 reventando, 3 vacio)
    const spr = this.add.image(x, CFG.FLOOR + 1, 'minion0').setOrigin(0.5, 1).setDepth(4.5);
    this.enemies.push({ x, dir: -side, hp: E.HP, spd: Phaser.Math.Between(E.SPEED[0], E.SPEED[1]), hurt: 0, kx: 0, walk: 0, h: 0, vy: 0, vx: 0, hopCd: 0, bob: 0, spr });
  }

  // el minion revienta (navajazo o arpon); dir: hacia donde sale despedido
  killEnemy(e, dir) {
    const E = CFG.ENEMY;
    const bot = CFG.FLOOR - e.h;
    e.hp = 0;
    e.hurt = E.HURT;
    e.kx = dir * CFG.MELEE.KNOCK;
    e.dead = 1.05;
    e.spr.setAngle(0);
    for (let k = 0; k < 16; k++) this.particles.push({ x: e.x, y: bot - 20, vx: Phaser.Math.Between(-140, 140) + dir * 60, vy: Phaser.Math.Between(-260, -60), life: 0.7, max: 0.7, color: Phaser.Utils.Array.GetRandom([0xf6f1e4, 0xffffff, 0xe6dfcf]), size: Phaser.Math.Between(3, 5) });
    this.addScore(E.POINTS);
    this.spark(e.x, bot - 25, 0xf6f1e4, 12);
    this.cheer(Phaser.Math.Between(2, 4));
    Sfx.play(this, 'sfx_pop', 0.7);
  }

  updateEnemies(dt, time) {
    const E = CFG.ENEMY, MEL = CFG.MELEE;
    const p = this.player;
    // oleadas
    if (this.waves && this.state === 'play') {
      this.enemyT -= dt;
      if (this.enemyT <= 0) {
        if (this.enemies.length < this.waves.MAX) this.spawnEnemy();
        this.enemyT = Phaser.Math.FloatBetween(this.waves.EVERY[0], this.waves.EVERY[1]);
      }
    }
    // golpe de navaja activo: franja delante del jugador, de la cintura al suelo
    const act = this.activePlayers(), keep = this.player;
    for (const p of act) {
    this.player = p;
    const box = this.slashBox();
    // el navajazo tambien rompe las bolas que pillen a los lados (solo en horizontal)
    if (box && this.state === 'play') {
      const lo = box.lo, hi = box.hi, yTop = box.top, yBot = box.bot;
      for (const b of this.balls.slice()) {
        if (p.slashHits.has(b)) continue;
        const r = CFG.BALL_RADIUS[b.size];
        const nx = Phaser.Math.Clamp(b.x, lo, hi), ny = Phaser.Math.Clamp(b.y, yTop, yBot);
        if ((b.x - nx) ** 2 + (b.y - ny) ** 2 < r * r) {
          p.slashHits.add(b);
          const n0 = this.balls.length - 1;   // popBall quita esta y anade las hijas al final
          this.popBall(b);
          for (const nb of this.balls.slice(n0)) p.slashHits.add(nb);   // las hijas no se rompen con el mismo golpe
          Controls.rumble(70, 0.3, 0.2);
        }
      }
    }
    }
    this.player = keep;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        // revienta soltando algodon y queda el peluche vacio, que se desvanece
        e.dead -= dt;
        e.h = Math.max(0, e.h + e.vy * dt); e.vy += 1400 * dt; if (e.h <= 0) e.vy = 0;
        e.spr.setAngle(0).setY(CFG.FLOOR + 1 - e.h);
        e.spr.setTexture(e.dead > 0.75 ? 'minion2' : 'minion3');
        e.spr.setAlpha(Math.min(1, e.dead / 0.4));
        if (e.dead <= 0) { e.spr.destroy(); this.enemies.splice(i, 1); }
        continue;
      }
      if (e.hurt > 0) e.hurt -= dt;
      if (e.hopCd > 0) e.hopCd -= dt;
      const tp = this.nearestPlayer(e.x) || keep;
      const dx = tp.x - e.x;

      if (e.h > 0 || e.vy < 0) {
        // en el aire: saltito hacia el jugador o rebote hacia atras
        e.x += e.vx * dt;
        e.vy += E.GRAVITY * dt;
        e.h -= e.vy * dt;
        if (e.h <= 0) { e.h = 0; e.vy = 0; e.vx = 0; }
      } else if (e.hurt <= 0) {
        e.dir = Math.sign(dx) || e.dir;
        if (Math.abs(dx) < E.HOP_DIST && e.hopCd <= 0) {
          // a un paso: salta para chocarse con el jugador
          e.vy = -E.HOP_VY;
          e.vx = e.dir * E.HOP_VX;
          e.h = 0.01;
        } else if (Math.abs(dx) > 6) {
          e.x += e.dir * e.spd * dt;
          e.walk += e.spd * dt;
        }
      } else if (e.kx) {
        e.x += e.kx * dt;
      }
      if (e.kx) { e.kx *= Math.pow(0.02, dt); if (Math.abs(e.kx) < 5) e.kx = 0; }
      e.x = Phaser.Math.Clamp(e.x, -30, CFG.W + 30);

      const top = CFG.FLOOR - e.h - E.H, bot = CFG.FLOOR - e.h;

      let gone = false;
      for (const q of act) {
      this.player = q;
      const box = this.slashBox(), R = this.playerRect();
      // navajazo del jugador (antes que el choque: si le das primero, no te toca)
      if (box && !q.slashHits.has(e) && e.x + E.W / 2 > box.lo && e.x - E.W / 2 < box.hi && bot > box.top && top < box.bot) {
        q.slashHits.add(e);
        e.hp--;
        e.hurt = E.HURT;
        e.kx = box.dir * MEL.KNOCK;
        e.vx = 0;
        e.hopCd = Math.max(e.hopCd, 0.6);
        this.cameras.main.shake(80, 0.004);
        Controls.rumble(70, 0.3, 0.2);
        if (e.hp <= 0) { this.killEnemy(e, box.dir); gone = true; break; }
        for (let k = 0; k < 5; k++) this.particles.push({ x: e.x, y: bot - 20, vx: Phaser.Math.Between(-140, 140) + box.dir * 60, vy: Phaser.Math.Between(-260, -60), life: 0.7, max: 0.7, color: Phaser.Utils.Array.GetRandom([0xf6f1e4, 0xffffff, 0xe6dfcf]), size: Phaser.Math.Between(3, 5) });
      }

      // punetazo / patada: tambien lo revienta
      const fbx = this.fistBox();
      if (fbx && !q.fistHits.has(e) && e.x + E.W / 2 > fbx.lo && e.x - E.W / 2 < fbx.hi && bot > fbx.top && top < fbx.bot) {
        q.fistHits.add(e);
        Controls.rumble(70, 0.3, 0.2);
        this.killEnemy(e, fbx.dir);
        gone = true; break;
      }

      // choque con el jugador: le quita un corazon (si no es invulnerable) y rebota hacia atras
      if (this.state === 'play' && e.hurt <= 0 && e.x + E.W / 2 > R.left && e.x - E.W / 2 < R.right && bot > R.top && top < R.bottom) {
        if (q.inv <= 0) this.hitPlayer();
        const away = e.x < q.x ? -1 : 1;
        e.vx = away * E.BOUNCE_VX;
        e.vy = -E.BOUNCE_VY;
        e.h = Math.max(e.h, 0.01);
        e.hopCd = E.HOP_EVERY;
      }

      }
      this.player = keep;
      if (gone) continue;
      // dibujo: un munequito rigido. En el suelo se balancea de un pie a otro (como cuando un
      // nino mueve un muneco), en el aire se inclina hacia donde va, golpeado tiembla
      if (e.hurt > 0) {
        e.spr.setTexture('minion1').setAngle(Phaser.Math.Between(-5, 5));
      } else if (e.h > 0) {
        e.spr.setTexture('minion0').setAngle(Phaser.Math.Clamp(e.vx / 12, -18, 18));
      } else {
        const ph = e.walk / 9;
        e.spr.setTexture('minion0').setAngle(Math.sin(ph) * 10);
        e.bob = Math.abs(Math.sin(ph)) * 3;
      }
      e.spr.setX(Math.round(e.x)).setY(Math.round(CFG.FLOOR + 1 - e.h - (e.h > 0 || e.hurt > 0 ? 0 : e.bob || 0)));
    }
  }

  // (los choques con los enemigos se resuelven en updateEnemies)
  enemyTouchesPlayer() {
    return false;
  }

  checkCollisions() {
    // Arpon contra bolas normales y boss (las de fuego no se rompen: lo atraviesan)
    if (this.shot) {
      const hit = this.balls.find((b) => this.shotDist(b.x, b.y) < CFG.BALL_RADIUS[b.size] + 2);
      if (hit) {
        this.popBall(hit);
        this.shot = null;
      }
    }
    // Arpon contra minions (p. ej. si lo pilla saltando): lo revienta
    if (this.shot && this.enemies.length) {
      const E = CFG.ENEMY;
      const en = this.enemies.find((e) => !e.dead && [0.2, 0.5, 0.8].some((f) => this.shotDist(e.x, CFG.FLOOR - e.h - E.H * f) < E.W / 2 + 2));
      if (en) {
        const tip = this.shotTip();
        this.spark(tip.x, tip.y, 0xffffff, 6);
        this.killEnemy(en, en.x < this.player.x ? -1 : 1);
        this.shot = null;
      }
    }
    // Arpon contra los balones del boss: los revienta
    if (this.shot && this.fballs.length) {
      const f = this.fballs.find((o) => !o.flying && this.shotDist(o.x, o.y) < o.r + 2);
      if (f) {
        const tip = this.shotTip();
        this.spark(tip.x, tip.y, 0xffffff, 6);
        this.popFball(f);
        this.shot = null;
      }
    }
    // Arpon contra trampas: la bomba explota donde esta; el radiocasete se rompe
    if (this.shot && this.traps.length) {
      const t = this.traps.find((o) => o.type === 'bomb' && !o.dead && this.shotDist(o.x, o.y - o.h / 2) < o.w / 2 + 2);
      if (t) { this.explodeBomb(t); this.shot = null; }
    }
    const b = this.boss;
    if (this.shot && b && b.state !== 'dead' && b.state !== 'enter') {
      const e = this.bossEllipse();
      const s = this.shot;
      // segmento contra elipse: se escala a circulo unidad
      const ax = (s.x0 - e.x) / e.rx, ay = (s.y0 - e.y) / e.ry;
      const dx = (s.dx * s.len) / e.rx, dy = (s.dy * s.len) / e.ry;
      const L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Phaser.Math.Clamp(-(ax * dx + ay * dy) / L2, 0, 1) : 0;
      if ((ax + dx * t) ** 2 + (ay + dy * t) ** 2 < 1) {
        const tip = this.shotTip();
        this.spark(tip.x, tip.y, 0xffffff, 8);
        this.shot = null;
        this.hitBoss();
      }
    }

    // Golpes al jugador
    const p = this.player;
    if (p.inv <= 0 && this.state === 'play') {
      let touched = this.balls.some((o) => this.circleHitsPlayer(o.x, o.y, CFG.BALL_RADIUS[o.size]));
      // balones del boss (los devueltos ya no hacen dano): el que te da revienta
      const fh = this.fballs.find((o) => !o.flying && !(o.hold > 0) && this.circleHitsPlayer(o.x, o.y, o.r - 3));
      if (fh) { touched = true; this.popFball(fh); }
      let fireX = null;   // si quema: x de donde viene el fuego
      const fb = this.fires.find((o) => this.circleHitsPlayer(o.x, o.y, CFG.FIRE.RADIUS[o.size] - 2));
      if (fb) fireX = fb.x;
      if (!touched && fireX === null && b && b.state !== 'dead') {
        // contacto con el boss
        const e = this.bossEllipse();
        const R = this.playerRect();
        const nx = Phaser.Math.Clamp(e.x, R.left, R.right);
        const ny = Phaser.Math.Clamp(e.y, R.top, R.bottom);
        if (((nx - e.x) / e.rx) ** 2 + ((ny - e.y) / e.ry) ** 2 < 1) touched = true;
        // llamaradas: se recorren con circulos cada pocos pixeles
        if (!touched && fireX === null && b.flameLen > 0) {
          const len = 80 * CFG.BOSS.SCALE * b.flameLen;
          const ang = Phaser.Math.DegToRad(CFG.BOSS.FLAME_ANGLE);
          for (const side of [-1, 1]) {
            const ear = this.bossEar(side);
            for (let d = 6; d < len && fireX === null; d += 8) {
              const u = d / (80 * CFG.BOSS.SCALE);
              const r = 4 + 16 * Math.min(u * 2.2, 1) * (1 - u * u);
              if (this.circleHitsPlayer(ear.x + side * Math.cos(ang) * d, ear.y + Math.sin(ang) * d, r)) fireX = ear.x;
            }
          }
        }
      }
      if (!touched && fireX === null && this.enemyTouchesPlayer()) touched = true;
      if (fireX !== null) this.hitPlayer(fireX);
      else if (touched) this.hitPlayer();
    }

    if (this.state === 'play' && !this.boss && this.balls.length === 0) {
      this.levelCleared(100 * this.level);
    }
  }

  // ------------------------------------------------------------------------
  // Corazones que sueltan las bolas
  // ------------------------------------------------------------------------
  dropHeart(x, y) {
    const spr = this.add.image(x, y, 'heart').setScale(2).setDepth(2);
    this.items.push({ x, y, vy: -160, t: 0, landed: false, spr });
  }

  updateItems(dt, time) {
    const H = CFG.HEART_DROP, keepP = this.player;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it.landed) {
        it.vy += CFG.GRAVITY * dt;
        it.y += it.vy * dt;
        if (it.y >= CFG.FLOOR - 10) { it.y = CFG.FLOOR - 10; it.landed = true; }
      } else {
        it.t += dt;
      }
      // en el suelo: STAY s quieto, luego BLINK s parpadeando y desaparece
      if (it.t > H.STAY + H.BLINK) { it.spr.destroy(); this.items.splice(i, 1); continue; }
      const blink = it.t > H.STAY && Math.floor(time / 100) % 2 === 0;
      it.spr.setPosition(Math.round(it.x), Math.round(it.y + (it.landed ? 0 : 0))).setVisible(!blink);
      const taker = this.state === 'play' && this.activePlayers().find((q) => { this.player = q; return this.circleHitsPlayer(it.x, it.y, 12); });
      this.player = keepP;
      if (taker) {
        this.player = taker;
        if (this.hearts < CFG.LIVES) this.hearts++;
        Sfx.play(this, 'sfx_heart');
        this.spark(it.x, it.y, 0xee4266, 12);
        Controls.rumble(80, 0.4, 0);
        it.spr.destroy(); this.items.splice(i, 1);
        this.player = keepP;
      }
    }
  }

  endDemo(bonus) {
    this.state = 'end';
    this.addScore(bonus);
    const best = Number(localStorage.getItem('burbujas.record') || 0);
    if (this.score > best) localStorage.setItem('burbujas.record', String(this.score));
    for (const w of this.workers) w.cheer = 99;
    this.banner.setY(150);
    this.subBanner.setY(290);
    this.showBanner('FIN DE LA DEMO',
      'Gracias por probar el juego.\nEl Pérgola de Melilla volverá...\n\n' + this.score + ' puntos\n\nBotón / ESPACIO: volver al menú');
  }

  // fireX: si el golpe es de fuego, x de donde viene (sale despedido al lado contrario)
  hitPlayer(fireX) {
    this.player.dashT = -1; this.player.dashSlash = false;   // un golpe corta el dash
    const p = this.player;
    this.hearts--;
    p.inv = CFG.HURT_TIME;
    p.hurt = CFG.HURT_TIME;
    p.poseT = 0;
    Sfx.play(this, 'sfx_hurt');
    if (fireX !== undefined && fireX !== null) {
      const dir = p.x < fireX ? -1 : 1;
      p.knock = dir;
      p.air = true; p.land = 0;
      p.vy = -CFG.BURN_KNOCK.VY;
      p.vx = dir * CFG.BURN_KNOCK.VX;
      for (let i = 0; i < 10; i++) this.particles.push({ x: p.x, y: CFG.FLOOR - p.h - 40, vx: Phaser.Math.Between(-120, 120), vy: Phaser.Math.Between(-200, -40), life: 0.5, max: 0.5, color: Phaser.Utils.Array.GetRandom([0xff7a1a, 0xffd23f, 0xd81e3a]), size: 3 });
    }
    this.cameras.main.shake(180, 0.008);
    const r = CFG.RUMBLE_HIT;
    Controls.rumble(r.ms, r.weak, r.strong);
    if (this.hearts <= 0) this.loseLife();
  }

  // Sin corazones: se pierde una vida. Sin vidas: Game Over (nunca se
  // retrocede de acto, se vuelve a la primera fase del acto actual).
  loseLife() {
    if (this.players.length > 1) {
      // varios jugadores: el que cae vuelve en un momento sin repetir la fase; sin vidas se
      // queda fuera, y si caen todos, Game Over
      const p = this.player;
      p.continues--;
      p.shot = null;
      Object.assign(p, { h: 0, air: false, knock: 0, dashT: -1, dashSlash: false });
      this.spark(p.x, CFG.FLOOR - 40, 0xffffff, 16);
      const tag = 'P' + (p.idx + 1);
      if (p.continues > 0) { p.downT = 2.2; this.showBanner('', tag + ' ¡CAÍDO!', 1.4); return; }
      p.out = true;
      if (this.players.some((q) => !q.out)) { this.showBanner('', tag + ' sin vidas', 1.8); return; }
      this.state = 'over';
      const pts = this.players.map((q) => 'P' + (q.idx + 1) + ': ' + q.score).join('    ');
      this.showBanner('GAME OVER', pts + '\n\nContinuar desde ACTO ' + actOf(this.level) + '-1: botón / ESPACIO   ·   Y / ESC: menú');
      return;
    }
    this.continues--;
    this.shot = null;
    this.player.h = 0; this.player.air = false; this.player.knock = 0;
    if (this.continues > 0) {
      this.state = 'down';
      this.timer = 2.2;
      this.showBanner('¡CAÍDO!', 'Te ' + (this.continues === 1 ? 'queda 1 vida' : 'quedan ' + this.continues + ' vidas'));
      return;
    }
    this.state = 'over';
    const best = Number(localStorage.getItem('burbujas.record') || 0);
    const record = this.score > best;
    if (record) localStorage.setItem('burbujas.record', String(this.score));
    this.showBanner('GAME OVER',
      (record ? '¡Nuevo récord! ' : '') + this.score + ' puntos\n\nContinuar desde ' + 'ACTO ' + actOf(this.level) + '-1: botón / ESPACIO   ·   Y / ESC: menú');
  }

  // --------------------------------------------------------------------------
  // Particulas
  // --------------------------------------------------------------------------
  spark(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = Phaser.Math.Between(60, 220);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45, max: 0.45, color, size: Phaser.Math.Between(2, 4) });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) { this.particles.splice(i, 1); continue; }
      q.vy += 500 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
  }

  // --------------------------------------------------------------------------
  // Dibujo
  // --------------------------------------------------------------------------
  draw(time) {
    const g = this.g;
    g.clear();

    // Fondo, marcador y suelo
    if (!this.bgInfo) {
      g.fillStyle(0x141a26).fillRect(0, CFG.TOP, CFG.W, CFG.FLOOR - CFG.TOP);
      g.fillStyle(0x2c3648).fillRect(0, CFG.FLOOR, CFG.W, CFG.H - CFG.FLOOR);
      g.fillStyle(0x3d4a60).fillRect(0, CFG.FLOOR, CFG.W, 3);
    } else {
      g.fillStyle(0x0b0e14).fillRect(-CFG.OX, CFG.H + CFG.OY - 4, CFG.W + 2 * CFG.OX, 4);
    }


    // Arpon: la punta sube recta y la cadena culebrea detras como una onda
    // que nace en la punta y baja hasta el arma.
    const keepP = this.player;
    for (const pq of this.players) {
      this.player = pq;
      if (!this.shot) continue;
      const s = this.shot;
      const C = CFG.CHAIN;
      const px = -s.dy, py = s.dx;   // perpendicular
      const pts = [];
      for (let d = 0; d <= s.len; d += 4) {
        const u = s.len - d;                                  // distancia a la punta
        const env = C.AMP * Math.min(u / C.TAIL, 1) * Math.min(d / 16, 1);
        const off = env * Math.sin((u / C.WAVELEN) * Math.PI * 2 - s.t * C.SPEED);
        pts.push({ x: s.x0 + s.dx * d + px * off, y: s.y0 + s.dy * d + py * off });
      }
      const tipP = this.shotTip();
      pts.push(tipP);
      g.lineStyle(4, 0x2a2f38);
      g.strokePoints(pts);
      pts.forEach((q, i) => {
        g.fillStyle(i % 2 ? 0x8b95a5 : 0xe4e9f0);
        g.fillRect(Math.round(q.x) - 2, Math.round(q.y) - 2, i % 2 ? 3 : 4, i % 2 ? 3 : 4);
      });
      const t = tipP;
      g.fillStyle(0xffffff).fillTriangle(
        t.x + s.dx * 11, t.y + s.dy * 11,
        t.x + px * 7 - s.dx * 2, t.y + py * 7 - s.dy * 2,
        t.x - px * 7 - s.dx * 2, t.y - py * 7 - s.dy * 2);
    }

    this.player = keepP;

    // Bolas normales
    this.ballIdx = 0;
    for (const b of this.balls) this.drawBall(b, time);
    for (let i = this.ballIdx; i < this.ballSprs.length; i++) this.ballSprs[i].setVisible(false);

    // Particulas
    const fx = this.fx;
    fx.clear();
    for (const pq of this.players) {
      this.player = pq;
      const gone = pq.downT > 0 || (pq.out && this.state !== 'over');
      pq.playerSpr.setVisible(!gone);
      if (pq.hud.tag) pq.hud.tag.setVisible(!gone).setPosition(Math.round(Phaser.Math.Clamp(pq.x, 40 - CFG.OX, CFG.W - 40 + CFG.OX)), CFG.FLOOR + 14 + (pq.idx % 2) * 18);
      if (gone) { pq.legsSpr.setVisible(false); continue; }
    this.drawPlayer(time);
      // estela del navajazo: un arco blanco delante del jugador
      const pl = this.player;
      if (pl.slashT > 0) {
        const M = CFG.MELEE;
        const t = (M.TIME - pl.slashT) / M.TIME;
        if (t < 0.8) {
          const cx = pl.x + pl.slashDir * 8, cy = CFG.FLOOR - pl.h - 32;
          const a0 = -1.3 + 2.6 * Math.max(0, t - 0.3), a1 = -1.3 + 2.6 * Math.min(1, t * 1.5);
          if (a1 > a0) {
            fx.lineStyle(5, CFG.CHARS[pl.char].trail, 0.85 * (1 - t));
            fx.beginPath();
            for (let k = 0; k <= 8; k++) {
              const a = a0 + (a1 - a0) * (k / 8);
              const x = cx + pl.slashDir * Math.cos(a) * M.REACH * 0.85, y = cy + Math.sin(a) * 34;
              if (k === 0) fx.moveTo(x, y); else fx.lineTo(x, y);
            }
            fx.strokePath();
          }
        }
      }
  }
    this.player = keepP;
    for (const q of this.particles) {
      fx.fillStyle(q.color, Math.min(1, (q.life / q.max) * 1.5));
      fx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
    }

    // HUD
    this.hudScore.setText(this.players.length > 1 ? '' : String(this.players[0].score).padStart(6, '0'));
    this.updateHud();
    this.hudMult.setText(this.scoreMultT > 0 ? '×' + this.scoreMult + '  ' + Math.ceil(this.scoreMultT) + 's' : '');
    const h = this.hud;
    h.clear();
    if (this.state === 'end') h.fillStyle(0x000000, 0.6).fillRect(-CFG.OX, 0, CFG.W + 2 * CFG.OX, CFG.H + 2 * CFG.OY);
    const b = this.boss;
    if (b) {
      const w = 360, x = CFG.W / 2 - w / 2, y = 45, hh = 18;
      h.fillStyle(0x000000).fillRect(x - 3, y - 3, w + 6, hh + 6);
      h.fillStyle(0x3a0d12).fillRect(x, y, w, hh);
      const frac = b.hp / b.max;
      h.fillStyle(frac <= (b.cfg.RAGE_AT || 0) && Math.floor(time / 150) % 2 ? 0xff7a1a : 0xd81e3a).fillRect(x, y, Math.round(w * frac), hh);
      h.fillStyle(0xffffff, 0.25).fillRect(x, y, Math.round(w * frac), 4);
      this.hudBoss.setText(b.cfg.NAME);
      this.hudLevel.setText('');
    } else {
      this.hudBoss.setText('');
      this.hudLevel.setText(actName(this.level));
    }
  }

  // Un sprite de bola del pool, colocado y escalado (sx, sy = squash & stretch)
  ballSprite(size, x, y, sx, sy) {
    let spr = this.ballSprs[this.ballIdx];
    if (!spr) { spr = this.add.image(0, 0, 'ball0').setDepth(1); this.ballSprs.push(spr); }
    this.ballIdx++;
    spr.setTexture('ball' + size).setVisible(true).setPosition(Math.round(x), Math.round(y)).setScale(2 * sx, 2 * sy);
  }

  // Bola normal. En los ultimos instantes antes de la mitosis tiembla
  // (squash & stretch) y al final se estrangula por el centro.
  drawBall(b, time) {
    const M = CFG.MITOSIS;
    const p = (b.age - ((this.coop() ? CFG.COOP.MITOSIS_EVERY : M.EVERY) - M.WOBBLE)) / M.WOBBLE;   // 0..1 durante el aviso
    if (p <= 0 || !b.turn) { this.ballSprite(b.size, b.x, b.y, 1, 1); return; }
    if (p < 0.7) {
      const a = (0.05 + 0.13 * (p / 0.7)) * Math.sin(time / 1000 * (18 + 20 * p));
      this.ballSprite(b.size, b.x, b.y, 1 + a, 1 - a);
    } else {
      // estiramiento horizontal y division en dos lobulos
      const q = (p - 0.7) / 0.3;
      const r = CFG.BALL_RADIUS[b.size];
      for (const d of [-1, 1]) this.ballSprite(b.size, b.x + d * r * 0.6 * q, b.y, 1 - 0.12 * q, (1 - 0.12 * q) * (1 - 0.1 * q));
    }
  }

  // Coloca un sprite con su punto de apoyo (SPRITE_META) en (x, y)
  placeSprite(spr, key, x, y, flip, anchorBase) {
    if (spr === this.playerSpr || spr === this.legsSpr) key = this.ck(key);
    const meta = SPRITE_META[key] || {};
    spr.setTexture(key).setFlipX(flip);
    const w = spr.width, h = spr.height;
    const ox = meta.ox !== undefined ? meta.ox : w / 2;
    const oy = anchorBase && meta.base !== undefined ? meta.base / h : 1;
    spr.setOrigin((flip ? w - ox : ox) / w, oy);
    spr.setPosition(Math.round(x), Math.round(y + (meta.yoff || 0)));
  }

  drawPlayer(time) {
    const p = this.player;
    const spr = this.playerSpr;
    const VERT = AIM_ANGLES.length - 1;
    let key;
    let flip = p.face < 0;
    let split = false;

    if (this.state === 'over') {
      key = 'dead';
    } else if ((this.state === 'clear' || this.state === 'end') && !this.boss) {
      key = 'win';
    } else if (p.knock && p.air) {
      key = 'burn';
      flip = p.knock > 0;   // el sprite cae hacia la izquierda; si sale despedido a la derecha se voltea
    } else if (p.hurt > CFG.HURT_TIME - 0.4) {
      key = 'hurt';
    } else if (p.fistT > 0) {
      key = this.fistCfg().frames[this.fistFrame()];
      flip = p.fistDir < 0;
    } else if (p.slashT > 0) {
      // navajazo: sprites propios si existen (slash0..2), si no la pose de brazo extendido
      const t = (CFG.MELEE.TIME - p.slashT) / CFG.MELEE.TIME;
      const nf = this.textures.exists('slash3') ? 4 : 3;
      key = this.textures.exists('slash0') ? 'slash' + Math.min(nf - 1, Math.floor(t * nf)) : 'aim0';
      flip = p.slashDir < 0;
    } else if (this.dashFrame() >= 0) {
      key = this.dashSlashKey() || 'dash' + this.dashFrame();
      flip = p.dashDir < 0;
    } else if (p.land > 0) {
      key = 'land';
    } else if (p.moving) {
      split = true;   // piernas + torso
    } else if (p.poseT > 0 || p.aimIdx !== null) {
      const idx = p.poseT > 0 ? p.shotIdx : p.aimIdx;
      key = this.aimKey(idx, p.poseT > CFG.SHOOT_POSE_TIME - 0.09);
      if (idx === VERT) flip = false;
    } else if (p.air) {
      key = 'jump';
    } else {
      // respiracion: sube y baja suave entre erguido y levemente agachado
      const ph = (1 - Math.cos((time / 1700) * Math.PI * 2)) / 2;   // 0..1..0
      key = ['idle0', 'breath1', 'breath2'][Math.min(2, Math.floor(ph * 3))];
    }

    const ground = CFG.FLOOR + 1 - p.h;
    if (split) {
      const idx = p.poseT > 0 ? p.shotIdx : p.aimIdx;
      this.placeSprite(this.legsSpr, this.legsKey(), p.x, ground, flip, false);
      this.placeSprite(spr, this.torsoKey(idx), p.x, this.hipY(), flip, true);
    } else {
      this.placeSprite(spr, key, p.x, ground, flip, false);
    }
    this.legsSpr.setVisible(split);
    const blink = p.inv > 0 && this.state !== 'over' && Math.floor(time / 70) % 2 === 0;
    spr.setAlpha(blink ? 0.25 : 1);
    this.legsSpr.setAlpha(blink ? 0.25 : 1);

    // fogonazo en la boca del canon (disparos laterales)
    if (p.flashT > 0 && p.shotIdx !== VERT) {
      const fx = this.fx;
      fx.fillStyle(0xfff4c8).fillRect(Math.round(p.flashX) - 2, Math.round(p.flashY) - 2, 4, 4);
      fx.fillStyle(0xffb030).fillRect(Math.round(p.flashX) - 4, Math.round(p.flashY) - 1, 8, 2);
      fx.fillRect(Math.round(p.flashX) - 1, Math.round(p.flashY) - 4, 2, 8);
    }
  }
}
