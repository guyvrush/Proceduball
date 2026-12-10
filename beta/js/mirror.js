// Coop inalambrico sin video: cada dispositivo dibuja la partida por su cuenta.
//
// El anfitrion sigue siendo el que juega la partida de verdad (bolas, jefes, golpes...). En vez
// de mandar un video, cada frame describe lo que hay en escena con un "lenguaje comun":
//   - cada objeto que se ve (imagen, texto, dibujo, rectangulo) tiene un ID numerico
//   - la primera vez se manda entero (tipo, textura, posicion, escala, color...)
//   - despues solo lo que cambia de un frame a otro (normalmente la x y la y)
//   - los sonidos, la musica y los temblores de camara van como eventos
// El invitado crea esos mismos objetos con sus propias imagenes y sonidos (ya los tiene: es el
// mismo juego) y los coloca, asi que se ve nitido, a su resolucion y casi sin retraso. Solo
// manda sus botones, como antes.
//
// Mensajes (anfitrion -> invitado):
//   { t: 'ms', ox, oy }                 empieza una partida (borra lo anterior); ox/oy: franjas del anfitrion
//   { t: 'f', o: { id: {campos} }, x: [ids borrados], ord: [ids en orden], e: [eventos] }
//   { t: 'me' }                         fin de la partida
// Campos: k tipo, x y posicion, a alfa, d profundidad, v visible, sx sy escala, r giro,
//   sf sfy scrollFactor, ox oy origen, bm fusion, tx fr textura y frame, fx fy volteo,
//   tn tf tinte (-1 sin tinte) y relleno, cr recorte, rc receta de textura ampliada,
//   s texto, st estilo, ls interlineado, cb dibujo (Graphics), w h fc fa fl sc sa lw sk (rectangulo)
// Eventos: ['sfx', clave, vol], ['music', clave|null], ['mvol', k], ['radio', 1|0|'p'|'r'],
//   ['shake', ms, intensidad], ['flash', ms, r, g, b], ['tpause', on]

