// Carga de sprites. Todos estan en assets/sprites/<nombre>.png
const SPRITES = [
  'idle0', 'hurt', 'win', 'dead', 'back0', 'back1', 'jump', 'land', 'dash0', 'dash1', 'dash2', 'dash3', 'dash4', 'slash0', 'slash1', 'slash2', 'slash3', 'dslash0', 'dslash1', 'dslash2', 'dslash3', 'fist_g', 'fist_p', 'fist_k', 'fist_a', 'combo0', 'combo1', 'combo2', 'combo3', 'combo4', 'combo5', 'combo6', 'combo7', 'combo8', 'combo9', 'combo10', 'combo11',
  'boss3_a0', 'boss3_a1', 'boss3_a2', 'boss3_v0', 'boss3_v1', 'boss3_v2', 'boss3_v3', 'boss3_v4', 'boss3_v5', 'fball0', 'fball1', 'fball2', 'fball3', 'fball4', 'bomb0', 'bomb1', 'bombf0', 'bombf1', 'bombf2', 'bombf3', 'bombf4', 'bombf5', 'bombf6', 'bombf7', 'bombf8', 'bombf9', 'bombs0', 'bombs1', 'bombs2', 'beam', 'radio0', 'radio1', 'radiof0', 'radiof1', 'radiof2', 'radiof3', 'radiof4', 'minion0', 'minion1', 'minion2', 'minion3', 'waiter0', 'waiter1', 'waiter2', 'waiter3', 'citb0_0', 'citb0_1', 'citb0_2', 'citb1_0', 'citb1_1', 'citb1_2', 'citb2_0', 'citb2_1', 'citb2_2', 'citb3_0', 'citb3_1', 'citb3_2', 'citb4_0', 'citb4_1', 'citb4_2', 'cit0_0', 'cit0_1', 'cit0_2', 'cit1_0', 'cit1_1', 'cit1_2', 'cit2_0', 'cit2_1', 'cit2_2', 'cit3_0', 'cit3_1', 'cit3_2', 'cit4_0', 'cit4_1', 'cit4_2',
  'boss0', 'boss1', 'boss2', 'boss3',
  'boss2_j0', 'boss2_j1', 'boss2_j2', 'boss2_j3', 'boss2_j4', 'boss2_j5', 'boss2_p0', 'boss2_p1', 'boss2_p2', 'boss2_p3', 'boss2_p4',
  'flame0', 'flame1', 'flame2', 'flame3',
  'fireL0', 'fireL1', 'fireL2', 'fireS0', 'fireS1', 'fireS2',
  'breath1', 'breath2', 'bg_act1', 'bg_act2', 'bg_act2_front', 'bg_act3', 'ground_act3', 'bg_act3_hell', 'ground_act3_hell', 'ground', 'face', 'face_hurt', 'heart', 'heart_empty',
  'ball0', 'ball1', 'ball2', 'ball3', 'boss_rage', 'burn', 'menu_bg', 'logo',
];
for (let k = 0; k < 6; k++) SPRITES.push('aim' + k, 'tor' + k);
for (let i = 0; i < 8; i++) SPRITES.push('legs' + i);
SPRITES.push('torw');
// capas del fondo del menu (cielo, prota, IT y bolas sueltas)
SPRITES.push('menu_w_sky', 'menu_w_hero', 'menu_w_hero2', 'menu_w_it', 'bump_jedi', 'bump_hero', ...MENU_LAYERS.balls.map((b) => b.k));
// personajes extra: mismas poses que el prota con el prefijo del personaje (jedi_idle0...)
const CHAR_KEYS = ['idle0', 'breath1', 'breath2', 'jump', 'land', 'hurt', 'burn', 'win', 'dead', 'face', 'face_hurt', 'torw', 'back0', 'back1',
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => 'legs' + i), ...[0, 1, 2, 3, 4, 5].flatMap((i) => ['tor' + i, 'aim' + i]),
  ...[0, 1, 2, 3].flatMap((i) => ['slash' + i, 'dslash' + i]), ...[0, 1, 2, 3, 4].map((i) => 'dash' + i), ...[...Array(12).keys()].map((i) => 'combo' + i)];
for (const ch of Object.keys(CFG.CHARS)) if (ch !== 'hero') for (const k of CHAR_KEYS) SPRITES.push(ch + '_' + k);
for (const row of ['f']) for (let v = 0; v < 5; v++) for (const p of ['sit', 'lean', 'arms', 'fist']) SPRITES.push('w' + row + v + '_' + p);

class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const t = this.add.text(CFG.W / 2 + CFG.OX, CFG.H / 2 + CFG.OY, 'CARGANDO...', {
      fontFamily: 'Consolas, "Courier New", monospace', fontSize: '22px', color: '#9aa4b2',
    }).setOrigin(0.5);
    const v = window.BUILD ? '?v=' + window.BUILD : '';
    this.load.on('progress', (v) => t.setText('CARGANDO... ' + Math.round(v * 100) + '%'));
    for (const k of SPRITES) this.load.image(k, 'assets/sprites/' + k + '.png' + v);
    for (const k of ['music_menu', 'music_level', 'music_boss', 'sfx_radio']) this.load.audio(k, 'assets/audio/' + k + '.mp3' + v);
    for (const k of ['sfx_shot', 'sfx_pop', 'sfx_fire', 'sfx_move', 'sfx_accept', 'sfx_start', 'sfx_hurt', 'sfx_heart', 'sfx_dash', 'sfx_slash', 'sfx_saber', 'sfx_saber2', 'sfx_force', 'sfx_force2']) this.load.audio(k, 'assets/audio/' + k + '.wav' + v);
  }

  create() {
    WindowSize.restore();
    this.scene.start('Menu');
  }
}
