// Configurar mando: pide pulsar cada control y graba que boton o eje es.
// Sirve para mandos que el navegador no reconoce (pasa en Linux) y deja una
// asignacion guardada por modelo de mando.
class PadSetupScene extends Phaser.Scene {
  constructor() {
    super('PadSetup');
  }

  create() {
    Controls.attach(this);
    Touch.setMode('menu');
    const font = { fontFamily: 'Consolas, "Courier New", monospace', color: '#ffffff' };
    const cx = CFG.W / 2;
    this.cameras.main.setScroll(-CFG.OX, -CFG.OY);
    this.add.text(cx, 50, 'CONFIGURAR MANDO', { ...font, fontSize: '40px', fontStyle: 'bold', color: '#ffd23f' }).setOrigin(0.5);
    this.padText = this.add.text(cx, 100, '', { ...font, fontSize: '16px', color: '#9aa4b2', align: 'center' }).setOrigin(0.5);
    this.prompt = this.add.text(cx, 200, '', { ...font, fontSize: '28px', align: 'center' }).setOrigin(0.5);
    this.progress = this.add.text(cx, 250, '', { ...font, fontSize: '16px', color: '#9aa4b2' }).setOrigin(0.5);
    this.debug = this.add.text(cx, 340, '', { ...font, fontSize: '14px', color: '#5b6573', align: 'center' }).setOrigin(0.5);
    this.add.text(cx, 500, 'ESC: cancelar    R: volver a la configuración por defecto', { ...font, fontSize: '14px', color: '#5b6573' }).setOrigin(0.5);

    this.steps = [
      { key: 'fire', text: 'Aprieta el GATILLO DERECHO\n(RT / R2) — disparar', kind: 'press' },
      { key: 'jump', text: 'Pulsa A (Xbox) / X (PlayStation)\n— saltar', kind: 'press' },
      { key: 'dash', text: 'Pulsa R1 (RB)\n— dash / deslizarse', kind: 'press' },
      { key: 'melee', text: 'Pulsa X (Xbox) / Cuadrado\n— navajazo', kind: 'press' },
      { key: 'back', text: 'Pulsa B (Xbox) / Círculo\n— atrás en los menús', kind: 'press' },
      { key: 'pause', text: 'Pulsa START / OPTIONS\n— pausa', kind: 'press' },
      { key: 'lx', text: 'Mueve el stick IZQUIERDO\nhacia la DERECHA', kind: 'axis' },
      { key: 'ly', text: 'Mueve el stick IZQUIERDO\nhacia ARRIBA', kind: 'axis', up: true },
      { key: 'rx', text: 'Mueve el stick DERECHO\nhacia la DERECHA', kind: 'axis' },
      { key: 'ry', text: 'Mueve el stick DERECHO\nhacia ARRIBA', kind: 'axis', up: true },
    ];
    this.step = 0;
    this.result = {};
    this.base = null;      // estado en reposo al empezar cada paso
    this.waitRelease = 0;
    this.pad = null;
    this.rKey = this.input.keyboard.addKey('R');
  }

  update(time, delta) {
    const c = Controls.poll();
    const raw = Controls.raw();
    if (c.back && !raw.some((r) => r.buttons.some((v) => v > 0.5))) { this.scene.start('Menu', { options: true }); return; }

    if (!raw.length) {
      this.padText.setText('No se detecta ningún mando: conéctalo y pulsa un botón');
      this.prompt.setText('');
      return;
    }
    const r = raw[0];
    this.pad = r.pad;
    this.padText.setText(r.id + '\n(mapeo: ' + (r.mapping || 'no estándar') + (Controls.isCustom(r.pad) ? ', configurado a mano' : '') + ')');
    this.debug.setText('Botones pulsados: ' + (r.buttons.map((v, i) => (v > 0.5 ? i : null)).filter((x) => x !== null).join(' ') || '—')
      + '\nEjes: ' + r.axes.map((v, i) => i + ':' + v.toFixed(1)).join('  '));

    if (Phaser.Input.Keyboard.JustDown(this.rKey)) {
      Controls.resetBinding(r.pad);
      Toast.show('Mando restablecido a la configuración por defecto', 2000);
      this.scene.start('Menu', { options: true });
      return;
    }

    const st = this.steps[this.step];
    this.prompt.setText(st.text);
    this.progress.setText('Paso ' + (this.step + 1) + ' de ' + this.steps.length);

    // esperar a que se suelte todo y tomar el reposo
    const busy = r.buttons.some((v) => v > 0.3);
    if (!this.base) {
      if (busy) { this.waitRelease = 0; return; }
      this.waitRelease += delta;
      if (this.waitRelease > 250) this.base = { buttons: r.buttons.slice(), axes: r.axes.slice() };
      return;
    }

    // detectar el cambio mas grande respecto al reposo
    let best = null;
    if (st.kind === 'press') {
      r.buttons.forEach((v, i) => { if (v > 0.6 && this.base.buttons[i] < 0.3 && (!best || v > best.d)) best = { d: v, bind: { b: i } }; });
    }
    r.axes.forEach((v, i) => {
      const d = v - this.base.axes[i];
      if (Math.abs(d) > 0.6 && (!best || Math.abs(d) > best.d)) {
        best = { d: Math.abs(d), bind: st.kind === 'press' ? { a: i, p: Math.sign(d) } : { a: i, s: Math.sign(d) * (st.up ? -1 : 1) } };
      }
    });
    if (!best) return;

    this.result[st.key] = st.key === 'fire' ? [best.bind] : best.bind;
    this.step++;
    this.base = null;
    this.waitRelease = 0;
    if (this.step >= this.steps.length) {
      Controls.saveBinding(r.pad, this.result);
      Toast.show('Mando configurado', 2000);
      this.scene.start('Menu', { options: true });
    }
  }
}
