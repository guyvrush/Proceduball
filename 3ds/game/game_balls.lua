-- Bolas, bolas de fuego, minions, corazones y colisiones
local CFG = require("cfg")
local A = require("snd")
local U = require("util")
local clamp, sign, rnd, irnd, pick = U.clamp, U.sign, U.rnd, U.irnd, U.pick

return function(Game)

function Game:moveBall(b, dt)
  local r = (b.radii or CFG.BALL_RADIUS)[b.size]
  b.vy = b.vy + CFG.GRAVITY * dt
  b.x = b.x + b.vx * dt
  b.y = b.y + b.vy * dt
  if b.x - r < 0 then b.x = r; b.vx = math.abs(b.vx) end
  if b.x + r > CFG.W then b.x = CFG.W - r; b.vx = -math.abs(b.vx) end
  if b.y - r < CFG.TOP then b.y = CFG.TOP + r; b.vy = math.abs(b.vy) end
  if b.y + r > CFG.FLOOR then
    b.y = CFG.FLOOR - r
    local h = CFG.BALL_BOUNCE[b.size] * (1 + rnd(-CFG.BOUNCE_H, CFG.BOUNCE_H))
    b.vy = -math.sqrt(2 * CFG.GRAVITY * h)
    local base = b.base or math.abs(b.vx)
    local dir = sign(b.vx)
    if dir == 0 then dir = math.random() < 0.5 and -1 or 1 end
    b.vx = dir * base * rnd(CFG.BOUNCE_VX[1], CFG.BOUNCE_VX[2])
    return true
  end
  return false
end

function Game:ballWeight(size) return 2 ^ (size - (self.refSize or 0)) end

function Game:mitosisSizes()
  local M = CFG.MITOSIS
  return self.rules.mitosisSizes or (M.SIZES_BY_ACT or {})[CFG.actOf(self.level)] or M.SIZES
end

local function has(t, v) for i = 1, #t do if t[i] == v then return true end end return false end

function Game:mitosisCap() return CFG.MITOSIS.CAP + (self.level - 1) * CFG.MITOSIS.CAP_PER_LEVEL end

function Game:canSplit(b)
  local load = 0
  for _, o in ipairs(self.balls) do load = load + self:ballWeight(o.size) end
  return load + self:ballWeight(b.size) <= self:mitosisCap() + 1e-6
end

function Game:newSeq() self.seq = self.seq + 1; return self.seq end

function Game:updateBalls(dt)
  local M = CFG.MITOSIS
  local EVERY = self:coop() and CFG.COOP.MITOSIS_EVERY or M.EVERY
  local startWobble = EVERY - M.WOBBLE
  local turn, nxt = nil, nil
  for _, b in ipairs(self.balls) do if b.turn then turn = b; break end end
  local sizes = self:mitosisSizes()
  for _, b in ipairs(self.balls) do
    self:moveBall(b, dt)
    if not has(sizes, b.size) then
      b.age = 0
    else
      b.age = (b.age or 0) + dt
      if not b.turn and b.age >= startWobble then
        if not self:canSplit(b) then b.age = 0
        else
          b.age = startWobble
          if not nxt or (b.seq or 0) < (nxt.seq or 0) then nxt = b end
        end
      end
    end
  end
  if not turn and nxt and self.levelT - self.lastMitosis >= (M.GAP or 0) - M.WOBBLE then
    nxt.turn = true
    turn = nxt
  end
  if turn and turn.age >= EVERY then
    local b = turn
    local r = CFG.BALL_RADIUS[b.size]
    local speed = math.max(math.abs(b.vx), b.base or 0)
    U.remove(self.balls, b)
    for _, dir in ipairs({ -1, 1 }) do
      self.balls[#self.balls + 1] = { x = clamp(b.x + dir * r * 0.6, r, CFG.W - r), y = b.y, vx = dir * speed, vy = math.min(b.vy, -160),
        size = b.size, base = b.base, age = 0, seq = self:newSeq() }
    end
    self.lastMitosis = self.levelT
    self:spark(b.x, b.y, CFG.BALL_COLOR[b.size], 8)
  end
end

