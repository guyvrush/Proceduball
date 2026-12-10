-- Ajustes del juego (copia de js/config.js del juego web). Las coordenadas son las del
-- juego web (960x540); en la 3DS se dibuja todo reducido a la pantalla de arriba.
local channel = require("channel")

local CFG = {
  TITLE = "PROCEDU BALL",
  W = 960, H = 540,
  OY = 18,                    -- franja extra arriba y abajo (la pantalla de la 3DS es 5:3)
  TOP = 8, FLOOR = 496,
  LIVES = 3, CONTINUES = 3,
  PLAYER_SPEED = 200, WALK_STRIDE = 85,
  PLAYER_W = 28, PLAYER_H = 69,
  HURT_TIME = 1, START_INVULNERABLE = 1, SHOOT_POSE_TIME = 0.22,
  JUMP_SPEED = 560, JUMP_GRAVITY = 1500, LAND_TIME = 0.16,
  AIR_CONTROL = 3.2, AIR_MAX = 0.8,
  BURN_KNOCK = { VX = 290, VY = 470 },
  HEART_DROP = { CHANCE = 0.05, STAY = 4, BLINK = 2 },
  DEMO_END_AFTER_BOSS = true,

  INTROS = {
    ["1-1"] = { title = "¡MITOSIS!", text = "Rompe rápido las azules y las rojas:\nsi tardas, se dividen.", balls = true },
    ["2-1"] = { title = "¡A NAVAJAZOS!", text = "Vienen a por ti por el suelo.\nNavaja: %melee%",
      icons = { { key = "minion0", label = "ENEMIGO" }, { key = "slash2", label = "NAVAJA" } } },
    ["2-3"] = { title = "¡EL CABEZÓN!", text = "Esquiva sus saltos.\nDale cuando flote quieto.",
      icons = { { key = "boss2_j2", label = "SALTA" }, { key = "boss2_p2", label = "SUELTA ENEMIGOS" } } },
    ["3-3"] = { title = "¡A PUÑETAZO LIMPIO!", text = "Devuélvele sus balones a golpes.\nPuños: %fist%",
      icons = { { key = "combo2", label = "PUÑO" }, { key = "fball0", label = "BALÓN", h = 52 } } },
  },

  MELEE = { TIME = 0.3, HIT_FROM = 0.06, HIT_TO = 0.22, REACH = 56, HEIGHT = 60, COOLDOWN = 0.12, KNOCK = 170 },
  ENEMY_WAVES = {
    ["2-1"] = { EVERY = { 4.5, 7.5 }, MAX = 2, FIRST = 2.5 },
    ["2-2"] = { EVERY = { 4.5, 7.5 }, MAX = 2, FIRST = 2.5 },
  },
  ENEMY = { HP = 1, SPEED = { 62, 88 }, W = 24, H = 40, POINTS = 150, HURT = 0.25,
    HOP_DIST = 70, HOP_VY = 300, HOP_VX = 190, GRAVITY = 1100, BOUNCE_VX = 220, BOUNCE_VY = 200, HOP_EVERY = 0.9 },
  DASH = { FRAMES = { 0.06, 0.08, 0.26, 0.12, 0.10 }, SPEED = 440, FADE_FROM = 3, HITBOX = { 0.85, 0.6, 0.42, 0.62, 0.85 }, WIDTH = 1.3, COOLDOWN = 0.25 },
  DASH_SLASH = { REACH = 74, BACK = 8, HEIGHT = 34 },

  MUSIC_VOLUME = 0.55, SFX_VOLUME = 0.8,

  LEVEL_RULES = {
    ["1-2"] = { dropBall = { afterPops = { size = 2, count = 2 }, size = 3 } },
  },

  SHOT_SPEED = 430,
  CHAIN = { AMP = 8, WAVELEN = 48, SPEED = 11, TAIL = 34 },
  AIM_STICK = 0.5,

  GRAVITY = 520, BALL_SPEED_X = 115,
  BALL_RADIUS = { [0] = 12, 21, 35, 53 },
  BALL_BOUNCE = { [0] = 115, 175, 245, 320 },
  BALL_POINTS = { [0] = 40, 30, 20, 10 },
  BALL_COLOR = { [0] = 0xffd23f, 0x3bceac, 0xee4266, 0x7b6cf6 },
  BOUNCE_VX = { 0.65, 1.35 }, BOUNCE_H = 0.15,

  MITOSIS = { EVERY = 7, WOBBLE = 0.9, CAP = 4, CAP_PER_LEVEL = 1, SIZES = { 2, 3 }, SIZES_BY_ACT = {}, GAP = 3 },

  ACTS = {
    { bg = "bg_act1", workerScale = 1, workers = { { x = 481, y = 496, v = 0 }, { x = 544, y = 496, v = 2 }, { x = 607, y = 496, v = 3 } } },
    { bg = "bg_act2", facade = "bg_act2_facade", furn = "bg_act2_furn", front = "bg_act2_front", workerScale = 1, workers = {
      { x = 30, y = 494, type = "waiter" },
      { x = 52, y = 472, type = "citizen", c = 2 },
      { x = 158, y = 472, type = "citizen", c = 0 },
      { x = 704, y = 472, type = "citizen", c = 1, flip = true },
      { x = 955, y = 472, type = "citizen", c = 4, flip = true },
      { x = 270, y = 472, type = "citizen", c = 3, back = true, flip = true },
      { x = 310, y = 472, type = "citizen", c = 1, back = true },
      { x = 456, y = 472, type = "citizen", c = 4, back = true },
      { x = 606, y = 472, type = "citizen", c = 2, back = true },
      { x = 840, y = 472, type = "citizen", c = 0, back = true, flip = true },
    } },
    { bg = "bg_act3", ground = "ground_act3", workerScale = 1, workers = {} },
  },
  CITIZEN_OX = { [0] = 4.9, 5.8, 6.0, 6.6, 6.6 },
  CITIZEN_BUTT = { [0] = 8, 11, 10, 9, 9 },
  CITIZEN_BACK_OX = { [0] = 8.6, 6.2, 7.1, 7.7, 6.2 },
  CITIZEN_BACK_BUTT = { [0] = 4, 6, 5, 7, 6 },
  TORSO_OVERLAP = 3,
  GROUND = "ground",

  LEVELS = { { 2 }, { 3 }, { 2, 2 }, { 3 }, { 3 }, { 3, 3, 2 } },

  BOSS_EVERY = 3,
  BOSS = {
    NAME = "DEMONIO", HP = 30, SCALE = 2, Y = 182, Y_AMP = 52, SPEED = 95, MARGIN = 110,
    SPIT_MIN = 2.0, SPIT_MAX = 3.4, RAGE_AT = 0.3, RAGE_SPIT_FACTOR = 0.7,
    SLAM_MIN = 4, SLAM_MAX = 7, SLAM_WARN = 0.55, SLAM_DOWN = 0.6, FLAME_TIME = 1.6, SLAM_UP = 0.9,
    FLAME_ANGLE = 0, FLAME_HEIGHT = 38, POINTS_HIT = 10, POINTS_KILL = 2000,
  },
  BOSS2 = {
    NAME = "EL CABEZÓN", HP = 40, SCALE = 1.7, Y = 235,
    DART_TIME = 1.8, DART_SPEED = 560, SEEK_TIME = 0.9, JUMPS = 3, JUMP_HEIGHT = 330, JUMP_DX = 170,
    GRAVITY = 1500, SQUASH_TIME = 0.16, IMPACT_HOLD = 0.14, FLUTTER_TIME = 2.2, FLUTTER_SPEED = 420,
    REST_TIME = 2.4, BREED_EVERY = 0.2, BREED_MINIONS = 4, MARGIN = 90, POINTS_HIT = 10, POINTS_KILL = 3000,
    DIMS = { j0 = { 80, 92 }, j1 = { 89, 70 }, j2 = { 72, 104 }, j3 = { 76, 96 }, j4 = { 76, 108 }, j5 = { 90, 51 }, p0 = { 78, 94 }, p1 = { 78, 94 }, p2 = { 77, 97 }, p3 = { 78, 96 }, p4 = { 80, 94 } },
  },
  BOSS3 = {
    NAME = "EL VOMITABALONES", HP = 50, SCALE = 1.7, Y_MIN = 235, Y_MAX = 295,
    MOVE_SPEED = 560, MOVE_TIME = { 1.1, 1.9 },
    VOMIT = { 0.07, 0.12, 0.16, 0.12, 0.12, 0.28 },
    MAX_BALLS = 4, BALL_SPEED = 330, BALL_SCALE = 2.42, BALL_R = 23,
    DEFLECT_SPEED = 1.35, DEFLECT_DMG = 5, SHOT_DMG = 1, MARGIN = 80, POINTS_HIT = 10, POINTS_KILL = 4000,
    TRAPS = {
      CHANCE = { 0.2, 0.55 }, KINDS = { "bomb", "beam", "radio" },
      BOMB = { FUSE = 3, SWELL = 0.45, RADIUS = 72, SCALE = 2, GRAVITY = 2000, BOUNCE = 0.3 },
      BEAM = { LEN = 240, SCALE = 1, OUT = 0.8, STAND = 0.55, TOPPLE = 0.7, LIE = 1.0, GRAVITY = 1400 },
      RADIO = { SCALE = 1, PLAY = 7.2, EVERY = 1.4, SPEED = 330, WAVE_H = 34, GRAVITY = 900, DUCK = 0.25 },
    },
  },
  -- personajes jugables. sfx*: sonidos propios; overlap: cuanto solapa el torso a las piernas
  CHARS = {
    hero = { name = "PROTA", trail = 0xffffff, face = "face" },
    jedi = { name = "IT", trail = 0x7fd4ff, face = "jedi_face", overlap = 9, sfxSlash = "sfx_saber", sfxDashSlash = "sfx_saber2",
      sfxSlashVol = 0.16, sfxFist = "sfx_force", sfxFist2 = "sfx_force2", sfxFistVol = 0.6 },
  },
  CHAR_IDS = { "hero", "jedi" },
  PLAYER_COLORS = { 0xff4a4a, 0x3fe0d0 },     -- J1 rojo, J2 turquesa (como en el selector web)
  -- coop: algo mas dificil
  COOP = { MITOSIS_EVERY = 5, FIRE_RATE = 1.2, BREED_EXTRA = 2, FBALL_RATE = 1.2 },
  FIST = {
    STEPS = {
      { frames = { "combo0", "combo1", "combo2" }, dur = { 0.05, 0.05, 0.11 }, hit = 3, REACH = 48, TOP = 74, BOT = 38 },
      { frames = { "combo3", "combo4", "combo5" }, dur = { 0.05, 0.05, 0.11 }, hit = 3, REACH = 48, TOP = 74, BOT = 38 },
      { frames = { "combo6", "combo7", "combo8" }, dur = { 0.05, 0.11, 0.07 }, hit = 2, REACH = 50, TOP = 74, BOT = 38 },
      { frames = { "combo9", "combo10", "combo11" }, dur = { 0.08, 0.15, 0.09 }, hit = 2, REACH = 66, TOP = 86, BOT = 16, finisher = true },
    },
    AIR = { frames = { "combo9", "combo10" }, dur = { 0.06, 0.28 }, hit = 2, REACH = 64, TOP = 80, BOT = -6 },
    COMBO = 0.35, BUFFER = 0.3, COOLDOWN = 0.15, FROM_ACT = 3,
  },
  FBALL_WAVES = { ["3-1"] = { EVERY = { 5, 8 }, MAX = 2, FIRST = 3 } },
  JUGGLE = { HOLD = 0.45, LAUNCH_BASE = 1.35, LAUNCH_PER_HIT = 0.3, AIM_MAX = 0.55, UP = -0.12,
    BOSS_MAX_ANGLE = 1.4, HOMING = 2.6, HIT_POINTS = 100, CHAIN_TIME = 3, BONUS_TIME = 10 },
  FINALE = { ACT = 3, BG = "bg_act3_hell", GROUND = "ground_act3_hell", NAME = "EL DEMONIO FINAL" },
  RUMBLE_STOMP = { ms = 450, weak = 1, strong = 1 },
  FIRE = { SIZE = 1, RADIUS = { [0] = 10, 18 }, BOUNCES_BIG = 4, BOUNCES_SMALL = 4 },
  DEADZONE = 0.3,
}

