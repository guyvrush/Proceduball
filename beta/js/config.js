// Ajustes del juego. Casi todo lo que se quiera retocar (velocidades, tamanos,
// niveles, boss) esta aqui para no tener que tocar la logica.
const CFG = {
  TITLE: 'PROCEDU BALL',
  W: 960,
  H: 540,
  TOP: 8,                    // techo de la zona de juego (debajo del marcador)
  FLOOR: 496,                 // suelo

  LIVES: 3,                   // corazones por vida
  CONTINUES: 3,               // vidas: al perderlas todas, Game Over y vuelta al inicio del acto
  // varios jugadores: color de cada uno (marcador y etiqueta Pn) y tinte del sprite mientras
  // no tengan personaje propio (el P1 sin tinte)
  // personajes: mismas mecanicas, distinto aspecto (texturas con prefijo, salvo el prota)
  CHARS: {
    hero: { bump: { key: 'bump_hero', fallback: 'menu_w_hero2', right: true }, name: 'PROTA', trail: 0xffffff },
    // bump: arte de la transicion entre fases del coop (choque de punos). key: imagen definitiva
    // (aun por hacer), fallback: la del menu mientras tanto; right: si en el dibujo mira a la derecha
    jedi: { bump: { key: 'bump_jedi', fallback: 'menu_w_it', right: false }, name: 'IT', trail: 0x7fd4ff, overlap: 9, sfxSlash: 'sfx_saber', sfxDashSlash: 'sfx_saber2', sfxSlashVol: 0.4, sfxFist: 'sfx_force', sfxFist2: 'sfx_force2', sfxFistVol: 0.6 },   // piernas con faldones algo mas grandes: el torso las solapa mas
  },
  PLAYER_COLORS: ['#ffd23f', '#5fd7ff', '#ff7ab6', '#7dff7a'],
  PLAYER_TINTS: [null, 0x9fd8ff, 0xffb0d0, 0xb8ffb0],
  PLAYER_SPEED: 200,          // px/s
  WALK_STRIDE: 85,            // px que avanza en un ciclo de 8 pasos: mas alto = pasos mas lentos
                              // (40 = pies totalmente clavados; por encima deslizan un poco)
  PLAYER_W: 28,               // caja de colision del jugador
  PLAYER_H: 69,
  HURT_TIME: 1,               // s de invulnerabilidad (parpadeo) y SIN poder disparar tras un golpe
  START_INVULNERABLE: 1,      // s de invulnerabilidad al empezar un nivel (si puede disparar)
  SHOOT_POSE_TIME: 0.22,      // s que se mantiene la pose de disparo
  JUMP_SPEED: 560,            // px/s de impulso del salto (A del mando / Z)
  JUMP_GRAVITY: 1500,         // px/s2: altura = JUMP_SPEED^2 / (2 * JUMP_GRAVITY) ~ 105 px
  LAND_TIME: 0.16,            // s agachado al aterrizar (moverse o saltar lo corta)
  AIR_CONTROL: 3.2,           // rapidez con la que se corrige la direccion en el aire
  AIR_MAX: 0.8,               // velocidad lateral maxima en el aire (x PLAYER_SPEED)
  // Al recibir fuego (bola de fuego o llamarada) sale despedido en sentido contrario
  BURN_KNOCK: { VX: 290, VY: 470 },
  // Corazon que puede soltar una bola al romperse
  HEART_DROP: { CHANCE: 0.05, STAY: 4, BLINK: 2 },
  DEMO_END_AFTER_BOSS: true,
  DEMO_LAST_ACT: 2,           // la demo termina al vencer al boss de este acto (los anteriores siguen al acto siguiente)

  // Mensajes que se muestran al empezar una fase (una vez por partida) y esperan a un boton
  INTROS: {
    '1-1': {
      title: '¡MITOSIS!',
      text: 'Rompe rápido las azules y las rojas:\nsi tardas, se dividen.',
      balls: true,
    },
    '2-1': {
      title: '¡A NAVAJAZOS!',
      text: 'Vienen a por ti por el suelo.\nNavaja: X · CUADRADO · tecla X',
      touchText: 'Vienen a por ti por el suelo.\nUsa el botón del cuchillo.',
      icons: [{ key: 'minion0', label: 'ENEMIGO' }, { key: 'slash2', label: 'NAVAJA' }],
    },
    '2-3': {
      title: '¡EL CABEZÓN!',
      text: 'Esquiva sus saltos.\nDale cuando flote quieto.',
      icons: [{ key: 'boss2_j2', label: 'SALTA' }, { key: 'boss2_p2', label: 'SUELTA ENEMIGOS' }],
    },
    '3-3': {
      title: '¡A PUÑETAZO LIMPIO!',
      text: 'Devuélvele sus balones a golpes.\nPuños: B · CÍRCULO · tecla B',
      touchText: 'Devuélvele sus balones a golpes\ncon el botón del puño.',
      icons: [{ key: 'combo2', label: 'PUÑO' }, { key: 'fball0', label: 'BALÓN', h: 52 }],
    },
  },


  // Ataque cuerpo a cuerpo (navaja): hacia donde mira el jugador
  //   TIME: lo que dura el golpe; HIT_FROM/HIT_TO: ventana en la que hace dano; REACH: alcance (px)
  MELEE: { TIME: 0.3, HIT_FROM: 0.06, HIT_TO: 0.22, REACH: 56, HEIGHT: 60, COOLDOWN: 0.12, KNOCK: 170 },

  // Enemigos de tierra por fase ('acto-fase'): cada EVERY s (aleatorio) entra uno por un lado, MAX a la vez
  ENEMY_WAVES: {
    '2-1': { EVERY: [4.5, 7.5], MAX: 2, FIRST: 2.5 },
    '2-2': { EVERY: [4.5, 7.5], MAX: 2, FIRST: 2.5 },   // igual que la 2-1: para hacerse con el control
  },
  // Minions: andan hacia el jugador y, a HOP_DIST px, dan un saltito para chocarse con el;
  // tras chocar rebotan hacia atras (BOUNCE) y esperan HOP_EVERY s antes de volver a saltar
  ENEMY: { HP: 1, SPEED: [62, 88], W: 24, H: 40, POINTS: 150, HURT: 0.25,
    HOP_DIST: 70, HOP_VY: 300, HOP_VX: 190, GRAVITY: 1100, BOUNCE_VX: 220, BOUNCE_VY: 200, HOP_EVERY: 0.9 },

  // Dash / deslizarse por el suelo (R1, o Shift / L en teclado)
  //   FRAMES: duracion de cada sprite dash0..dash4 (s)
  //   SPEED: velocidad mientras corre y se desliza; FADE_FROM: frame desde el que frena
  //   HITBOX: altura de la caja de golpe por frame (fraccion de PLAYER_H), para pasar por debajo de las bolas
  //   COOLDOWN: espera tras terminar antes de poder repetir
  DASH: { FRAMES: [0.06, 0.08, 0.26, 0.12, 0.10], SPEED: 440, FADE_FROM: 3, HITBOX: [0.85, 0.6, 0.42, 0.62, 0.85], WIDTH: 1.3, COOLDOWN: 0.25 },
  // Navajazo durante el dash (boton de cuchillo mientras te deslizas): corte a ras de suelo hacia delante
  DASH_SLASH: { REACH: 74, BACK: 8, HEIGHT: 34 },

  // Volumen (0-1)
  MUSIC_VOLUME: 0.55,
  SFX_VOLUME: 0.8,

  // Reglas especiales por fase ('acto-fase')
  //   mitosisSizes: tamanos que hacen mitosis en esa fase (0 amarilla, 1 verde, 2 roja, 3 azul)
  //   dropBall: cuando se han roto 'count' bolas de tamano 'size', cae una bola nueva desde arriba
  LEVEL_RULES: {
    '1-2': { dropBall: { afterPops: { size: 2, count: 2 }, size: 3 } },
  },  // tras vencer al primer boss: pantalla de fin de la demo

  SHOT_SPEED: 430,            // px/s del arpon
  // Cadena del arpon: ondula como una serpiente detras de la punta (solo
  // visual; la colision sigue siendo la linea recta)
  CHAIN: { AMP: 8, WAVELEN: 48, SPEED: 11, TAIL: 34 },
  AIM_STICK: 0.5,             // cuanto hay que empujar el stick derecho para apuntar
  // Los angulos de apuntado y la boca del canon de cada sprite estan en js/sprites.js

  GRAVITY: 520,
  BALL_SPEED_X: 115,
  // De la mas pequena (0) a la mas grande (3)
  BALL_RADIUS: [12, 21, 35, 53],
  BALL_BOUNCE: [115, 175, 245, 320],   // altura de rebote en px
  BALL_POINTS: [40, 30, 20, 10],
  BALL_COLOR: [0xffd23f, 0x3bceac, 0xee4266, 0x7b6cf6],

  // Imprevisibilidad del rebote en el suelo: la velocidad lateral se
  // multiplica por un valor al azar entre estos dos, y la altura del bote
  // varia +/- este porcentaje.
  BOUNCE_VX: [0.65, 1.35],
  BOUNCE_H: 0.15,

  // Mitosis: una bola que lleva este tiempo sin romperse tiembla (squash &
  // stretch) y se divide en dos del mismo tamano.
  // GAP: segundos minimos entre una mitosis y la siguiente (de cualquier bola). Si hay varias
  // bolas esperando, va primero la de numero mas bajo (las hijas se numeran al nacer).
  MITOSIS: {
    EVERY: 7,                 // s sin romperse
    WOBBLE: 0.9,              // s de aviso temblando antes de dividirse
    // Tope de "carga" en pantalla, medido en bolas grandes (las mas grandes
    // con las que empieza la fase): una grande vale 1, el tamano siguiente 1/2,
    // el siguiente 1/4... (lo que sale al romper una grande sigue valiendo 1 en
    // total). Una bola solo se divide si al hacerlo no se pasa del tope.
    CAP: 4,                   // tope en la fase 1
    CAP_PER_LEVEL: 1,         // +1 en cada fase
    SIZES: [2, 3],            // tamanos que hacen mitosis: solo las azules y las rojas
    SIZES_BY_ACT: {},         // excepciones por acto (p. ej. { 3: [1, 2, 3] })
    GAP: 3,                   // s minimos entre dos mitosis
  },

  // Actos: cada acto son 2 fases y una tercera con boss, en el mismo escenario.
  // Fondo (480x268, se muestra a 2x ocupando toda la pantalla) y trabajadores
  // sentados en sus mesas (x, y = pies en pantalla; v = aspecto 0-4).
  // Los actos sin definir repiten el ultimo.
  ACTS: [
    // workerScale: tamano de los trabajadores (1 = pixel a pixel) segun lo lejos que esten las mesas
    { bg: 'bg_act1', workerScale: 1, workers: [{ x: 481, y: 496, v: 0 }, { x: 544, y: 496, v: 2 }, { x: 607, y: 496, v: 3 }] },
    // Acto 2: terraza del bar Envasium (la gente sentada y el camarero iran como sprites)
    // front: capa con los brazos/respaldos de las sillas que se dibujan por delante de los clientes
    { bg: 'bg_act2', front: 'bg_act2_front', workerScale: 1, workers: [
      { x: 30, y: 494, type: 'waiter' },   // camarero de pie a la izquierda, junto a las mesas
      // clientes sentados en las sillas frontales (2, 4, 11 y 15 del mapa). c = cual de los 5;
      // flip = mira a la izquierda; x = su espalda (sobre el respaldo); y = altura del asiento
      { x: 52, y: 472, type: 'citizen', c: 2 },
      { x: 158, y: 472, type: 'citizen', c: 0 },
      { x: 704, y: 472, type: 'citizen', c: 1, flip: true },
      { x: 955, y: 472, type: 'citizen', c: 4, flip: true },
      // de espaldas (back) en las sillas traseras 5, 6, 8, 10 y 13: el respaldo les tapa la espalda
      { x: 270, y: 472, type: 'citizen', c: 3, back: true, flip: true },
      { x: 310, y: 472, type: 'citizen', c: 1, back: true },
      { x: 456, y: 472, type: 'citizen', c: 4, back: true },
      { x: 606, y: 472, type: 'citizen', c: 2, back: true },
      { x: 840, y: 472, type: 'citizen', c: 0, back: true, flip: true },
    ] },
    // Acto 3: el estadio (de momento solo en la beta). ground: franja de cesped propia
    { bg: 'bg_act3', ground: 'ground_act3', workerScale: 1, workers: [] },
  ],
  // px desde la izquierda hasta la espalda de cada cliente sentado (punto que va sobre la silla)
  CITIZEN_OX: [4.9, 5.8, 6.0, 6.6, 6.6],
  // px desde el culo hasta el borde inferior del sprite (para apoyarlo en el asiento)
  CITIZEN_BUTT: [8, 11, 10, 9, 9],
  // lo mismo para los clientes de espaldas
  CITIZEN_BACK_OX: [8.6, 6.2, 7.1, 7.7, 6.2],
  CITIZEN_BACK_BUTT: [4, 6, 5, 7, 6],
  TORSO_OVERLAP: 3,
  GROUND: 'ground',           // franja frontal de suelo (corte de tierra) sobre la que se camina           // px que el torso tapa el pantalon al andar (sin huecos)

  // Tamanos de ventana que se recorren con V / + / - (se ignoran los que no
  // caben en la pantalla). La ventana tambien se puede estirar con el raton.
  WINDOW_SIZES: [[960, 540], [1280, 720], [1600, 900], [1920, 1080], [2560, 1440]],

  // Tamanos de las bolas con las que empieza cada nivel normal
  LEVELS: [
    [2],
    [3],
    [2, 2],
    [3],          // 2-2: una sola bola azul (y los minions)
    [3],          // 3-1: una bola azul (y balones de practica)
    [3, 3, 2],
  ],

  // Coop (2 o mas jugadores): algo mas de dificultad para compensar
  COOP: {
    MITOSIS_EVERY: 5,         // s sin romperse antes de dividirse (7 en single player)
    FIRE_RATE: 1.2,           // demonio: 20% mas de bolas de fuego
    BREED_EXTRA: 2,           // cabezon: minions de mas en cada tanda
    FBALL_RATE: 1.2,          // vomitabalones: 20% mas de balones
  },

  // --- Boss -----------------------------------------------------------------
  BOSS_EVERY: 3,              // niveles 3, 6, 9... son de boss
  BOSS: {
    NAME: 'DEMONIO',
    HP: 30,                   // impactos de arpon necesarios
    SCALE: 2,                 // cada pixel del sprite = 2 px en pantalla
    Y: 182,                   // altura media a la que flota (centro)
    Y_AMP: 52,                // cuanto sube y baja (usa la mitad superior de la pantalla)
    SPEED: 95,                // px/s de lado a lado
    MARGIN: 110,              // no se acerca mas que esto a los bordes
    SPIT_MIN: 2.0,            // s entre escupitajos de fuego (aleatorio entre min y max)
    SPIT_MAX: 3.4,
    RAGE_AT: 0.3,             // con este % de vida o menos empieza a bajar al suelo
    RAGE_SPIT_FACTOR: 0.7,    // en modo furia escupe mas a menudo
    SLAM_MIN: 4,              // s entre bajadas al suelo (aleatorio)
    SLAM_MAX: 7,
    SLAM_WARN: 0.55,          // s de aviso (tiembla) antes de bajar
    SLAM_DOWN: 0.6,           // s en bajar
    FLAME_TIME: 1.6,          // s que duran las llamaradas
    SLAM_UP: 0.9,             // s en volver a subir
    FLAME_ANGLE: 0,           // llamaradas paralelas al suelo
    FLAME_HEIGHT: 38,         // px sobre el suelo a los que salen (altura del jugador; se esquivan saltando)
    POINTS_HIT: 10,
    POINTS_KILL: 2000,
  },

  // Boss del acto 2 (fase 2-3): la cabeza. Ciclo: vuela rapido de lado a lado -> flota
  // buscando sitio -> 3 saltos pesados para caerte encima -> revolotea nervioso (dificil
  // de acertar) -> se para flotando (vulnerable) -> vuelve a saltar. Cada 20% de vida
  // que pierde hace fuerza y suelta un chorro de minions de peluche.
  BOSS2: {
    NAME: 'EL CABEZÓN',
    HP: 40,
    SCALE: 1.7,
    Y: 235,                   // altura (de la barbilla) a la que vuela (la cabeza queda bajo la barra de vida)
    DART_TIME: 1.8, DART_SPEED: 560,           // vuelo rapido de lado a lado
    SEEK_TIME: 0.9,                            // flota buscando donde empezar
    JUMPS: 3,
    JUMP_HEIGHT: 330,         // altura de los saltos (px de pantalla)
    JUMP_DX: 170,             // recorrido maximo en x por salto (va a por ti)
    GRAVITY: 1500,
    SQUASH_TIME: 0.16,        // agacharse antes de cada salto
    IMPACT_HOLD: 0.14,        // se queda aplastado en el suelo
    FLUTTER_TIME: 2.2, FLUTTER_SPEED: 420,     // revoloteo nervioso
    REST_TIME: 2.4,                            // flota quieto: momento vulnerable
    BREED_EVERY: 0.2,         // cada 20% de vida perdida se reproduce
    BREED_MINIONS: 4,
    MARGIN: 90,
    POINTS_HIT: 10,
    POINTS_KILL: 3000,
    // tamano visible de cada frame (pixeles del sprite) para la caja de choque
    DIMS: { j0: [80, 92], j1: [89, 70], j2: [72, 104], j3: [76, 96], j4: [76, 108], j5: [90, 51], p0: [78, 94], p1: [78, 94], p2: [77, 97], p3: [78, 96], p4: [80, 94] },
  },
  // Boss del acto 3 (fase 3-3): la cabeza que vomita balones. Vuela rapido por la mitad de
  // arriba y escupe balones que rebotan por toda la pantalla. Arpon o navaja: revientan el
  // balon. Punetazo o patada: lo devuelves; si le da al boss le quita un 10%. Cada arponazo
  // directo al boss solo le quita un 2%.
  BOSS3: {
    NAME: 'EL VOMITABALONES',
    HP: 50,
    SCALE: 1.7,
    Y_MIN: 235, Y_MAX: 295,   // altura de la barbilla: siempre en la mitad de arriba
    MOVE_SPEED: 560,
    MOVE_TIME: [1.1, 1.9],    // vuela de un sitio a otro este rato antes de vomitar
    VOMIT: [0.07, 0.12, 0.16, 0.12, 0.12, 0.28],   // duracion de cada frame del vomito (v0..v5): fluido, sin pararse en cada mueca
    MAX_BALLS: 4,
    BALL_SPEED: 330,
    BALL_SCALE: 2.42,
    BALL_R: 23,               // radio del balon en pantalla
    DEFLECT_SPEED: 1.35,      // al devolverlo va mas rapido, directo al boss
    DEFLECT_DMG: 5,           // 10% de la vida
    SHOT_DMG: 1,              // 2% de la vida
    MARGIN: 80,
    POINTS_HIT: 10,
    POINTS_KILL: 4000,
    // Trampas que vomita en vez de un balon (cada vez mas a menudo segun pierde vida):
    // bomba TLU (si la golpeas te explota; si no, explota a los 3 s), viga "Lamas" (cae de
    // pie y vuelca hacia ti: apartate con un dash) y radiocasete (ondas a ras de suelo: salta).
    TRAPS: {
      CHANCE: [0.2, 0.55],    // probabilidad de trampa con toda la vida -> casi sin vida
      KINDS: ['bomb', 'beam', 'radio'],
      BOMB: { FUSE: 3, SWELL: 0.45, RADIUS: 72, SCALE: 2, GRAVITY: 2000, BOUNCE: 0.3 },   // cae a plomo y da rebotitos de metal; SWELL: lo que tarda en hincharse
      BEAM: { LEN: 240, SCALE: 1, OUT: 0.8, STAND: 0.55, TOPPLE: 0.7, LIE: 1.0, GRAVITY: 1400 },
      RADIO: { SCALE: 1, PLAY: 7.2, EVERY: 1.4, SPEED: 330, WAVE_H: 34, GRAVITY: 900, DUCK: 0.25 },   // suena 7,2 s (y baja la musica); una onda cada EVERY
    },
  },

  // Punetazos y patadas (desde el acto 3): B del mando / circulo / tecla B.
  // Combo de 4 golpes pulsando seguido: derecha, izquierda, derecha y patada. En el aire,
  // patada voladora. Cada paso: sus frames, cuanto dura cada uno y en cual golpea.
  FIST: {
    STEPS: [
      { frames: ['combo0', 'combo1', 'combo2'], dur: [0.05, 0.05, 0.11], hit: 2, REACH: 48, TOP: 74, BOT: 38 },
      { frames: ['combo3', 'combo4', 'combo5'], dur: [0.05, 0.05, 0.11], hit: 2, REACH: 48, TOP: 74, BOT: 38 },
      { frames: ['combo6', 'combo7', 'combo8'], dur: [0.05, 0.11, 0.07], hit: 1, REACH: 50, TOP: 74, BOT: 38 },
      { frames: ['combo9', 'combo10', 'combo11'], dur: [0.08, 0.15, 0.09], hit: 1, REACH: 66, TOP: 86, BOT: 16, finisher: true },
    ],
    AIR: { frames: ['combo9', 'combo10'], dur: [0.06, 0.28], hit: 1, REACH: 64, TOP: 80, BOT: -6 },   // en el aire: siempre patada
    COMBO: 0.35,              // tiempo para encadenar el siguiente golpe
    BUFFER: 0.3,              // una pulsacion durante el golpe se guarda para el siguiente
    COOLDOWN: 0.15,           // tras la patada final
    FROM_ACT: 3,
  },

  // Malabares con los balones del boss: cada golpe lo congela en el aire un momento; si
  // sigues el combo le vuelves a dar. Al soltarlo (o con la patada final) sale disparado
  // hacia el boss, mas rapido cuantos mas golpes lleve.
  // Balones de practica en fases sin boss (para aprender a devolverlos)
  FBALL_WAVES: {
    '3-1': { EVERY: [5, 8], MAX: 2, FIRST: 3 },
  },

  JUGGLE: {
    HOLD: 0.45,               // lo que se queda congelado tras cada golpe
    LAUNCH_BASE: 1.35,        // velocidad de salida (x velocidad normal del balon)
    LAUNCH_PER_HIT: 0.3,      // + esto por cada golpe extra
    AIM_MAX: 0.55,            // autoapuntado: como mucho se desvia esto (rad) de la direccion del golpe
    UP: -0.12,                // sin objetivo delante sale un pelin hacia arriba
    BOSS_MAX_ANGLE: 1.4,      // si el boss esta delante y no hay que mandarlo casi vertical (80 grados), va a por el
    HOMING: 2.6,              // y lo persigue un poco (giro en rad/s) mientras siga delante
    HIT_POINTS: 100,
    CHAIN_TIME: 3,            // segundos para enlazar el multiplicador con otro golpe
    BONUS_TIME: 10,           // luego multiplica tus puntos durante este rato
  },

  // Jefe sorpresa: al derrotar al boss del acto 3 el estadio se vuelve infernal y aparece
  // el demonio final (de momento con los sprites del demonio del acto 1).
  FINALE: {
    ACT: 3,
    BG: 'bg_act3_hell', GROUND: 'ground_act3_hell',
    NAME: 'EL DEMONIO FINAL',
  },

  RUMBLE_STOMP: { ms: 450, weak: 1, strong: 1 },   // la cabeza cae al suelo

  // Bolas de fuego del boss: no se rompen; empiezan en tamano 1 (mediano)
  FIRE: {
    SIZE: 1,
    RADIUS: [10, 18],         // radio de colision de las bolas de fuego (pequena, mediana)
    BOUNCES_BIG: 4,           // rebotes en el suelo antes de encogerse
    BOUNCES_SMALL: 4,         // rebotes mas antes de apagarse
  },

  DEADZONE: 0.3,              // zona muerta del stick del mando

  // Vibracion del mando: duracion en ms e intensidad (0-1) de los motores
  // suave y fuerte.
  RUMBLE_SHOT: { ms: 40, weak: 0.35, strong: 0 },     // casi un "click"
  RUMBLE_HIT: { ms: 500, weak: 1, strong: 1 },        // al perder un corazon
  RUMBLE_BOSS_HIT: { ms: 60, weak: 0.5, strong: 0.2 },
  RUMBLE_SLAM: { ms: 350, weak: 0.4, strong: 0.9 },   // el boss golpea el suelo
  RUMBLE_BOSS_DIE: { ms: 900, weak: 1, strong: 1 },
};

