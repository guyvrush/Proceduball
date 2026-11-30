Touch.init();
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: CFG.W + 2 * CFG.OX,
  height: CFG.H + 2 * CFG.OY,
  backgroundColor: '#0b0e14',
  pixelArt: true,             // escalado sin suavizar: pixeles nitidos
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, PadSetupScene, GameScene],
});

// El movil puede tardar en dar el tamano real de la pantalla (al girarlo o al abrir como app):
// se vuelve a medir varias veces para que el juego ocupe todo el alto
{
  const refit = () => { try { game.scale.refresh(); } catch (e) {} };
  const later = () => { refit(); setTimeout(refit, 150); setTimeout(refit, 500); setTimeout(refit, 1200); };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', later);
  later();
}
