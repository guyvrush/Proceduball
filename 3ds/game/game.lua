-- Partida (port de js/scenes/GameScene.js). Logica en coordenadas del juego web (960x540);
-- se dibuja en la pantalla de arriba y el marcador va en la pantalla tactil de abajo.
local CFG = require("cfg")
local META = require("meta")
local G = require("gfx")
local A = require("snd")
local I = require("input")
local U = require("util")
local Save = require("save")

local unpack = unpack or table.unpack
local clamp, sign, rnd, irnd, pick, lerp = U.clamp, U.sign, U.rnd, U.irnd, U.pick, U.lerp
local hypot, atan2 = U.hypot, U.atan2
local SM = META.sprite
local AIM_ANGLES = META.AIM_ANGLES
local VERT = #AIM_ANGLES - 1        -- indice del apuntado vertical (0-based como en el juego web)
local function aimAngle(i) return AIM_ANGLES[i + 1] end

local Game = {}
Game.__index = Game

-- Varios jugadores: self.player es el jugador "en curso" y sus datos propios (arpon,
-- corazones, vidas y puntos) se leen y escriben a traves de self como en el port de un jugador.
local PK = { shot = true, hearts = true, continues = true, score = true }
local MT = {
  __index = function(t, k)
    if PK[k] then local p = rawget(t, "player"); return p and p[k] end
    return Game[k]
  end,
  __newindex = function(t, k, v)
    if PK[k] then rawget(t, "player")[k] = v else rawset(t, k, v) end
  end,
}

-- setup: { players = { { char = "hero" }, { char = "jedi", cpu = true } } }
function Game.new(app, level, setup)
  local self = setmetatable({}, MT)
  self.app = app
  self.firstLevel = level or 1
  self.setup = setup or { players = { { char = "hero" } } }
  self:create()
  return self
end

function Game:makePlayer(i, d)
  return { idx = i, cpu = d.cpu and true or false, char = CFG.CHARS[d.char or "hero"] and d.char or "hero",
    shot = nil, hearts = CFG.LIVES, continues = CFG.CONTINUES, score = 0, downT = 0, out = false,
    x = CFG.W / 2, inv = 0, hurt = 0, face = 1, poseT = 0, walkDist = 0, moving = false, aimIdx = nil, shotIdx = nil,
    h = 0, vy = 0, vx = 0, air = false, land = 0, flashT = 0, flashX = 0, flashY = 0, dashT = -1, dashCd = 0, dashDir = 1,
    slashT = 0, slashCd = 0, fistT = 0, fistCd = 0, comboT = 0, fistStep = 0, fistEl = 0, comboNext = 0, fistDir = 1,
    fistBuf = 0, slashHits = {}, fistHits = {}, slashDir = 1, knock = 0 }
end

function Game:coop() return #self.players > 1 end

