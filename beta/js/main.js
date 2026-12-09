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
  scene: [BootScene, MenuScene, PadSetupScene, LevelSelectScene, GameScene, NetGuestScene],
});

// El movil puede tardar en dar el tamano real de la pantalla (al girarlo, al abrir como app o al
// volver a ella desde segundo plano): se vuelve a medir varias veces para que el juego ocupe todo
// el hueco y quede centrado
{
  const refit = () => { try { window.scrollTo(0, 0); game.scale.refresh(); } catch (e) {} };   // iOS a veces deja la pagina desplazada al girar
  const later = () => { refit(); for (const ms of [150, 500, 1200, 2500]) setTimeout(refit, ms); };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', later);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', later);
  window.addEventListener('pageshow', later);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(); });
  later();
  // en el movil, si el hueco tiene otra forma que la del arranque (p. ej. se abrio en vertical,
  // o el sistema aun no habia girado la pantalla), se recarga estando en el menu para adaptarse.
  // El contador evita bucles, pero se pone a cero en cuanto el formato cuadra, para que vuelva a
  // funcionar la siguiente vez (antes se agotaba y habia que cerrar la app)
  if (CFG.TOUCH) {
    const check = () => {
      let n = 0; try { n = Number(sessionStorage.getItem('burbujas.refit') || 0); } catch (e) {}
      const inMenu = game.scene.isActive('Menu') || game.scene.isActive('Boot');
      const v = CFG.viewSize();
      if (CFG.OY !== 0 || v.w < v.h) return;                 // en vertical se espera a que la giren
      if (Math.abs(CFG.autoOX() - CFG.OX) > 8) {
        if (n < 3 && inMenu) { try { sessionStorage.setItem('burbujas.refit', String(n + 1)); } catch (e) {} location.reload(); }
      } else { try { sessionStorage.setItem('burbujas.refit', '0'); } catch (e) {} }
    };
    setTimeout(check, 900);
    setTimeout(check, 2500);
    let tq = 0;
    const soon = () => { clearTimeout(tq); tq = setTimeout(check, 1300); };
    window.addEventListener('resize', soon);
    window.addEventListener('orientationchange', soon);
    window.addEventListener('pageshow', soon);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  }
}