const Mirror = {
  on: false, scene: null, nextId: 0, last: null, ord: '', ev: [], recipes: {},
  stats: { bytes: 0, msgs: 0, t0: 0 },

  // ---------------- anfitrion ----------------
  start(scene) {
    this.stop(false);
    this.on = true;
    this.scene = scene;
    this.last = new Map();
    this.ord = '';
    this.ev = [];
    this.stats = { bytes: 0, msgs: 0, t0: performance.now() };
    this.cam = '';
    Net.send({ t: 'ms', ox: CFG.OX, oy: CFG.OY, sc: scene.scene.key });
    // temblores y destellos de la camara: se repiten en el invitado
    const cam = scene.cameras.main;
    if (!cam._mirrorPatched) {
      cam._mirrorPatched = true;
      const shake = cam.shake.bind(cam), flash = cam.flash.bind(cam);
      cam.shake = (ms, k, ...a) => { if (this.scene === scene) this.event('shake', ms, k); return shake(ms, k, ...a); };
      cam.flash = (ms, r, g, b, ...a) => { if (this.scene === scene) this.event('flash', ms, r, g, b); return flash(ms, r, g, b, ...a); };
    }
    this._tick = () => this.tick();
    scene.events.on('postupdate', this._tick);
    scene.events.once('shutdown', () => this.stop(true));
  },

  stop(notify) {
    if (this.scene && this._tick) this.scene.events.off('postupdate', this._tick);
    if (this.on && notify) Net.send({ t: 'me' });
    this.on = false; this.scene = null; this._tick = null;
  },

  event(...a) { if (this.on) this.ev.push(a); },

  // el invitado ha perdido algo: en el siguiente frame se manda la escena entera
  resync() { if (this.last) this.last = new Map(); this.ord = ''; },

  // textura ampliada (franjas de los lados/arriba): el invitado la rehace igual
  recipe(key, r) { this.recipes[key] = r; },

  r2(v) { return Math.round(v * 100) / 100; },

  props(o) {
    const r2 = this.r2;
    const p = { k: o.type, x: r2(o.x), y: r2(o.y), a: r2(o.alpha), d: o.depth, v: o.visible ? 1 : 0,
      sx: r2(o.scaleX), sy: r2(o.scaleY), r: r2(o.rotation), sf: o.scrollFactorX, sfy: o.scrollFactorY, bm: o.blendMode };
    if (o.type !== 'Graphics') { p.ox = r2(o.originX); p.oy = r2(o.originY); }
    if (o.type === 'Image' || o.type === 'Sprite') {
      p.tx = o.texture.key; p.fr = o.frame.name;
      p.fx = o.flipX ? 1 : 0; p.fy = o.flipY ? 1 : 0;
      p.tn = o.isTinted ? o.tintTopLeft : -1; p.tf = o.tintFill ? 1 : 0;
      p.cr = o.isCropped && o._crop ? [o._crop.x, o._crop.y, o._crop.width, o._crop.height].join(',') : 0;
      if (this.recipes[p.tx]) p.rc = this.recipes[p.tx];
    } else if (o.type === 'Text') {
      const s = o.style;
      p.s = o.text;
      p.st = JSON.stringify({ fontFamily: s.fontFamily, fontSize: s.fontSize, fontStyle: s.fontStyle, color: s.color,
        stroke: s.stroke, strokeThickness: s.strokeThickness, align: s.align, backgroundColor: s.backgroundColor,
        fixedWidth: s.fixedWidth, fixedHeight: s.fixedHeight,
        wordWrap: s.wordWrapWidth ? { width: s.wordWrapWidth, useAdvancedWrap: !!s.wordWrapUseAdvanced } : null,
        padding: o.padding });
      p.ls = o.lineSpacing;
    } else if (o.type === 'Graphics') {
      p.cb = o.commandBuffer;
    } else if (o.type === 'Rectangle') {
      p.w = o.width; p.h = o.height; p.fc = o.fillColor; p.fa = o.fillAlpha; p.fl = o.isFilled ? 1 : 0;
      p.sc = o.strokeColor; p.sa = o.strokeAlpha; p.lw = o.lineWidth; p.sk = o.isStroked ? 1 : 0;
    }
    return p;
  },

  sameBuf(a, b) {
    if (!a || a.length !== b.length) return false;
    for (let i = 0; i < b.length; i++) {
      const v = b[i];
      if (typeof v === 'number' ? Math.round(v * 100) / 100 !== a[i] : v !== a[i]) return false;
    }
    return true;
  },

  tick() {
    const scene = this.scene;
    if (!this.on || !scene || !Net.conn || !Net.conn.open) return;
    // si la wifi no da abasto, se espera: lo que cambie se manda junto en el siguiente
    const dc = Net.conn.dataChannel;
    if (dc && dc.bufferedAmount > 256 * 1024) return;
    const out = {};
    let n = 0;
    const seen = new Set(), ord = [];
    // los contenedores (p. ej. el selector de personaje del menu) se aplanan: sus hijos van como
    // objetos sueltos con la posicion, visibilidad y profundidad del contenedor
    const flat = [];
    for (const o of scene.children.list) {
      if (o.type === 'Container') {
        for (const ch of o.list) { ch._mParent = o; flat.push(ch); }
      } else flat.push(o);
    }
    for (const o of flat) {
      if (!o.type || o.mirrorSkip) continue;
      if (o.type !== 'Image' && o.type !== 'Sprite' && o.type !== 'Text' && o.type !== 'Graphics' && o.type !== 'Rectangle') continue;
      let id = o.__nid;
      if (!id) id = o.__nid = ++this.nextId;
      seen.add(id); ord.push(id);
      let p;
      try { p = this.props(o); } catch (e) { continue; }
      const par = o._mParent;
      if (par && !par.parentContainer) {
        p.x = this.r2(p.x + par.x); p.y = this.r2(p.y + par.y);
        p.v = p.v && par.visible ? 1 : 0; p.a = this.r2(p.a * par.alpha); p.d = par.depth;
      }
      const prev = this.last.get(id);
      let d = null;
      if (p.cb) {
        const same = prev && this.sameBuf(prev.cb, p.cb);
        p.cb = same ? prev.cb : p.cb.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
        if (!same) (d || (d = {})).cb = p.cb;
      }
      if (!prev) d = Object.assign(d || {}, p);
      else for (const k in p) if (k !== 'cb' && prev[k] !== p[k]) (d || (d = {}))[k] = p[k];
      if (d) { out[id] = d; n++; }
      this.last.set(id, p);
    }
    const gone = [];
    for (const id of this.last.keys()) if (!seen.has(id)) gone.push(id);
    for (const id of gone) this.last.delete(id);
    const os = ord.join(',');
    const m = { t: 'f' };
    // desplazamiento de la camara (el menu la mueve al pasar al fondo del coop)
    const cm = scene.cameras.main;
    const cs = this.r2(cm.scrollX + CFG.OX) + ',' + this.r2(cm.scrollY + CFG.OY);
    if (cs !== this.cam) { this.cam = cs; m.cam = cs.split(',').map(Number); }
    if (n) m.o = out;
    if (gone.length) m.x = gone;
    if (os !== this.ord) { m.ord = ord; this.ord = os; }
    if (this.ev.length) { m.e = this.ev; this.ev = []; }
    if (m.o || m.x || m.ord || m.e || m.cam) {
      // mensajes muy grandes (la primera foto de la escena) en trozos: algunos navegadores
      // limitan el tamano de cada mensaje
      if (m.o && n > 20 && JSON.stringify(m.o).length > 40000) {
        let part = {}, size = 0;
        for (const id in m.o) {
          const len = JSON.stringify(m.o[id]).length;
          if (size + len > 30000 && size > 0) { Net.send({ t: 'f', o: part }); part = {}; size = 0; }
          part[id] = m.o[id]; size += len;
        }
        m.o = part;
      }
      Net.send(m);
      this.stats.msgs++;
    }
  },
};