function actOf(n) { return Math.ceil(n / CFG.BOSS_EVERY); }
function stageOf(n) { return ((n - 1) % CFG.BOSS_EVERY) + 1; }
function actName(n) { return 'ACTO ' + actOf(n) + '-' + stageOf(n); }
function actInfo(n) { return CFG.ACTS[Math.min(actOf(n), CFG.ACTS.length) - 1]; }

function isBossLevel(n) {
  return CFG.BOSS_EVERY > 0 && n % CFG.BOSS_EVERY === 0;
}

// Devuelve las bolas iniciales del nivel normal n (1, 2, 3...). Pasados los
// niveles definidos, sigue anadiendo bolas hasta un maximo.
function levelBalls(n) {
  // los niveles de boss no cuentan para la progresion de bolas
  const idx = CFG.BOSS_EVERY > 0 ? n - Math.floor(n / CFG.BOSS_EVERY) : n;
  if (idx <= CFG.LEVELS.length) return CFG.LEVELS[idx - 1];
  const sizes = [3, 3, 3];
  for (let i = 0; i < idx - CFG.LEVELS.length && sizes.length < 7; i++) sizes.push(2);
  return sizes;
}

// Pantallas 16:10 (Steam Deck): el juego mide 960x540 pero se anade una franja
// de OY px arriba y abajo para llenar la pantalla sin bandas negras.
// Formato elegido en OPCIONES: 'auto' (segun la ventana), '16:9' o '16:10'.
// Version beta: selector de fase en opciones y marca BETA en el menu. La oficial se juega fase a fase.
CFG.BETA = window.CHANNEL === 'beta';
// la beta llega hasta el ultimo acto en construccion; la demo oficial solo deja jugar el acto 1
CFG.DEMO_LAST_ACT = CFG.BETA ? 3 : 1;

