-- Bosses: demonio (acto 1 y jefe final), cabezon (acto 2), vomitabalones (acto 3) y sus balones
local CFG = require("cfg")
local G = require("gfx")
local A = require("snd")
local U = require("util")
local clamp, sign, rnd, irnd, pick, lerp = U.clamp, U.sign, U.rnd, U.irnd, U.pick, U.lerp
local hypot, atan2 = U.hypot, U.atan2

local function copy(t) local r = {} for k, v in pairs(t) do r[k] = v end return r end

return function(Game)

function Game:createBoss(kind)
  if not kind and CFG.actOf(self.level) == 2 then self:createHead(); return end
  if not kind and CFG.actOf(self.level) == 3 then self:createMouth(); return end
  local B = CFG.BOSS
  if kind == "final" then B = copy(CFG.BOSS); B.NAME = CFG.FINALE.NAME end
  self.boss = {
    kind = "demon", cfg = B,
    x = CFG.W / 2, y = -120, hp = B.HP, max = B.HP,
    dir = math.random() < 0.5 and -1 or 1,
    state = "enter", t = 0, spitT = 1.5, spat = false,
    slamT = rnd(B.SLAM_MIN * 0.5, B.SLAM_MAX * 0.5),
    flash = 0, flameLen = 0, bob = 0, tex = "boss0", alpha = 1, sx = 0,
  }
end

function Game:destroyBoss()
  if not self.boss then return end
  self.boss = nil
  self:clearFballs()
  self:clearTraps()
end

function Game:bossState(s)
  self.boss.state = s
  self.boss.t = 0
  self.boss.spat = false
end

-- puntos del sprite del demonio (72x88) en pantalla
function Game:bossPoint(px, py)
  local b = self.boss
  local s = CFG.BOSS.SCALE
  return b.x + (px - 72 / 2) * s, b.y + (py - 88 / 2) * s
end
function Game:bossMouth() return self:bossPoint(35, 74) end
function Game:bossEar(side) if side < 0 then return self:bossPoint(4, 33) end return self:bossPoint(67, 33) end

function Game:bossFloorY()
  local S = CFG.BOSS.SCALE
  return CFG.FLOOR - CFG.BOSS.FLAME_HEIGHT - (33 - 88 / 2) * S
end

function Game:bossEllipse()
  local b = self.boss
  if b.kind == "head" then return self:headEllipse() end
  if b.kind == "mouth" then return self:mouthEllipse() end
  local x, y = self:bossPoint(36, 46)
  return { x = x, y = y, rx = 46, ry = 72 }
end

function Game:bossDeathSparks(dt, b, dy)
  if math.random() < dt * 18 then
    self:spark(b.x + irnd(-60, 60), b.y + dy(), pick({ 0xffd23f, 0xff7a1a, 0xffffff, 0xee4266 }), 12)
  end
end