function Game:popBall(ball)
  if not U.remove(self.balls, ball) then return end
  self:addScore(CFG.BALL_POINTS[ball.size])
  self:spark(ball.x, ball.y, CFG.BALL_COLOR[ball.size], 10)
  if ball.size > 0 then
    local size = ball.size - 1
    local speed = math.abs(ball.vx)
    for _, dir in ipairs({ -1, 1 }) do
      self.balls[#self.balls + 1] = { x = ball.x + dir * CFG.BALL_RADIUS[size], y = ball.y, vx = dir * speed, vy = -220, size = size,
        base = ball.base or speed, age = 0, seq = self:newSeq() }
    end
  end
  self:cheer(irnd(1, 3))
  A.sfx("sfx_pop", 0.8)
  if math.random() < CFG.HEART_DROP.CHANCE then self:dropHeart(ball.x, ball.y) end
  self.pops[ball.size] = self.pops[ball.size] + 1
  local db = self.rules.dropBall
  if db and not self.dropped and self.pops[db.afterPops.size] >= db.afterPops.count then
    self.dropped = true
    local r = CFG.BALL_RADIUS[db.size]
    local x = irnd(140, CFG.W - 140)
    local dir = self.player.x < x and -1 or 1
    local speed = CFG.BALL_SPEED_X * math.min(1 + 0.04 * (self.level - 1), 1.5)
    self.balls[#self.balls + 1] = { x = x, y = CFG.TOP + r + 2, vx = dir * speed, vy = 0, size = db.size, base = speed, age = 0, seq = self:newSeq() }
    self:spark(x, CFG.TOP + r, CFG.BALL_COLOR[db.size], 14)
    self:shake(150, 0.004)
  end
end

-- ---------------------------------------------------------------------------
-- Bolas de fuego
-- ---------------------------------------------------------------------------
function Game:spawnFire(x, y, vx)
  A.sfx("sfx_fire", 0.9)
  self.fires[#self.fires + 1] = { x = x, y = y, vx = vx, vy = 60, size = CFG.FIRE.SIZE, bounces = 0, base = math.abs(vx), radii = CFG.FIRE.RADIUS }
end

function Game:updateFires(dt, time)
  for i = #self.fires, 1, -1 do
    local f = self.fires[i]
    local gone = false
    if self:moveBall(f, dt) then
      f.bounces = f.bounces + 1
      if f.size > 0 and f.bounces >= CFG.FIRE.BOUNCES_BIG then
        f.size = f.size - 1; f.bounces = 0
        self:spark(f.x, f.y, 0xff9a1e, 6)
      elseif f.size == 0 and f.bounces >= CFG.FIRE.BOUNCES_SMALL then
        self:spark(f.x, f.y, 0x6b5a5a, 8)
        table.remove(self.fires, i)
        gone = true
      end
    end
    if not gone then
      f.key = (f.size > 0 and "fireL" or "fireS") .. (math.floor(time / 90 + i) % 3)
      if math.random() < dt * 14 then
        self.particles[#self.particles + 1] = { x = f.x + irnd(-4, 4), y = f.y, vx = -f.vx * 0.1, vy = -30, life = 0.35, max = 0.35, color = 0xff7a1a, size = 2 }
      end
    end
  end
end

-- ---------------------------------------------------------------------------
-- Minions
-- ---------------------------------------------------------------------------
function Game:spawnEnemy()
  local E = CFG.ENEMY
  local side = math.random() < 0.5 and -1 or 1
  local x = side < 0 and -20 or CFG.W + 20
  self.enemies[#self.enemies + 1] = { x = x, dir = -side, hp = E.HP, spd = irnd(E.SPEED[1], E.SPEED[2]), hurt = 0, kx = 0, walk = 0, h = 0, vy = 0, vx = 0, hopCd = 0, bob = 0, tex = "minion0", ang = 0 }
end

-- spread (coop): { i, n } reparte la tanda a lo ancho de la pantalla
function Game:spawnMinionFrom(x, y, spread)
  local E = CFG.ENEMY
  local vx = (math.random() < 0.5 and -1 or 1) * irnd(70, 230)
  local vy0 = irnd(380, 540)
  if spread then
    local order = {}
    for k = 0, spread.n - 1 do order[#order + 1] = k end
    table.sort(order, function(a, c) return (a * 7) % spread.n < (c * 7) % spread.n end)   -- alterna lados
    local slot = order[spread.i + 1]
    local tx = 60 + (CFG.W - 120) * (slot + 0.5) / spread.n + irnd(-25, 25)
    -- tiempo de vuelo hasta el suelo con el salto que va a dar
    local h0, v0 = math.max(1, CFG.FLOOR - y), 460
    local g = E.GRAVITY or CFG.JUMP_GRAVITY
    local tf = (v0 + math.sqrt(v0 * v0 + 2 * g * h0)) / g
    vx = (tx - x) / tf
    vy0 = v0
  end
  self.enemies[#self.enemies + 1] = { x = x, dir = sign(vx), hp = E.HP, spd = irnd(E.SPEED[1], E.SPEED[2]), hurt = 0, kx = 0, walk = 0,
    h = math.max(1, CFG.FLOOR - y), vy = -vy0, vx = vx, hopCd = 0.8, bob = 0, tex = "minion0", ang = 0 }
end

function Game:killEnemy(e, dir)
  local E = CFG.ENEMY
  local bot = CFG.FLOOR - e.h
  e.hp = 0
  e.hurt = E.HURT
  e.kx = dir * CFG.MELEE.KNOCK
  e.dead = 1.05
  e.ang = 0
  for _ = 1, 16 do
    self.particles[#self.particles + 1] = { x = e.x, y = bot - 20, vx = irnd(-140, 140) + dir * 60, vy = irnd(-260, -60), life = 0.7, max = 0.7, color = pick({ 0xf6f1e4, 0xffffff, 0xe6dfcf }), size = irnd(3, 5) }
  end
  self:addScore(E.POINTS)
  self:spark(e.x, bot - 25, 0xf6f1e4, 12)
  self:cheer(irnd(2, 4))
  A.sfx("sfx_pop", 0.7)
end

function Game:updateEnemies(dt, time)
  local E, MEL = CFG.ENEMY, CFG.MELEE
  if self.waves and self.state == "play" then
    self.enemyT = self.enemyT - dt
    if self.enemyT <= 0 then
      if #self.enemies < self.waves.MAX then self:spawnEnemy() end
      self.enemyT = rnd(self.waves.EVERY[1], self.waves.EVERY[2])
    end
  end
  -- golpes y cuerpo de cada jugador que esta en pie
  local keepP = self.player
  local P = {}
  for _, q in ipairs(self:activePlayers()) do
  self.player = q
  local p = q
  local box = self:slashBox()
  P[#P + 1] = { p = q, box = box, fbx = self:fistBox(), R = self:playerRect() }
  if box and self.state == "play" then
    local list = U.copy(self.balls)
    for _, b in ipairs(list) do
      if not p.slashHits[b] and U.indexOf(self.balls, b) then
        local r = CFG.BALL_RADIUS[b.size]
        local nx, ny = clamp(b.x, box.lo, box.hi), clamp(b.y, box.top, box.bot)
        if (b.x - nx) ^ 2 + (b.y - ny) ^ 2 < r * r then
          p.slashHits[b] = true
          local n0 = #self.balls
          self:popBall(b)
          for k = n0, #self.balls do if self.balls[k] then p.slashHits[self.balls[k]] = true end end
        end
      end
    end
  end
  end
  self.player = keepP
  for i = #self.enemies, 1, -1 do
    local e = self.enemies[i]
    repeat
      if e.dead then
        e.dead = e.dead - dt
        e.h = math.max(0, e.h + e.vy * dt); e.vy = e.vy + 1400 * dt; if e.h <= 0 then e.vy = 0 end
        e.ang = 0
        e.drawY = CFG.FLOOR + 1 - e.h
        e.tex = e.dead > 0.75 and "minion2" or "minion3"
        e.alpha = math.min(1, e.dead / 0.4)
        if e.dead <= 0 then table.remove(self.enemies, i) end
        break
      end
      if e.hurt > 0 then e.hurt = e.hurt - dt end
      if e.hopCd > 0 then e.hopCd = e.hopCd - dt end
      local dx = self:nearestPlayer(e.x).x - e.x
      if e.h > 0 or e.vy < 0 then
        e.x = e.x + e.vx * dt
        e.vy = e.vy + E.GRAVITY * dt
        e.h = e.h - e.vy * dt
        if e.h <= 0 then e.h = 0; e.vy = 0; e.vx = 0 end
      elseif e.hurt <= 0 then
        e.dir = sign(dx) ~= 0 and sign(dx) or e.dir
        if math.abs(dx) < E.HOP_DIST and e.hopCd <= 0 then
          e.vy = -E.HOP_VY
          e.vx = e.dir * E.HOP_VX
          e.h = 0.01
        elseif math.abs(dx) > 6 then
          e.x = e.x + e.dir * e.spd * dt
          e.walk = e.walk + e.spd * dt
        end
      elseif e.kx ~= 0 then
        e.x = e.x + e.kx * dt
      end
      if e.kx ~= 0 then e.kx = e.kx * (0.02 ^ dt); if math.abs(e.kx) < 5 then e.kx = 0 end end
      e.x = clamp(e.x, -30, CFG.W + 30)
      local top, bot = CFG.FLOOR - e.h - E.H, CFG.FLOOR - e.h

      local killed = false
      for _, w in ipairs(P) do
        local p, box, fbx, R = w.p, w.box, w.fbx, w.R
        if not killed and box and not p.slashHits[e] and e.x + E.W / 2 > box.lo and e.x - E.W / 2 < box.hi and bot > box.top and top < box.bot then
          p.slashHits[e] = true
          e.hp = e.hp - 1
          e.hurt = E.HURT
          e.kx = box.dir * MEL.KNOCK
          e.vx = 0
          e.hopCd = math.max(e.hopCd, 0.6)
          self:shake(80, 0.004)
          if e.hp <= 0 then self.player = p; self:killEnemy(e, box.dir); self.player = keepP; killed = true end
        end
        if not killed and fbx and not p.fistHits[e] and e.x + E.W / 2 > fbx.lo and e.x - E.W / 2 < fbx.hi and bot > fbx.top and top < fbx.bot then
          p.fistHits[e] = true
          self.player = p; self:killEnemy(e, fbx.dir); self.player = keepP
          killed = true
        end
        if not killed and self.state == "play" and e.hurt <= 0 and e.x + E.W / 2 > R.left and e.x - E.W / 2 < R.right and bot > R.top and top < R.bottom then
          self:hurtPlayer(p)
          local away = e.x < p.x and -1 or 1
          e.vx = away * E.BOUNCE_VX
          e.vy = -E.BOUNCE_VY
          e.h = math.max(e.h, 0.01)
          e.hopCd = E.HOP_EVERY
        end
      end
      if killed then break end
      e.alpha = 1
      if e.hurt > 0 then
        e.tex = "minion1"; e.ang = irnd(-5, 5); e.bob = 0
      elseif e.h > 0 then
        e.tex = "minion0"; e.ang = clamp(e.vx / 12, -18, 18); e.bob = 0
      else
        local ph = e.walk / 9
        e.tex = "minion0"; e.ang = math.sin(ph) * 10
        e.bob = math.abs(math.sin(ph)) * 3
      end
      e.drawY = CFG.FLOOR + 1 - e.h - ((e.h > 0 or e.hurt > 0) and 0 or e.bob)
    until true
  end
end

-- ---------------------------------------------------------------------------
-- Corazones
-- ---------------------------------------------------------------------------
function Game:dropHeart(x, y)
  self.items[#self.items + 1] = { x = x, y = y, vy = -160, t = 0, landed = false }
end

function Game:updateItems(dt, time)
  local H = CFG.HEART_DROP
  for i = #self.items, 1, -1 do
    local it = self.items[i]
    if not it.landed then
      it.vy = it.vy + CFG.GRAVITY * dt
      it.y = it.y + it.vy * dt
      if it.y >= CFG.FLOOR - 10 then it.y = CFG.FLOOR - 10; it.landed = true end
    else
      it.t = it.t + dt
    end
    if it.t > H.STAY + H.BLINK then
      table.remove(self.items, i)
    else
      it.hidden = it.t > H.STAY and math.floor(time / 100) % 2 == 0
      local taker
      if self.state == "play" then
        local keepP = self.player
        for _, q in ipairs(self:activePlayers()) do
          self.player = q
          if not taker and self:circleHitsPlayer(it.x, it.y, 12) then taker = q end
        end
        self.player = keepP
      end
      if taker then
        if taker.hearts < CFG.LIVES then taker.hearts = taker.hearts + 1 end
        A.sfx("sfx_heart")
        self:spark(it.x, it.y, 0xee4266, 12)
        table.remove(self.items, i)
      end
    end
  end
end

-- ---------------------------------------------------------------------------
-- Colisiones
-- ---------------------------------------------------------------------------
function Game:checkCollisions()
  if self.shot then
    for _, b in ipairs(self.balls) do
      if self:shotDist(b.x, b.y) < CFG.BALL_RADIUS[b.size] + 2 then self:popBall(b); self.shot = nil; break end
    end
  end
  if self.shot and #self.enemies > 0 then
    local E = CFG.ENEMY
    for _, e in ipairs(self.enemies) do
      if not e.dead then
        local hit = false
        for _, f in ipairs({ 0.2, 0.5, 0.8 }) do
          if self:shotDist(e.x, CFG.FLOOR - e.h - E.H * f) < E.W / 2 + 2 then hit = true end
        end
        if hit then
          local tx, ty = self:shotTip()
          self:spark(tx, ty, 0xffffff, 6)
          self:killEnemy(e, e.x < self.player.x and -1 or 1)
          self.shot = nil
          break
        end
      end
    end
  end
  if self.shot and #self.fballs > 0 then
    for _, f in ipairs(self.fballs) do
      if not f.flying and self:shotDist(f.x, f.y) < f.r + 2 then
        local tx, ty = self:shotTip()
        self:spark(tx, ty, 0xffffff, 6)
        self:popFball(f)
        self.shot = nil
        break
      end
    end
  end
  if self.shot and #self.traps > 0 then
    for _, o in ipairs(self.traps) do
      if o.type == "bomb" and not o.dead and self:shotDist(o.x, o.y - o.h / 2) < o.w / 2 + 2 then
        self:explodeBomb(o); self.shot = nil; break
      end
    end
  end
  local b = self.boss
  if self.shot and b and b.state ~= "dead" and b.state ~= "enter" then
    local e = self:bossEllipse()
    local s = self.shot
    local ax, ay = (s.x0 - e.x) / e.rx, (s.y0 - e.y) / e.ry
    local dx, dy = (s.dx * s.len) / e.rx, (s.dy * s.len) / e.ry
    local L2 = dx * dx + dy * dy
    local t = L2 > 0 and clamp(-(ax * dx + ay * dy) / L2, 0, 1) or 0
    if (ax + dx * t) ^ 2 + (ay + dy * t) ^ 2 < 1 then
      local tx, ty = self:shotTip()
      self:spark(tx, ty, 0xffffff, 8)
      self.shot = nil
      self:hitBoss()
    end
  end

  local p = self.player
  if p.inv <= 0 and self.state == "play" then
    local touched = false
    for _, o in ipairs(self.balls) do
      if self:circleHitsPlayer(o.x, o.y, CFG.BALL_RADIUS[o.size]) then touched = true; break end
    end
    for _, o in ipairs(self.fballs) do
      if not o.flying and not ((o.hold or 0) > 0) and self:circleHitsPlayer(o.x, o.y, o.r - 3) then
        touched = true; self:popFball(o); break
      end
    end
    local fireX = nil
    for _, o in ipairs(self.fires) do
      if self:circleHitsPlayer(o.x, o.y, CFG.FIRE.RADIUS[o.size] - 2) then fireX = o.x; break end
    end
    if not touched and fireX == nil and b and b.state ~= "dead" then
      local e = self:bossEllipse()
      local R = self:playerRect()
      local nx, ny = clamp(e.x, R.left, R.right), clamp(e.y, R.top, R.bottom)
      if ((nx - e.x) / e.rx) ^ 2 + ((ny - e.y) / e.ry) ^ 2 < 1 then touched = true end
      if not touched and b.flameLen > 0 then
        local len = 80 * CFG.BOSS.SCALE * b.flameLen
        local ang = CFG.BOSS.FLAME_ANGLE * math.pi / 180
        for _, side in ipairs({ -1, 1 }) do
          local ex, ey = self:bossEar(side)
          local d = 6
          while d < len and fireX == nil do
            local u = d / (80 * CFG.BOSS.SCALE)
            local r = 4 + 16 * math.min(u * 2.2, 1) * (1 - u * u)
            if self:circleHitsPlayer(ex + side * math.cos(ang) * d, ey + math.sin(ang) * d, r) then fireX = ex end
            d = d + 8
          end
        end
      end
    end
    if fireX ~= nil then self:hitPlayer(fireX)
    elseif touched then self:hitPlayer() end
  end

  if self.state == "play" and not self.boss and #self.balls == 0 then
    self:levelCleared(100 * self.level)
  end
end

end