CFG.CHANNEL = channel.channel
CFG.VERSION = channel.version
CFG.BETA = channel.channel == "beta"
-- la beta llega hasta el ultimo acto; la demo oficial solo deja jugar el acto 1
CFG.DEMO_LAST_ACT = CFG.BETA and 3 or 1

function CFG.actOf(n) return math.ceil(n / CFG.BOSS_EVERY) end
function CFG.stageOf(n) return ((n - 1) % CFG.BOSS_EVERY) + 1 end
function CFG.actName(n) return "ACTO " .. CFG.actOf(n) .. "-" .. CFG.stageOf(n) end
function CFG.actInfo(n) return CFG.ACTS[math.min(CFG.actOf(n), #CFG.ACTS)] end
function CFG.isBossLevel(n) return CFG.BOSS_EVERY > 0 and n % CFG.BOSS_EVERY == 0 end
function CFG.key(n) return CFG.actOf(n) .. "-" .. CFG.stageOf(n) end

function CFG.levelBalls(n)
  local idx = CFG.BOSS_EVERY > 0 and n - math.floor(n / CFG.BOSS_EVERY) or n
  if idx <= #CFG.LEVELS then return CFG.LEVELS[idx] end
  local sizes = { 3, 3, 3 }
  local i = 0
  while i < idx - #CFG.LEVELS and #sizes < 7 do sizes[#sizes + 1] = 2; i = i + 1 end
  return sizes
end

return CFG