function Game:updateBoss(dt, time)
  local b = self.boss
  if b.kind == "head" then self:updateHead(dt, time); return end
  if b.kind == "mouth" then self:updateMouth(dt, time); return end
  local B = b.cfg
  b.t = b.t + dt
  if b.flash > 0 then b.flash = b.flash - dt end
  local rage = b.hp / b.max <= B.RAGE_AT
  local frame, shake = 0, 0
  local function drift(k)
    b.x = b.x + b.dir * B.SPEED * k * dt
    if b.x < B.MARGIN then b.x = B.MARGIN; b.dir = 1 end
    if b.x > CFG.W - B.MARGIN then b.x = CFG.W - B.MARGIN; b.dir = -1 end
  end
  local function hover()
    b.bob = b.bob + dt
    return B.Y + math.sin(b.bob * 0.9) * B.Y_AMP + math.sin(b.bob * 2.3) * 10
  end

  local st = b.state
  if st == "enter" then
    b.y = lerp(-120, B.Y, U.cubicOut(math.min(b.t / 1.4, 1)))
    if b.t >= 1.4 then self:bossState("float") end
  elseif st == "float" then
    drift(1)
    b.y = hover()
    b.spitT = b.spitT - dt
    if rage then b.slamT = b.slamT - dt end
    if rage and b.slamT <= 0 then self:bossState("warn")
    elseif b.spitT <= 0 then self:bossState("spit") end
  elseif st == "spit" then
    drift(0.4)
    b.y = hover()
    local t = b.t
    frame = t < 0.12 and 1 or t < 0.26 and 2 or t < 0.55 and 3 or t < 0.68 and 2 or t < 0.8 and 1 or 0
    if t >= 0.3 and not b.spat then
      b.spat = true
      local mx, my = self:bossMouth()
      local toward = self.player.x < b.x and -1 or 1
      local dir = math.random() < 0.75 and toward or -toward
      self:spawnFire(mx, my, dir * CFG.BALL_SPEED_X * rnd(0.85, 1.15))
      self:spark(mx, my, 0xffc23f, 8)
    end
    if t >= 0.85 then
      b.spitT = rnd(B.SPIT_MIN, B.SPIT_MAX) * (rage and B.RAGE_SPIT_FACTOR or 1) / (self:coop() and CFG.COOP.FIRE_RATE or 1)
      self:bossState("float")
    end
  elseif st == "warn" then
    b.y = hover()
    shake = 2; frame = 1
    if b.t >= B.SLAM_WARN then b.fromY = b.y; self:bossState("down") end
  elseif st == "down" then
    b.y = lerp(b.fromY, self:bossFloorY(), U.quadIn(math.min(b.t / B.SLAM_DOWN, 1)))
    frame = 2
    if b.t >= B.SLAM_DOWN then
      self:shake(220, 0.012)
      for _ = 1, 14 do
        self.particles[#self.particles + 1] = { x = b.x + irnd(-60, 60), y = CFG.FLOOR - 2, vx = irnd(-160, 160), vy = irnd(-160, -40), life = 0.5, max = 0.5, color = 0x8a7f74, size = 3 }
      end
      self:bossState("flame")
    end
  elseif st == "flame" then
    b.y = self:bossFloorY()
    frame = 3; shake = 1
    b.flameLen = math.min(b.t / 0.15, 1, (B.FLAME_TIME - b.t) / 0.15)
    if b.t >= B.FLAME_TIME then
      b.flameLen = 0
      b.fromY = b.y
      self:bossState("up")
    end
  elseif st == "up" then
    b.y = lerp(b.fromY, B.Y, U.quadInOut(math.min(b.t / B.SLAM_UP, 1)))
    if b.t >= B.SLAM_UP then
      b.bob = 0
      b.slamT = rnd(B.SLAM_MIN, B.SLAM_MAX)
      b.spitT = math.min(b.spitT, 1)
      self:bossState("float")
    end
  elseif st == "dead" then
    frame = 2; shake = 3
    b.flameLen = 0
    self:bossDeathSparks(dt, b, function() return irnd(-70, 70) end)
    b.alpha = math.max(0, 1 - b.t / 1.8)
    b.y = b.y + 20 * dt
    if b.t >= 1.8 then
      self:destroyBoss()
      if CFG.DEMO_END_AFTER_BOSS and CFG.actOf(self.level) >= CFG.DEMO_LAST_ACT then self:endDemo(B.POINTS_KILL)
      else self:levelCleared(B.POINTS_KILL) end
      return
    end
  end

  b.sx = shake > 0 and irnd(-shake, shake) or 0
  local furious = b.hp / b.max <= B.RAGE_AT and b.state ~= "dead"
  b.tex = frame == 3 and "boss3" or (furious and "boss_rage" or ("boss" .. frame))
  b.white = (b.flash > 0 or (b.state == "dead" and math.floor(time / 60) % 2 == 1)) and 1 or 0
  b.tint = (b.state == "warn" and math.floor(time / 70) % 2 == 1) and 0xffa060 or nil
  b.flameKey = "flame" .. (math.floor(time / 70) % 4)
end

-- ---------------------------------------------------------------------------
-- Boss del acto 2: la cabeza (b.y = barbilla, b.x = centro)
-- ---------------------------------------------------------------------------
function Game:createHead()
  local B = CFG.BOSS2
  self.boss = {
    kind = "head", cfg = B, x = CFG.W / 2, y = -40, vx = 0, vy = 0,
    hp = B.HP, max = B.HP, dir = math.random() < 0.5 and -1 or 1,
    state = "enter", t = 0, spat = false, flash = 0, flameLen = 0, frame = "j0",
    jumps = 0, breeds = 0, pending = 0, spawned = 0, tx = CFG.W / 2, ty = B.Y, retarget = 0, alpha = 1, sx = 0, tex = "boss2_j3", white = 0,
  }
end

function Game:headFloorY() return CFG.FLOOR + 3 end

function Game:headEllipse()
  local b = self.boss
  local S = b.cfg.SCALE
  local d = b.cfg.DIMS[b.frame] or { 80, 92 }
  return { x = b.x, y = b.y - d[2] * S / 2, rx = d[1] * S * 0.43, ry = d[2] * S * 0.46 }
end

function Game:headLaunch(vy)
  local b, B = self.boss, self.boss.cfg
  local fy = self:headFloorY()
  local T = (-vy + math.sqrt(vy * vy + 2 * B.GRAVITY * math.max(0, fy - b.y))) / B.GRAVITY
  local dx = clamp(self.player.x - b.x, -B.JUMP_DX, B.JUMP_DX)
  b.vy = vy
  b.vx = dx / math.max(T, 0.2)
  self:bossState("air")
end

function Game:headBreedable()
  local st = self.boss.state
  return st == "dart" or st == "seek" or st == "flutter" or st == "rest"
end

function Game:updateHead(dt, time)
  local b, B = self.boss, self.boss.cfg
  b.t = b.t + dt
  if b.flash > 0 then b.flash = b.flash - dt end
  local fy = self:headFloorY()
  local xmin, xmax = B.MARGIN, CFG.W - B.MARGIN
  local frame, shake = "j0", 0
  if b.pending > 0 and self:headBreedable() and self.state == "play" then
    b.pending = b.pending - 1; b.spawned = 0; self:bossState("breed")
  end
  local st = b.state
  if st == "enter" then
    b.y = lerp(-40, B.Y, U.cubicOut(math.min(b.t / 1.3, 1)))
    frame = "j3"
    if b.t >= 1.3 then self:bossState("dart") end
  elseif st == "dart" then
    b.x = b.x + b.dir * B.DART_SPEED * dt
    if b.x < xmin then b.x = xmin; b.dir = 1 end
    if b.x > xmax then b.x = xmax; b.dir = -1 end
    b.y = B.Y + math.sin(b.t * 11) * 10
    frame = "j3"
    if b.t >= B.DART_TIME then self:bossState("seek") end
  elseif st == "seek" then
    local k = math.min(1, dt * 1.8)
    b.x = b.x + (clamp(self.player.x, xmin, xmax) - b.x) * k
    b.y = b.y + (B.Y - b.y) * k + math.sin(b.t * 5) * 0.6
    frame = "j0"
    local lim = (b.seekTime and b.seekTime > 0) and b.seekTime or B.SEEK_TIME
    if b.t >= lim then b.seekTime = 0; b.jumps = B.JUMPS; self:headLaunch(-220) end
  elseif st == "squash" then
    b.y = fy
    frame = "j1"
    if b.t >= B.SQUASH_TIME then
      if b.jumps > 0 then self:headLaunch(-math.sqrt(2 * B.GRAVITY * B.JUMP_HEIGHT))
      else b.fromY = fy; self:bossState("rise") end
    end
  elseif st == "air" then
    b.vy = b.vy + B.GRAVITY * dt
    b.x = clamp(b.x + b.vx * dt, xmin - 30, xmax + 30)
    b.y = b.y + b.vy * dt
    frame = b.vy < -260 and "j2" or (b.vy < 260 and "j3" or "j4")
    if b.y >= fy then
      b.y = fy; b.vy = 0; b.vx = 0
      b.jumps = b.jumps - 1
      self:shake(320, 0.02)
      A.sfx("sfx_hurt", 0.5)
      for _ = 1, 18 do
        self.particles[#self.particles + 1] = { x = b.x + irnd(-80, 80), y = CFG.FLOOR - 2, vx = irnd(-220, 220), vy = irnd(-220, -50), life = 0.55, max = 0.55, color = pick({ 0x8a7f74, 0x6b625a, 0xa39a90 }), size = irnd(3, 5) }
      end
      self:bossState("impact")
    end
  elseif st == "impact" then
    b.y = fy
    frame = "j5"
    if b.t >= B.IMPACT_HOLD then self:bossState("squash") end
  elseif st == "rise" then
    b.y = lerp(b.fromY, B.Y, U.quadOut(math.min(b.t / 0.55, 1)))
    frame = b.t < 0.35 and "j2" or "j3"
    if b.t >= 0.55 then b.retarget = 0; self:bossState("flutter") end
  elseif st == "flutter" then
    b.retarget = b.retarget - dt
    if b.retarget <= 0 then
      b.tx = irnd(xmin, xmax)
      b.ty = B.Y + irnd(-15, 60)
      b.retarget = rnd(0.18, 0.38)
    end
    local dx, dy = b.tx - b.x, b.ty - b.y
    local d = hypot(dx, dy)
    if d > 4 then local v = math.min(d, B.FLUTTER_SPEED * dt); b.x = b.x + dx / d * v; b.y = b.y + dy / d * v end
    frame = math.floor(time / 90) % 2 == 1 and "j3" or "j0"
    shake = 2
    if b.t >= B.FLUTTER_TIME then self:bossState("rest") end
  elseif st == "rest" then
    b.y = b.y + (B.Y + 40 - b.y) * math.min(1, dt * 3)
    b.y = b.y + math.sin(b.t * 2.2) * 0.4
    frame = "j0"
    if b.t >= B.REST_TIME then b.seekTime = B.SEEK_TIME * 0.5; self:bossState("seek") end
  elseif st == "breed" then
    local t = b.t
    frame = t < 0.15 and "p0" or (t < 0.5 and "p1" or (t < 1.8 and (math.floor(t / 0.08) % 2 == 1 and "p3" or "p2") or "p4"))
    if t >= 0.5 and t < 1.8 then
      shake = 2
      if math.random() < dt * 14 then
        local side = math.random() < 0.5 and -1 or 1
        self.particles[#self.particles + 1] = { x = b.x + side * irnd(40, 70), y = b.y - irnd(90, 150), vx = side * irnd(60, 160), vy = irnd(-160, -40), life = 0.6, max = 0.6, color = pick({ 0x9ad8ff, 0xd8f2ff }), size = 3 }
      end
    end
    local nMin = B.BREED_MINIONS + (self:coop() and CFG.COOP.BREED_EXTRA or 0)
    local due = t < 0.85 and 0 or math.min(nMin, 1 + math.floor((t - 0.85) / 0.17))
    while b.spawned < due do
      b.spawned = b.spawned + 1
      self:spawnMinionFrom(b.x, b.y - 92 * B.SCALE * 0.9, self:coop() and { i = b.spawned - 1, n = nMin } or nil)
      self:spark(b.x, b.y - 92 * B.SCALE * 0.9, 0xf6f1e4, 8)
    end
    if t >= 2.2 then b.seekTime = B.SEEK_TIME * 0.6; self:bossState("seek") end
  elseif st == "dead" then
    frame = "p2"; shake = 3
    self:bossDeathSparks(dt, b, function() return -irnd(20, 160) end)
    b.alpha = math.max(0, 1 - b.t / 1.8)
    b.y = b.y + 25 * dt
    if b.t >= 1.8 then
      self:destroyBoss()
      self.enemies = {}
      if CFG.DEMO_END_AFTER_BOSS and CFG.actOf(self.level) >= CFG.DEMO_LAST_ACT then self:endDemo(B.POINTS_KILL)
      else self:levelCleared(B.POINTS_KILL) end
      return
    end
  end
  b.frame = frame
  b.sx = shake > 0 and irnd(-shake, shake) or 0
  b.tex = "boss2_" .. frame
  b.white = (b.flash > 0 or (b.state == "dead" and math.floor(time / 60) % 2 == 1)) and 1 or 0
end

-- ---------------------------------------------------------------------------
-- Boss del acto 3: el vomitabalones
-- ---------------------------------------------------------------------------
function Game:createMouth()
  local B = CFG.BOSS3
  self.boss = {
    kind = "mouth", cfg = B, x = CFG.W / 2, y = -60, hp = B.HP, max = B.HP,
    state = "enter", t = 0, flash = 0, flameLen = 0, frame = "a0",
    tx = CFG.W / 2, ty = B.Y_MIN, moveFor = 1.2, hurtT = 0, spat = false, alpha = 1, sx = 0, tex = "boss3_a0", white = 0,
  }
  self.fballs = {}
end

function Game:mouthEllipse()
  local b = self.boss
  local S = b.cfg.SCALE
  return { x = b.x, y = b.y - 46 * S, rx = 33 * S * 0.92, ry = 46 * S * 0.92 }
end

function Game:mouthPoint()
  local b = self.boss
  return b.x, b.y - 22 * b.cfg.SCALE
end

function Game:updateMouth(dt, time)
  local b, B = self.boss, self.boss.cfg
  b.t = b.t + dt
  if b.flash > 0 then b.flash = b.flash - dt end
  if b.hurtT > 0 then b.hurtT = b.hurtT - dt end
  local xmin, xmax = B.MARGIN, CFG.W - B.MARGIN
  local frame = (math.floor(time / 2600) % 5 == 0 and time % 2600 < 140) and "a1" or "a0"
  local st = b.state
  if st == "enter" then
    b.y = lerp(-60, B.Y_MIN + 20, U.cubicOut(math.min(b.t / 1.2, 1)))
    if b.t >= 1.2 then b.moveFor = 0.8; self:bossState("move") end
  elseif st == "move" then
    local dx, dy = b.tx - b.x, b.ty - b.y
    local d = hypot(dx, dy)
    if d < 8 then
      b.tx = irnd(xmin, xmax)
      b.ty = irnd(B.Y_MIN, B.Y_MAX)
    else
      local v = math.min(d, B.MOVE_SPEED * dt * math.min(1, d / 60 + 0.35))
      b.x = b.x + dx / d * v; b.y = b.y + dy / d * v
    end
    if b.t >= b.moveFor and self.state == "play" then
      local T, frac = B.TRAPS, b.hp / b.max
      local chance = T.CHANCE[1] + (T.CHANCE[2] - T.CHANCE[1]) * (1 - frac)
      b.item = (math.random() < chance or #self.fballs >= (self:coop() and math.floor(B.MAX_BALLS * CFG.COOP.FBALL_RATE + 0.5) or B.MAX_BALLS)) and pick(T.KINDS) or "ball"
      if b.item == "beam" or b.item == "radio" then
        for _, o in ipairs(self.traps) do if o.type == b.item then b.item = "bomb"; break end end
      end
      b.dur = U.copy(B.VOMIT)
      if b.item == "beam" then b.dur[5] = T.BEAM.OUT + 0.15 end
      b.spat = false
      local item, dur = b.item, b.dur
      self:bossState("vomit")
      b.item, b.dur = item, dur
    end
  elseif st == "vomit" then
    local D = b.dur or B.VOMIT
    local acc, i = 0, 0
    while i < #D - 1 and b.t >= acc + D[i + 1] do acc = acc + D[i + 1]; i = i + 1 end
    frame = "v" .. i
    if (i == 3 or i == 4) and b.item ~= "beam" then b.x = b.x + irnd(-1, 1) end
    if b.item == "beam" and i == 4 and not b.spat then b.spat = true; self:spawnTrap("beam") end
    if i == 5 and not b.spat then
      b.spat = true
      if b.item == "ball" or not b.item then self:spawnFball() else self:spawnTrap(b.item) end
    end
    if b.t >= U.sum(D) then b.moveFor = rnd(B.MOVE_TIME[1], B.MOVE_TIME[2]) / (self:coop() and CFG.COOP.FBALL_RATE or 1); self:bossState("move") end
  elseif st == "dead" then
    frame = "a2"
    self:bossDeathSparks(dt, b, function() return -irnd(20, 150) end)
    b.alpha = math.max(0, 1 - b.t / 1.8)
    b.y = b.y + 25 * dt
    if b.t >= 1.8 then
      self:destroyBoss()
      if CFG.FINALE and CFG.actOf(self.level) == CFG.FINALE.ACT and not self.finaleDone then self:startFinale(); return end
      if CFG.DEMO_END_AFTER_BOSS and CFG.actOf(self.level) >= CFG.DEMO_LAST_ACT then self:endDemo(B.POINTS_KILL)
      else self:levelCleared(B.POINTS_KILL) end
      return
    end
  end
  if b.hurtT > 0 and b.state ~= "vomit" and b.state ~= "dead" then frame = "a2" end
  b.frame = frame
  b.sx = 0
  b.tex = "boss3_" .. frame
  b.white = (b.flash > 0 or (b.state == "dead" and math.floor(time / 60) % 2 == 1)) and 1 or 0
end

function Game:spawnFball()
  local B = CFG.BOSS3
  local mx, my = self:mouthPoint()
  local ang = atan2(CFG.FLOOR - 30 - my, self.player.x - mx) + rnd(-0.45, 0.45)
  if math.abs(math.cos(ang)) < 0.25 then ang = ang + 0.4 * (math.random() < 0.5 and -1 or 1) end
  self.fballs[#self.fballs + 1] = { x = mx, y = my, vx = math.cos(ang) * B.BALL_SPEED, vy = math.sin(ang) * B.BALL_SPEED, r = B.BALL_R, age = 0, back = 0, rot = 0, flashT = 0, hold = 0 }
  for _ = 1, 6 do
    self.particles[#self.particles + 1] = { x = mx, y = my, vx = irnd(-90, 90), vy = irnd(-40, 120), life = 0.5, max = 0.5, color = 0xd8f2ff, size = 3 }
  end
  A.sfx("sfx_pop", 0.4)
end

function Game:updateFballs(dt, time)
  local B = CFG.BOSS3
  local top, floor = 4, CFG.FLOOR
  local boxes = self:meleeBoxes()
  for i = #self.fballs, 1, -1 do
    local f = self.fballs[i]
    repeat
      if not f then break end
      f.age = f.age + dt
      if f.flashT > 0 then f.flashT = f.flashT - dt end
      if f.hold > 0 then
        f.hold = f.hold - dt
        if f.hold <= 0 then self:launchFball(f) end
      else
        f.x = f.x + f.vx * dt; f.y = f.y + f.vy * dt
      end
      if f.flying and f.home and self.boss and self.boss.state ~= "dead" then
        local e = self:bossEllipse()
        if sign(e.x - f.x) == sign(f.vx) then
          local want, cur = atan2(e.y - f.y, e.x - f.x), atan2(f.vy, f.vx)
          local na = cur + clamp(U.wrap(want - cur), -CFG.JUGGLE.HOMING * dt, CFG.JUGGLE.HOMING * dt)
          local sp = hypot(f.vx, f.vy)
          f.vx, f.vy = math.cos(na) * sp, math.sin(na) * sp
        else f.home = false end
      end
      if f.flying then
        if f.x < -60 or f.x > CFG.W + 60 or f.y < -60 or f.y > floor + 60 then table.remove(self.fballs, i); break end
      else
        if f.x < f.r then f.x = f.r; f.vx = math.abs(f.vx) end
        if f.x > CFG.W - f.r then f.x = CFG.W - f.r; f.vx = -math.abs(f.vx) end
        if f.y < top + f.r then f.y = top + f.r; f.vy = math.abs(f.vy) end
        if f.y > floor - f.r then f.y = floor - f.r; f.vy = -math.abs(f.vy) end
        local cut = false
        for _, bx in ipairs(boxes) do
          local sbx = bx.sbx
          if sbx and f.x + f.r > sbx.lo and f.x - f.r < sbx.hi and f.y + f.r > sbx.top and f.y - f.r < sbx.bot then cut = true end
        end
        if cut then self:popFball(f); break end
      end
      local fbx, p
      for _, bx in ipairs(boxes) do
        local b2 = bx.fbx
        if b2 and not f.flying and not bx.p.fistHits[f] and f.x + f.r > b2.lo and f.x - f.r < b2.hi and f.y + f.r > b2.top and f.y - f.r < b2.bot then fbx, p = b2, bx.p end
      end
      if fbx then
        p.fistHits[f] = true
        f.hits = (f.hits or 0) + 1
        f.hold = CFG.JUGGLE.HOLD
        f.dir = fbx.dir
        f.flashT = 0.12
        f.x = f.x + fbx.dir * 4
        local keepP = self.player
        self.player = p
        self:chainHit(f)
        self:shake(70, 0.004 + 0.002 * math.min(f.hits, 5))
        self:spark(f.x - fbx.dir * f.r * 0.6, f.y, 0xffffff, 8)
        A.sfx("sfx_pop", 0.35)
        if fbx.finisher then self:launchFball(f) end
        self.player = keepP
      end
      if f.flying then
        local list = U.copy(self.balls)
        for _, bl in ipairs(list) do
          local r = CFG.BALL_RADIUS[bl.size] + f.r * 0.8
          if (bl.x - f.x) ^ 2 + (bl.y - f.y) ^ 2 < r * r then self:popBall(bl) end
        end
        local b = self.boss
        if b and b.state ~= "dead" and b.state ~= "enter" then
          local e = self:bossEllipse()
          if ((f.x - e.x) / (e.rx + f.r)) ^ 2 + ((f.y - e.y) / (e.ry + f.r)) ^ 2 < 1 then
            self:popFball(f)
            self:shake(160, 0.012)
            self:hitBoss(B.DEFLECT_DMG)
            break
          end
        end
      end
      if not (f.hold > 0) then f.rot = f.rot + dt * (f.vx > 0 and 1 or -1) * 10 end
      f.key = f.age < 0.45 and "fball4" or ("fball" .. ((math.floor(f.rot) % 4) + 4) % 4)
    until true
  end
end

function Game:launchFball(f)
  local B, J = CFG.BOSS3, CFG.JUGGLE
  local dir = f.dir or 1
  local base = dir > 0 and J.UP or (math.pi - J.UP)
  local ang, best = base, J.AIM_MAX
  local b = self.boss
  f.home = false
  if b and b.state ~= "dead" then
    local e = self:bossEllipse()
    local a = atan2(e.y - f.y, e.x - f.x)
    local fromH = math.abs(U.wrap(a - (dir > 0 and 0 or math.pi)))
    if sign(e.x - f.x) == dir and fromH <= J.BOSS_MAX_ANGLE then ang = a; best = -1; f.home = true end
  end
  if best >= 0 then
    for _, t in ipairs(self.balls) do
      if sign(t.x - f.x) == dir then
        local a = atan2(t.y - f.y, t.x - f.x)
        local diff = math.abs(U.wrap(a - base))
        if diff < best then best = diff; ang = a end
      end
    end
  end
  local sp = B.BALL_SPEED * (J.LAUNCH_BASE + J.LAUNCH_PER_HIT * math.max(0, (f.hits or 1) - 1))
  f.vx, f.vy = math.cos(ang) * sp, math.sin(ang) * sp
  f.hold = 0
  f.flying = true
  f.hits = 0
  self:shake(110, 0.008)
  A.sfx("sfx_pop", 0.6)
end

function Game:updatePracticeBalls(dt)
  local W = self.fwaves
  if not W or self.state ~= "play" then return end
  self.fballT = self.fballT - dt
  if self.fballT > 0 then return end
  self.fballT = rnd(W.EVERY[1], W.EVERY[2])
  local n = 0
  for _, f in ipairs(self.fballs) do if not f.flying then n = n + 1 end end
  if n >= W.MAX then return end
  local B = CFG.BOSS3
  local x = irnd(120, CFG.W - 120)
  local ang = math.pi / 2 + rnd(0.35, 0.7) * (x > CFG.W / 2 and 1 or -1)
  self.fballs[#self.fballs + 1] = { x = x, y = -20 + B.BALL_R + 6, vx = math.cos(ang) * B.BALL_SPEED * 0.8, vy = math.sin(ang) * B.BALL_SPEED * 0.8, r = B.BALL_R, age = 1, rot = 0, flashT = 0, hold = 0 }
end

function Game:chainHit(f)
  local J, ch = CFG.JUGGLE, self.chain
  ch.n = ch.n + 1
  ch.t = J.CHAIN_TIME
  ch.ball = f
  ch.pop = 0.18
  self.chainShow = true
  self.chainAlpha = 1
  self:addScore(J.HIT_POINTS * ch.n)
end

function Game:updateChain(dt)
  local ch = self.chain
  if self.scoreMultT > 0 then
    self.scoreMultT = self.scoreMultT - dt
    if self.scoreMultT <= 0 then self.scoreMult = 1 end
  end
  if ch.n <= 0 then return end
  ch.t = ch.t - dt
  if ch.pop > 0 then ch.pop = ch.pop - dt end
  self.chainScale = 1 + math.max(0, ch.pop) * 3
  self.chainAlpha = math.min(1, ch.t / 0.8)
  if ch.ball and not U.indexOf(self.fballs, ch.ball) then ch.ball = nil end
  if ch.ball then self.chainX, self.chainY = ch.ball.x + ch.ball.r + 4, ch.ball.y - ch.ball.r + 6 end
  if ch.t <= 0 then
    local m = ch.n + 1
    if m >= self.scoreMult or self.scoreMultT <= 0 then self.scoreMult = m; self.scoreMultT = CFG.JUGGLE.BONUS_TIME end
    self:showBanner("×" .. m .. " PUNTOS", CFG.JUGGLE.BONUS_TIME .. " segundos", 1.2)
    ch.n = 0; ch.ball = nil
    self.chainShow = false
  end
end

function Game:popFball(f)
  if not U.remove(self.fballs, f) then return end
  for _ = 1, 12 do
    self.particles[#self.particles + 1] = { x = f.x, y = f.y, vx = irnd(-200, 200), vy = irnd(-200, 120), life = 0.5, max = 0.5, color = pick({ 0xffffff, 0x222222, 0xf0e6dc }), size = irnd(3, 5) }
  end
  self:addScore(50)
  A.sfx("sfx_pop", 0.7)
end

function Game:clearFballs() self.fballs = {} end

function Game:startFinale()
  local F = CFG.FINALE
  self.finaleDone = true; self.finaleLevel = self.level
  self.state = "clear"; self.timer = math.huge
  A.stop()
  for _, q in ipairs(self.players) do q.inv = 6 end
  self:shake(2200, 0.012)
  self:after(500, function() self:showBanner("¿¡QUÉ!?", "Algo se despierta bajo el estadio...", 1.8) end)
  self:after(1500, function()
    self:flash(500, 255, 60, 20)
    self.bgKey, self.groundKey, self.bgAct, self.frontKey, self.furnKey, self.facadeKey = F.BG, F.GROUND, nil, nil, nil, nil
    for _ = 1, 40 do
      self.particles[#self.particles + 1] = { x = irnd(0, CFG.W), y = CFG.FLOOR - 4, vx = irnd(-60, 60), vy = irnd(-420, -120), life = 1.1, max = 1.1, color = pick({ 0xff3b1f, 0xff8a1f, 0xffd23f }), size = irnd(3, 6) }
    end
    A.sfx("sfx_hurt", 0.8)
  end)
  self:after(3200, function()
    A.music("music_boss")
    self:createBoss("final")
    self:showBanner("¡JEFE FINAL!", F.NAME, 1.8)
    self.state = "play"
    self.timer = 0
  end)
end

function Game:hitBoss(dmg)
  local b = self.boss
  local B = b.cfg
  b.hp = b.hp - (dmg or B.SHOT_DMG or 1)
  if b.kind == "mouth" then b.hurtT = (dmg and dmg > 1) and 0.45 or 0.15 end
  b.flash = 0.07
  self:addScore(B.POINTS_HIT)
  if math.random() < 0.35 then self:cheer(1) end
  if b.kind == "head" and b.hp > 0 then
    local n = math.floor((1 - b.hp / b.max) / B.BREED_EVERY + 1e-6)
    if n > b.breeds then b.pending = b.pending + n - b.breeds; b.breeds = n end
  end
  if b.hp <= 0 then
    b.hp = 0
    self:bossState("dead")
    self.shot = nil
    self:shake(900, 0.01)
    self:flash(250, 255, 240, 200)
    for _, f in ipairs(self.fires) do self:spark(f.x, f.y, 0x6b5a5a, 8) end
    self.fires = {}
    self.state = "clear"
    self.timer = math.huge
    self:showBanner("¡" .. B.NAME .. " DERROTADO!", "")
    for _, e in ipairs(self.enemies) do if not e.dead then e.dead = 1.05; e.ang = 0 end end
    self:cheer(99)
    for _, w in ipairs(self.workers) do w.cheer = 2.6 end
  end
end

end
