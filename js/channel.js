// Canal de esta copia del juego: 'oficial' o 'beta'. Lo escribe el script de publicacion.
// La beta guarda sus opciones y records aparte (prefijo 'beta:'), para que probar cosas
// no toque la partida de la version oficial aunque compartan navegador.
window.CHANNEL = 'oficial';
// Version publicada: se anade a las URL de los recursos para que al actualizar no se usen
// imagenes o codigo viejos guardados en la cache del navegador.
window.BUILD = '2.2.4';
(function () {
  if (window.CHANNEL !== 'beta') return;
  const ls = window.localStorage;
  const P = 'beta:';
  const st = {
    getItem: (k) => ls.getItem(P + k),
    setItem: (k, v) => ls.setItem(P + k, v),
    removeItem: (k) => ls.removeItem(P + k),
    clear: () => { for (let i = ls.length - 1; i >= 0; i--) { const k = ls.key(i); if (k && k.startsWith(P)) ls.removeItem(k); } },
  };
  try { Object.defineProperty(window, 'localStorage', { value: st, configurable: true }); } catch (e) { /* sin separar */ }
})();
