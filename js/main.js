Touch.init();
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: CFG.W,
  height: CFG.H + 2 * CFG.OY,
  backgroundColor: '#0b0e14',
  pixelArt: true,             // escalado sin suavizar: pixeles nitidos
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, PadSetupScene, GameScene],
});