// Textura ampliada con franjas en espejo (la misma funcion en el anfitrion y en el invitado)
function buildExtTexture(scene, key, top, bottom, OX, OY) {
  const e = OY / 2, ex = OX / 2;
  const k = key + '_ext';
  if (scene.textures.exists(k)) return k;
  if (!scene.textures.exists(key)) return null;
  const src = scene.textures.get(key).getSourceImage();
  const w = src.width, h = src.height;
  const H = h + e * (top + bottom);
  const ct = scene.textures.createCanvas(k, w + 2 * ex, H);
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

// ---------------- invitado ----------------
// Recibe la descripcion de la escena y la reproduce en su propia escena de Phaser
class MirrorView {
  constructor(scene) {
    this.scene = scene;
    this.objs = new Map();
    this.hostOX = CFG.OX; this.hostOY = CFG.OY;
    this.radio = null;
  }

  reset(m) {
    for (const o of this.objs.values()) o.destroy();
    this.objs.clear();
    if (m) { this.hostOX = m.ox || 0; this.hostOY = m.oy || 0; this.hostScene = m.sc || 'Game'; }
    this.scene.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    this.stopRadio();
  }

  create(p) {
    const s = this.scene;
    switch (p.k) {
      case 'Image': case 'Sprite': return s.add.image(0, 0, '__DEFAULT');
      case 'Text': return s.add.text(0, 0, '', {});
      case 'Graphics': return s.add.graphics();
      case 'Rectangle': return s.add.rectangle(0, 0, 1, 1, 0xffffff, 1);
      default: return null;
    }
  }

  texture(o, p) {
    const s = this.scene;
    const tx = 'tx' in p ? p.tx : o._tx, fr = 'fr' in p ? p.fr : o._fr;
    o._tx = tx; o._fr = fr;
    if (!s.textures.exists(tx) && p.rc) buildExtTexture(s, p.rc[0], p.rc[1], p.rc[2], this.hostOX, this.hostOY);
    if (!s.textures.exists(tx)) { o.setTexture('__MISSING'); o._missing = true; return; }
    o._missing = false;
    o.setTexture(tx, fr === '__BASE' ? undefined : fr);
  }

  apply(o, p) {
    if ('tx' in p || 'fr' in p) this.texture(o, p);
    if ('sf' in p || 'sfy' in p) o.setScrollFactor('sf' in p ? p.sf : o.scrollFactorX, 'sfy' in p ? p.sfy : o.scrollFactorY);
    if ('x' in p) o._hx = p.x;
    if ('y' in p) o._hy = p.y;
    // lo fijo en pantalla (marcador) estaba colocado con las franjas del anfitrion
    o.x = (o._hx || 0) + (o.scrollFactorX === 0 ? CFG.OX - this.hostOX : 0);
    o.y = (o._hy || 0) + (o.scrollFactorY === 0 ? CFG.OY - this.hostOY : 0);
    if ('a' in p) o.setAlpha(p.a);
    if ('d' in p) o.setDepth(p.d);
    if ('v' in p) o.setVisible(!!p.v);
    if ('sx' in p) o.scaleX = p.sx;
    if ('sy' in p) o.scaleY = p.sy;
    if ('r' in p) o.rotation = p.r;
    if ('bm' in p) o.setBlendMode(p.bm);
    if ('st' in p && o.setStyle) { try { o.setStyle(JSON.parse(p.st)); } catch (e) {} }
    if ('ls' in p && o.setLineSpacing) o.setLineSpacing(p.ls);
    if ('s' in p && o.setText) o.setText(p.s);
    if (('ox' in p || 'oy' in p) && o.setOrigin) o.setOrigin('ox' in p ? p.ox : o.originX, 'oy' in p ? p.oy : o.originY);
    if (('fx' in p || 'fy' in p) && o.setFlip) o.setFlip('fx' in p ? !!p.fx : o.flipX, 'fy' in p ? !!p.fy : o.flipY);
    if ('tn' in p || 'tf' in p) {
      const tn = 'tn' in p ? p.tn : o._tn, tf = 'tf' in p ? p.tf : o._tf;
      o._tn = tn; o._tf = tf;
      if (o.setTint) {
        if (tn === undefined || tn < 0) o.clearTint();
        else if (tf) o.setTintFill(tn);
        else o.setTint(tn);
      }
    }
    if ('cr' in p && o.setCrop) {
      if (!p.cr) o.setCrop();
      else { const c = String(p.cr).split(',').map(Number); o.setCrop(c[0], c[1], c[2], c[3]); }
    }
    if ('cb' in p && o.commandBuffer) o.commandBuffer = p.cb.slice();
    if (o.type === 'Rectangle') {
      if ('w' in p || 'h' in p) o.setSize('w' in p ? p.w : o.width, 'h' in p ? p.h : o.height);
      if ('fc' in p || 'fa' in p || 'fl' in p) {
        o._fc = 'fc' in p ? p.fc : o._fc; o._fa = 'fa' in p ? p.fa : o._fa; o._fl = 'fl' in p ? p.fl : o._fl;
        if (o._fl) o.setFillStyle(o._fc, o._fa); else o.setFillStyle();
      }
      if ('sc' in p || 'sa' in p || 'lw' in p || 'sk' in p) {
        o._sc = 'sc' in p ? p.sc : o._sc; o._sa = 'sa' in p ? p.sa : o._sa; o._lw = 'lw' in p ? p.lw : o._lw; o._sk = 'sk' in p ? p.sk : o._sk;
        if (o._sk) o.setStrokeStyle(o._lw, o._sc, o._sa); else o.setStrokeStyle();
      }
    }
  }

  // un objeto que falle no puede tumbar al resto de la escena: se apunta el error y se sigue
  err(where, e, p) {
    this.errors = (this.errors || 0) + 1;
    const msg = where + ': ' + (e && e.message ? e.message : e) + (p && p.tx ? ' [' + p.tx + ']' : p && p.k ? ' [' + p.k + ']' : '');
    if (msg !== this.lastErr) {
      this.lastErr = msg;
      try { Net.send({ t: 'err', msg: msg.slice(0, 200) }); } catch (e2) {}
    }
  }

  frame(m) {
    this.frames = (this.frames || 0) + 1;
    if (m.cam) this.scene.cameras.main.setScroll(-CFG.OX + m.cam[0], -CFG.OY + m.cam[1]);
    if (m.o) {
      for (const id in m.o) {
        const p = m.o[id];
        let o = this.objs.get(id);
        if (!o) {
          try { o = this.create(p); } catch (e) { this.err('crear', e, p); o = null; }
          if (!o) { this.lostSome = true; continue; }
          o.__nid = id;
          this.objs.set(id, o);
        }
        try { this.apply(o, p); } catch (e) { this.err('aplicar', e, p); }
      }
    }
    if (m.x) for (const id of m.x) { const o = this.objs.get(String(id)); if (o) { o.destroy(); this.objs.delete(String(id)); } }
    if (m.ord) try {
      // mismo orden de dibujo que en el anfitrion (dentro de la misma profundidad)
      const list = this.scene.children.list;
      const mine = [];
      for (const id of m.ord) { const o = this.objs.get(String(id)); if (o) mine.push(o); }
      const others = list.filter((o) => !o.__nid);
      list.length = 0;
      list.push(...mine, ...others);
      this.scene.children.queueDepthSort();
    } catch (e) { this.err('orden', e); }
    if (m.e) for (const e of m.e) { try { this.event(e); } catch (er) { this.err('evento ' + e[0], er); } }
    // llegan cambios de objetos que no tenemos: se pide la escena entera (como mucho 1 vez/s)
    if (this.lostSome) {
      this.lostSome = false;
      const now = performance.now();
      if (!(now - (this.rsT || 0) < 1000)) { this.rsT = now; Net.send({ t: 'rs' }); }
    }
  }

  event(e) {
    const s = this.scene;
    switch (e[0]) {
      case 'sfx': Sfx.play(s, e[1], e[2]); break;
      case 'music': if (e[1]) Music.play(s, e[1]); else Music.stop(); break;
      case 'mvol': if (Music.current) Music.current.setVolume(Volume.musicLevel() * e[1]); break;
      case 'radio':
        if (e[1] === 1) { this.stopRadio(); if (s.cache.audio.exists('sfx_radio')) { this.radio = s.sound.add('sfx_radio', { volume: Volume.sfxLevel() }); this.radio.play(); } }
        else if (e[1] === 0) this.stopRadio();
        else if (this.radio) { if (e[1] === 'p') this.radio.pause(); else this.radio.resume(); }
        break;
      case 'shake': s.cameras.main.shake(e[1], e[2]); break;
      case 'flash': s.cameras.main.flash(e[1], e[2], e[3], e[4]); break;
      case 'tpause': Touch.setPaused(!!e[1]); break;
      default: break;
    }
  }

  stopRadio() {
    if (this.radio) { try { this.radio.stop(); this.radio.destroy(); } catch (e) {} }
    this.radio = null;
  }
}
