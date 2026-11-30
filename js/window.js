// Ventana: pantalla completa y tamanos de ventana.
// El juego siempre se escala para llenar la ventana (Phaser.Scale.FIT), asi
// que tambien se puede estirar arrastrando el borde de la ventana.
const WindowSize = {
  KEY: 'burbujas.window',

  // Tamanos de CFG.WINDOW_SIZES que caben en la pantalla
  sizes() {
    const aw = screen.availWidth, ah = screen.availHeight;
    const fit = CFG.WINDOW_SIZES.filter(([w, h]) => w <= aw - 16 && h <= ah - 40);
    return fit.length ? fit : [CFG.WINDOW_SIZES[0]];
  },

  isFullscreen() {
    return !!document.fullscreenElement || (window.innerHeight === screen.height && window.innerWidth === screen.width);
  },

  // Cambia el area de juego a w x h (sin contar el marco de la ventana)
  apply(w, h) {
    const dw = Math.max(0, window.outerWidth - window.innerWidth);
    const dh = Math.max(0, window.outerHeight - window.innerHeight);
    try {
      window.resizeTo(w + dw, h + dh);
      window.moveTo(Math.max(0, Math.round((screen.availWidth - w - dw) / 2)), Math.max(0, Math.round((screen.availHeight - h - dh) / 2)));
    } catch (e) { /* el navegador no lo permite */ }
  },

  // Recupera el ultimo tamano elegido al arrancar
  restore() {
    try {
      const s = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      if (s && !this.isFullscreen()) this.apply(s[0], s[1]);
    } catch (e) {}
  },

  step(scene, dir) {
    const go = () => {
      const list = this.sizes();
      // el tamano de la lista mas parecido al actual
      let idx = 0, best = Infinity;
      list.forEach(([w], i) => { const d = Math.abs(w - window.innerWidth); if (d < best) { best = d; idx = i; } });
      const [w, h] = list[(idx + dir + list.length) % list.length];
      const before = window.innerWidth;
      this.apply(w, h);
      try { localStorage.setItem(this.KEY, JSON.stringify([w, h])); } catch (e) {}
      Toast.show('Ventana ' + w + ' × ' + h);
      setTimeout(() => {
        if (window.innerWidth === before && w !== before) Toast.show('Este navegador no deja cambiar el tamaño:\narrastra el borde de la ventana', 3000);
      }, 400);
    };
    if (scene.scale.isFullscreen) { scene.scale.stopFullscreen(); setTimeout(go, 300); } else go();
  },

  handle(scene, c) {
    if (c.fullscreen) {
      if (!scene.scale.isFullscreen) scene.scale.once('fullscreenfailed', () => Toast.show('Pulsa F o F11 para pantalla completa', 2500));
      scene.scale.toggleFullscreen();
    }
    if (c.winSize) this.step(scene, c.winSize);
  },
};

// Aviso breve en pantalla, independiente de la escena
const Toast = {
  el: null,
  timer: 0,
  show(text, ms) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);background:rgba(0,0,0,.8);color:#fff;'
        + 'font:16px Consolas,monospace;padding:8px 16px;border:2px solid #fff;white-space:pre;text-align:center;z-index:9;pointer-events:none';
      document.body.appendChild(this.el);
    }
    this.el.textContent = text;
    this.el.style.display = 'block';
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.el.style.display = 'none'; }, ms || 1500);
  },
};