CFG.ASPECT = (() => { try { return localStorage.getItem('burbujas.aspect') || 'auto'; } catch (e) { return 'auto'; } })();
CFG.autoOY = () => {
  // en el movil siempre se juega en horizontal: nunca franjas arriba/abajo. Antes, si la app se
  // abria con el telefono aun en vertical, salia un formato "alto" que luego quedaba con bandas
  // negras a los lados al girarlo
  if (CFG.TOUCH) return 0;
  let a = window.innerWidth / Math.max(1, window.innerHeight);
  // ventana (casi) a pantalla completa: manda la forma de la pantalla
  if (screen.width && screen.height && window.innerWidth >= screen.width * 0.9 && window.innerHeight >= screen.height * 0.85) {
    a = Math.min(a, screen.width / screen.height);
  }
  if (!(a < 1.7)) return 0;
  return Math.min(30, Math.max(0, Math.round((CFG.W / a - CFG.H) / 4) * 2));
};
// en pantallas tactiles (movil) el formato siempre es automatico
// Version movil = pantalla tactil Y abierta desde la web (GitHub Pages / artifact).
// En PC y Steam Deck los lanzadores sirven el juego en localhost: ahi siempre mando/teclado,
// aunque la Deck tenga pantalla tactil, y nunca marcos laterales.
CFG.LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
CFG.TOUCH = !CFG.LOCAL && (navigator.maxTouchPoints || 0) > 0 && window.matchMedia('(pointer: coarse)').matches;
if (CFG.TOUCH) CFG.ASPECT = 'auto';
CFG.OY = (() => {
  if (CFG.ASPECT === '16:10') return 30;
  if (CFG.ASPECT === '16:9') return 0;
  return CFG.autoOY();
})();
// Pantallas mas alargadas que 16:9 (moviles como el iPhone 14 Pro, ~19.5:9): el juego
// sigue midiendo 960 de ancho y se anade una franja de OX px a cada lado con el fondo prolongado.
// Medidas reales del hueco donde se dibuja el juego (en el movil puede no coincidir con la pantalla)
CFG.viewSize = () => {
  const el = document.getElementById('game');
  const r = el ? el.getBoundingClientRect() : null;
  const w = (r && r.width) || document.documentElement.clientWidth || window.innerWidth;
  const h = (r && r.height) || document.documentElement.clientHeight || window.innerHeight;
  return { w, h };
};
CFG.standalone = () => !!(navigator.standalone || (window.matchMedia && (window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches)));
CFG.autoOX = () => {
  const v = CFG.viewSize();
  let a = v.w / Math.max(1, v.h);
  // abierta como app (icono en la pantalla de inicio) ocupa toda la pantalla: se usa la forma
  // de la pantalla, que no depende de que el navegador haya terminado de medir al arrancar
  if (CFG.TOUCH && CFG.standalone() && screen.width && screen.height) {
    a = Math.max(a, Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height));
  }
  if (!(a > 1.8)) return 0;
  return Math.min(240, Math.max(0, Math.round((CFG.H * a - CFG.W) / 2)));
};
CFG.OX = CFG.TOUCH && CFG.OY === 0 ? CFG.autoOX() : 0;   // franjas laterales solo en el movil

// En AUTO, si la ventana cambia de forma estando en el menu (p. ej. al pasar a
// pantalla completa despues de cargar), se recarga para adaptar el formato.
window.addEventListener('resize', () => {
  if (CFG.ASPECT !== 'auto') return;
  clearTimeout(CFG._rz);
  CFG._rz = setTimeout(() => {
    const g = window.game;
    const inMenu = g && g.scene.isActive('Menu');
    if (inMenu && !document.fullscreenElement && (CFG.autoOY() !== CFG.OY || (CFG.TOUCH && CFG.OY === 0 && Math.abs(CFG.autoOX() - CFG.OX) > 8))) location.reload();
  }, 600);
});
