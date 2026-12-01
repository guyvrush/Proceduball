// Musica y efectos. El gestor de sonido de Phaser es global, asi que la musica
// sigue sonando al cambiar de escena y solo cambia si se pide otra pista.
const Music = {
  current: null,
  key: null,
  play(scene, key) {
    if (this.key === key && this.current) return;
    this.stop();
    if (!scene.cache.audio.exists(key)) return;
    this.key = key;
    this.current = scene.sound.add(key, { loop: true, volume: CFG.MUSIC_VOLUME });
    if (scene.sound.locked) {
      // el navegador aun no deja sonar audio: en cuanto lo permita, arranca
      scene.sound.once('unlocked', () => { if (this.current && this.key === key) this.current.play(); });
    } else {
      this.current.play();
    }
  },
  stop() {
    if (this.current) { this.current.stop(); this.current.destroy(); }
    this.current = null;
    this.key = null;
  },
};

const Sfx = {
  play(scene, key, volume) {
    if (!scene.cache.audio.exists(key) || scene.sound.locked) return;
    scene.sound.play(key, { volume: CFG.SFX_VOLUME * (volume === undefined ? 1 : volume) });
  },
};