function Game:activePlayers()
  local t = {}
  for _, p in ipairs(self.players) do if not p.out and not (p.downT > 0) then t[#t + 1] = p end end
  return t
end

-- el que esta mas cerca de x (para que los ataques apunten a alguien)
function Game:nearestPlayer(x)
  local best
  for _, p in ipairs(self:activePlayers()) do
    if not best or math.abs(p.x - x) < math.abs(best.x - x) then best = p end
  end
  return best or self.player
end

-- a quien persigue el jefe: cambia cada pocos segundos entre los que juegan
function Game:targetPlayer(dt)
  local act = self:activePlayers()
  if #act == 0 then return self.target or self.players[1] end
  self.targetT = (self.targetT or 0) - dt
  local ok = false
  for _, p in ipairs(act) do if p == self.target then ok = true end end
  if not ok or self.targetT <= 0 then
    self.target = act[math.random(#act)]
    self.targetT = rnd(3, 6)
  end
  return self.target
end

-- textura del personaje (el prota usa los nombres sin prefijo)
function Game:ck(key, p)
  local c = (p or self.player).char
  if c == "hero" or not key then return key end
  local k = c .. "_" .. key
  if SM[k] or G.has(k) then return k end
  return key
end

function Game:pmeta(key) return SM[self:ck(key)] or SM[key] end

function Game:charCfg(p) return CFG.CHARS[(p or self.player).char] end

function Game:respawn(p)
  p.hearts = CFG.LIVES
  p.inv = CFG.START_INVULNERABLE + 0.6
  p.hurt, p.poseT, p.downT = 0, 0, 0
  p.h, p.vy, p.vx, p.air, p.land, p.knock = 0, 0, 0, false, 0, 0
  p.dashT, p.slashT, p.dashSlash, p.fistT = -1, 0, false, 0
  self:spark(p.x, CFG.FLOOR - 40, 0xffffff, 12)
end

-- vidas al empezar un acto (todos a tope) o entre fases del mismo acto en coop (el
-- eliminado vuelve con una vida)
function Game:refillLives(actEnd)
  for _, p in ipairs(self.players) do
    if actEnd then p.continues, p.hearts, p.out, p.downT = CFG.CONTINUES, CFG.LIVES, false, 0
    elseif p.out then p.continues, p.hearts, p.out, p.downT = 1, CFG.LIVES, false, 0 end
  end
end

function Game:create()
  self.level = self.firstLevel
  self.players = {}
  for i, d in ipairs(self.setup.players) do self.players[i] = self:makePlayer(i, d) end
  self.player = self.players[1]
  self.target = self.player
  self.fballs, self.traps = {}, {}
  self.chain = { n = 0, t = 0, pop = 0 }
  self.chainScale, self.chainAlpha, self.chainShow = 1, 1, false
  self.scoreMult, self.scoreMultT = 1, 0
  self.balls, self.enemies, self.fires, self.particles, self.items = {}, {}, {}, {}, {}
  self.anims = {}         -- sprites sueltos animados (explosiones, trampas que se desvanecen)
  self.waves3 = {}        -- arcos de las ondas del radiocasete (para dibujar)
  self.seenIntros = {}
  self.seq = 0
  self.boss = nil
  self.state = "play"
  self.timer = 0
  self.paused = false
  self.time = 0           -- ms desde el principio
  self.timers = {}
  self.shakeT, self.shakeDur, self.shakeI = 0, 0, 0
  self.flashT, self.flashDur, self.flashC = 0, 0, { 1, 1, 1 }
  self.banner, self.subBanner, self.bannerTime, self.bannerY = "", "", 0, nil
  self.workers = {}
  self.bgKey, self.groundKey, self.frontKey, self.bgAct = nil, CFG.GROUND, nil, nil
  self.pauseSel = 1
  self:startLevel()
end

-- ---------------------------------------------------------------------------
-- Utilidades de escena
-- ---------------------------------------------------------------------------
function Game:shake(ms, intensity)
  if ms / 1000 >= self.shakeT then
    self.shakeT, self.shakeDur, self.shakeI = ms / 1000, ms / 1000, intensity
  end
end

function Game:flash(ms, r, g, b)
  self.flashT, self.flashDur, self.flashC = ms / 1000, ms / 1000, { r / 255, g / 255, b / 255 }
end

function Game:after(ms, fn)
  self.timers[#self.timers + 1] = { t = ms / 1000, fn = fn }
end

function Game:updateTimers(dt)
  local i = 1
  while i <= #self.timers do
    local t = self.timers[i]
    t.t = t.t - dt
    if t.t <= 0 then table.remove(self.timers, i); t.fn() else i = i + 1 end
  end
end

function Game:showBanner(text, sub, seconds)
  self.banner = text
  self.subBanner = sub or ""
  self.bannerTime = seconds or math.huge
end

-- ---------------------------------------------------------------------------
-- Niveles
-- ---------------------------------------------------------------------------
function Game:startLevel()
  self.fires = {}
  self.items = {}
  self:destroyBoss()
  self.balls = {}
  self.enemies = {}
  self.seq = 0
  self.levelT = 0
  self.lastMitosis = -99
  -- jugadores repartidos por el suelo (los caidos vuelven con los corazones llenos)
  local inGame = {}
  for _, q in ipairs(self.players) do if not q.out then inGame[#inGame + 1] = q end end
  for _, q in ipairs(self.players) do
    if q.downT > 0 then q.downT = 0; q.hearts = CFG.LIVES end
    q.shot = nil
    local slot = 1
    for j, r in ipairs(inGame) do if r == q then slot = j end end
    q.x = #self.players > 1 and CFG.W * slot / (#inGame + 1) or CFG.W / 2
    q.face = (#self.players > 1 and slot == 1) and 1 or q.face
    q.inv = CFG.START_INVULNERABLE
    q.hurt, q.poseT = 0, 0
    q.h, q.vy, q.vx, q.air, q.land, q.knock = 0, 0, 0, false, 0, 0
    q.dashT, q.dashCd, q.slashT, q.dashSlash = -1, 0, 0, false
    q.fistT, q.fistCd, q.comboT = 0, 0, 0
  end
  self.player = inGame[1] or self.players[1]
  self.target = self.player
  self.state = "play"
  self:setBackground()
  local key = CFG.key(self.level)
  self.rules = CFG.LEVEL_RULES[key] or {}
  self.pops = { [0] = 0, 0, 0, 0 }
  self.dropped = false
  self.waves = CFG.ENEMY_WAVES[key]
  self.fwaves = CFG.FBALL_WAVES[key]
  self.fballT = self.fwaves and self.fwaves.FIRST or 0
  self:clearFballs(); self:clearTraps()
  self.enemyT = self.waves and self.waves.FIRST or 0
  A.music(CFG.isBossLevel(self.level) and "music_boss" or "music_level")

  if self.finaleLevel ~= self.level then self.finaleDone = false end
  if CFG.isBossLevel(self.level) and self.finaleDone and CFG.FINALE and CFG.actOf(self.level) == CFG.FINALE.ACT then
    -- si pierdes una vida contra el jefe final, vuelves directamente a el
    self.bgKey, self.groundKey, self.bgAct = CFG.FINALE.BG, CFG.FINALE.GROUND, nil
    self:createBoss("final")
    self:showBanner("¡JEFE FINAL!", self.boss.cfg.NAME, 1.8)
  elseif CFG.isBossLevel(self.level) then
    self:createBoss()
    self:showBanner(CFG.actName(self.level), "¡JEFE! · " .. self.boss.cfg.NAME, 1.8)
  else
    local sizes = CFG.levelBalls(self.level)
    self.refSize = math.max(unpack(sizes))
    local speed = math.min(1 + 0.04 * (self.level - 1), 1.5)
    for i, size in ipairs(sizes) do
      self.seq = self.seq + 1
      self.balls[#self.balls + 1] = { x = CFG.W * i / (#sizes + 1), y = CFG.TOP + 110,
        vx = CFG.BALL_SPEED_X * speed * ((i - 1) % 2 == 1 and -1 or 1), vy = 0, size = size,
        base = CFG.BALL_SPEED_X * speed, age = 0, seq = self.seq }
    end
    self:showBanner(CFG.actName(self.level), "", 1.4)
  end
  if CFG.INTROS[key] and not self.seenIntros[key] then
    self.seenIntros[key] = true
    self:showIntro(CFG.INTROS[key])
  end
end

function Game:showIntro(info)
  self.state = "intro"
  self.intro = info
  self.introWait = 0.5
end

function Game:setBackground()
  local act = CFG.actInfo(self.level)
  self.bgInfo = act and G.has(act.bg) and act or nil
  if self.bgAct == act and self.bgKey then return end
  self.bgAct = act
  self.bgKey = self.bgInfo and act.bg or nil
  self.groundKey = (self.bgInfo and act.ground and G.has(act.ground)) and act.ground or CFG.GROUND
  self.frontKey = (self.bgInfo and act.front and G.has(act.front)) and act.front or nil
  self.furnKey = (self.bgInfo and act.furn and G.has(act.furn)) and act.furn or nil
  self.facadeKey = (self.bgInfo and act.facade and G.has(act.facade)) and act.facade or nil
  self.workers = {}
  for _, w in ipairs((self.bgInfo and act.workers) or {}) do
    local wk = { v = w.v, c = w.c, pre = w.back and "citb" or "cit", type = w.type or "worker", pose = "sit",
      next = rnd(1, 4), cheer = 0, kind = nil, x = w.x, y = w.y, flip = w.flip, scale = act.workerScale or 2 }
    if w.type == "citizen" then
      local ox = (w.back and CFG.CITIZEN_BACK_OX or CFG.CITIZEN_OX)[w.c]
      local butt = (w.back and CFG.CITIZEN_BACK_BUTT or CFG.CITIZEN_BUTT)[w.c]
      wk.px = ox
      wk.y = w.y + butt + 1
    end
    self.workers[#self.workers + 1] = wk
  end
end

function Game:updateWorkers(dt)
  for _, w in ipairs(self.workers) do
    if w.type == "citizen" then
      local f = 0
      if w.cheer > 0 then
        w.cheer = w.cheer - dt
        f = w.kind == "fist" and (math.floor(w.cheer / 0.14) % 2 == 1 and 2 or 1) or 2
      end
      w.tex = w.pre .. w.c .. "_" .. f
    elseif w.type == "waiter" then
      local f = 0
      if w.cheer > 0 then
        w.cheer = w.cheer - dt
        f = w.kind == "fist" and 3 or (math.floor(w.cheer / 0.11) % 2 == 1 and 1 or 2)
      end
      w.tex = "waiter" .. f
    else
      if w.cheer > 0 then
        w.cheer = w.cheer - dt
        w.pose = w.kind == "fist" and (math.floor(w.cheer / 0.14) % 2 == 1 and "fist" or "sit") or "arms"
        if w.cheer <= 0 then w.pose = "sit"; w.next = rnd(1, 3) end
      else
        w.next = w.next - dt
        if w.next <= 0 then
          w.pose = w.pose == "lean" and "sit" or "lean"
          w.next = w.pose == "lean" and rnd(0.8, 2.5) or rnd(1.5, 5)
        end
      end
      w.tex = "wf" .. w.v .. "_" .. w.pose
    end
  end
end

function Game:cheer(n)
  local pool = {}
  for _, w in ipairs(self.workers) do if w.type ~= "waiter" then pool[#pool + 1] = w end end
  U.shuffle(pool)
  for i = 1, math.min(n, #pool) do
    local w = pool[i]
    w.kind = math.random() < 0.5 and "fist" or "arms"
    w.cheer = rnd(0.7, 1.1)
  end
  for _, w in ipairs(self.workers) do
    if w.type == "waiter" and w.cheer <= 0.3 then
      w.kind = math.random() < 0.25 and "fist" or "clap"
      w.cheer = rnd(0.9, 1.3)
    end
  end
end

function Game:levelCleared(bonus)
  self.state = "clear"
  for _, e in ipairs(self.enemies) do self:spark(e.x, CFG.FLOOR - 30, 0xffffff, 8) end
  self.enemies = {}
  self.timer = bonus > 1000 and 2.6 or 1.6
  self:addScore(bonus)
  self:showBanner("¡NIVEL SUPERADO!", "+" .. bonus .. " puntos")
end

-- ---------------------------------------------------------------------------
-- Bucle
-- ---------------------------------------------------------------------------
function Game:update(dt, c)
  dt = math.min(dt, 0.034)
  self.time = self.time + dt * 1000
  local time = self.time
  if self.shakeT > 0 then self.shakeT = self.shakeT - dt end
  if self.flashT > 0 then self.flashT = self.flashT - dt end

  -- menu de controles abierto desde la pausa
  if self.sub then
    if self.sub:update(dt, c) == "done" then self.sub = nil end
    return
  end

  -- el choque de punos sigue animandose aunque la fase nueva empiece con su cartel
  if self.bump and not self.paused then self:updateBump(dt) end

  if self.state == "over" then
    if c.confirm or c.fire or self.app.tapped then
      self.level = (CFG.actOf(self.level) - 1) * CFG.BOSS_EVERY + 1
      for _, q in ipairs(self.players) do q.hearts, q.continues, q.score, q.out, q.downT = CFG.LIVES, CFG.CONTINUES, 0, false, 0 end
      self:startLevel()
    elseif c.quit or c.back then
      self.app:goMenu(); return
    end
    self:updateParticles(dt); self:updateWorkers(dt)
    return
  end
  if self.state == "end" then
    if c.confirm or c.back or c.fire or self.app.tapped then self.app:goMenu(); return end
    self:updateParticles(dt); self:updateWorkers(dt)
    return
  end
  if self.state == "down" then
    self.timer = self.timer - dt
    self:updateParticles(dt)
    if self.timer <= 0 then self.player.hearts = CFG.LIVES; self:startLevel() end
    return
  end
  if self.state == "intro" then
    self.introWait = self.introWait - dt
    if self.introWait <= 0 and (c.any or self.app.tapped) then
      self.intro = nil
      self.state = "play"
      A.sfx("sfx_accept")
    end
    self:updateWorkers(dt)
    return
  end

  if self.state == "bump" then
    self:updateParticles(dt); self:updateWorkers(dt)
    return
  end
  if c.pause and not self.bump then self:setPaused(not self.paused) end
  if self.paused then self:updatePause(c); return end

  self:updateTimers(dt)
  if self.bannerTime ~= math.huge then
    self.bannerTime = self.bannerTime - dt
    if self.bannerTime <= 0 then self:showBanner("", "") end
  end

  self:updateParticles(dt)
  self:updateWorkers(dt)
  self:updateAnims(dt)

  if self.state == "clear" then
    self.timer = self.timer - dt
    if self.boss then self:updateBoss(dt, time) end
    if #self.enemies > 0 then self:updateEnemies(dt, time) end
    if self.timer <= 0 then self:nextLevel() end
    return
  end

  for _, p in ipairs(self.players) do
    self.player = p
    if not p.out then
      if p.downT > 0 then
        p.downT = p.downT - dt
        if p.downT <= 0 then self:respawn(p) end
      else
        local pc = c
        if p.cpu then pc = self:botControls(p, dt) end
        self:updatePlayer(pc, dt)
        self:updateShot(dt)
      end
    end
  end
  self.player = self:targetPlayer(dt)
  self.levelT = self.levelT + dt
  self:updateBalls(dt)
  self:updateEnemies(dt, time)
  self:updateFires(dt, time)
  self:updateItems(dt, time)
  if self.boss then self:updateBoss(dt, time) end
  self:updatePracticeBalls(dt)
  if #self.fballs > 0 then self:updateFballs(dt, time) end
  self:updateTraps(dt, time)
  self:updateChain(dt)
  for _, p in ipairs(self:activePlayers()) do self.player = p; self:checkCollisions() end
  self.player = self.target or self.players[1]
end

-- fase siguiente. Al empezar un acto nuevo todos vuelven a tener las vidas a tope; en coop,
-- entre fases del mismo acto el eliminado vuelve con una vida, y tras un jefe se chocan los punos
function Game:nextLevel()
  local actEnd = CFG.isBossLevel(self.level)
  self:refillLives(actEnd)
  if actEnd and self:coop() then self:startBump(); return end
  self.level = self.level + 1
  self:startLevel()
end

-- Pausa: menu en la pantalla tactil (y con botones)
Game.PAUSE_Y0, Game.PAUSE_DY = 66, 36
Game.PAUSE_ITEMS = { "CONTINUAR", "SONIDO", "CONTROLES", "SALIR AL MENÚ" }

function Game:setPaused(on)
  self.paused = on
  self.pauseSel = 1
  for _, o in ipairs(self.traps) do
    if o.snd then o.snd:setVolume(on and 0 or A.sfxVol()) end
  end
  A.pauseMusic(on)
end

function Game:pausePick(i)
  A.sfx("sfx_accept")
  if i == 1 then self:setPaused(false)
  elseif i == 2 then self.sub = require("sound").new(self.app, true)
  elseif i == 3 then self.sub = require("controls").new(self.app, true)
  elseif i == 4 then self:clearTraps(); self.app:goMenu() end
end

function Game:updatePause(c)
  local n = #Game.PAUSE_ITEMS
  if c.navUp then self.pauseSel = (self.pauseSel - 2) % n + 1; A.sfx("sfx_move", 0.7) end
  if c.navDown then self.pauseSel = self.pauseSel % n + 1; A.sfx("sfx_move", 0.7) end
  if c.confirm then self:pausePick(self.pauseSel)
  elseif c.quit then self:pausePick(4)
  elseif c.back then self:setPaused(false) end
end

-- toques en la pantalla de abajo
function Game:touch(x, y)
  if self.sub then if self.sub.touch then self.sub:touch(x, y) end return end
  if self.paused then
    for i = 1, #Game.PAUSE_ITEMS do
      local by = Game.PAUSE_Y0 + (i - 1) * Game.PAUSE_DY - 16
      if y >= by and y < by + Game.PAUSE_DY and x >= 18 and x < 302 then self.pauseSel = i; self:pausePick(i); return end
    end
    return
  end
  if self.state == "play" and not self.bump and y >= 196 and x >= 218 then self:setPaused(true); return end   -- boton de pausa
  if self.state == "over" or self.state == "end" or self.state == "intro" then self.app.tapped = true end
end

-- el resto de la partida, por partes
require("game_player")(Game)
require("game_balls")(Game)
require("game_boss")(Game)
require("game_traps")(Game)
require("game_draw")(Game)
require("game_bot")(Game)
require("game_bump")(Game)

return Game
