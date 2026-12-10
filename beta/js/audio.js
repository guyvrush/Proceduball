// Musica y efectos. El gestor de sonido de Phaser es global, asi que la musica
// sigue sonando al cambiar de escena y solo cambia si se pide otra pista.
// Volumen elegido por el jugador (0-100 %, de 10 en 10), aparte para musica y efectos.
// Se guarda en el navegador y multiplica los volumenes base de config.js.
const Volume = {
  music: 100, sfx: 100,
  load() {
    try {
      const v = JSON.parse(localStorage.getItem('burbujas.volume') || '{}');
      if (v.music >= 0) this.music = v.music;
      if (v.sfx >= 0) this.sfx = v.sfx;
    } catch (e) { /* por defecto */ }
  },
  save() { try { localStorage.setItem('burbujas.volume', JSON.stringify({ music: this.music, sfx: this.sfx })); } catch (e) {} },
  // sube o baja 10 (dir -1 / 1); sin direccion da la vuelta: 100 -> 0
  step(kind, dir) {
    const v = this[kind] + 10 * (dir || 1);
    this[kind] = dir ? Math.max(0, Math.min(100, v)) : (v > 100 ? 0 : v);
    this.save();
    if (kind === 'music' && Music.current) Music.current.setVolume(this.musicLevel());
  },
  musicLevel() { return CFG.MUSIC_VOLUME * this.music / 100; },
  sfxLevel() { return CFG.SFX_VOLUME * this.sfx / 100; },
};
Volume.load();

const Music = {
  current: null,
  key: null,
  play(scene, key) {
    if (typeof Mirror !== 'undefined') Mirror.event('music', key);    // coop inalambrico: suena tambien en el invitado
    if (this.key === key && this.current) return;
    this.stop();
    if (!scene.cache.audio.exists(key)) return;
    this.key = key;
    this.current = scene.sound.add(key, { loop: true, volume: Volume.musicLevel() });
    if (scene.sound.locked) {
      // el navegador aun no deja sonar audio: en cuanto lo permita, arranca
      scene.sound.once('unlocked', () => { if (this.current && this.key === key) this.current.play(); });
    } else {
      this.current.play();
    }
  },
  stop() {
    if (typeof Mirror !== 'undefined') Mirror.event('music', null);
    if (this.current) { this.current.stop(); this.current.destroy(); }
    this.current = null;
    this.key = null;
  },
};

const Sfx = {
  play(scene, key, volume) {
    if (typeof Mirror !== 'undefined') Mirror.event('sfx', key, volume);
    if (!scene.cache.audio.exists(key) || scene.sound.locked) return;
    if (Volume.sfx <= 0) return;
    scene.sound.play(key, { volume: Volume.sfxLevel() * (volume === undefined ? 1 : volume) });
  },
};
