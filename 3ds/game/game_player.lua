-- Jugador, arpon, navaja, punos y dash
local CFG = require("cfg")
local META = require("meta")
local A = require("snd")
local U = require("util")
local clamp, sign, rnd, irnd = U.clamp, U.sign, U.rnd, U.irnd
local SM = META.sprite
local AIM_ANGLES = META.AIM_ANGLES
local VERT = #AIM_ANGLES - 1
local function aimAngle(i) return AIM_ANGLES[i + 1] end

return function(Game)

function Game:nearestAim(deg)
  local best = 0
  for i = 0, VERT do
    if math.abs(aimAngle(i) - deg) < math.abs(aimAngle(best) - deg) then best = i end
  end
  return best
end

function Game:updatePlayer(c, dt)
  local p = self.player
  if p.inv > 0 then p.inv = p.inv - dt end
  if p.hurt > 0 then p.hurt = p.hurt - dt end
  if p.poseT > 0 then p.poseT = p.poseT - dt end
  if p.land > 0 then p.land = p.land - dt end
  if p.flashT > 0 then p.flashT = p.flashT - dt end
  if p.dashCd > 0 then p.dashCd = p.dashCd - dt end
  if p.slashCd > 0 then p.slashCd = p.slashCd - dt end

  -- navajazo
  local MEL = CFG.MELEE
  if p.slashT > 0 then
    p.slashT = p.slashT - dt
    if p.slashT <= 0 then p.slashCd = MEL.COOLDOWN end
  elseif c.melee and p.dashT < 0 and p.hurt <= 0 and p.slashCd <= 0 and p.fistT <= 0 then
    p.slashT = MEL.TIME
    p.slashDir = p.face
    p.slashHits = {}
    p.poseT = 0
    local ch = self:charCfg()
    A.sfx(ch.sfxSlash or "sfx_slash", 0.8 * (ch.sfxSlashVol or 1))
  end

  -- punetazos y patadas (desde el acto 3)
  local FI = CFG.FIST
  if p.fistCd > 0 then p.fistCd = p.fistCd - dt end
  if p.comboT > 0 then p.comboT = p.comboT - dt end
  if p.fistBuf > 0 then p.fistBuf = p.fistBuf - dt end
  if c.fist and self:fistOn() then p.fistBuf = FI.BUFFER end
  if p.fistT > 0 then
    p.fistT = p.fistT - dt; p.fistEl = p.fistEl + dt
    if p.fistT <= 0 then
      if p.fistStep >= #FI.STEPS - 1 then p.comboNext = 0; p.comboT = 0; p.fistCd = FI.COOLDOWN
      else p.comboNext = p.fistStep + 1; p.comboT = FI.COMBO end
    end
  end
  if p.fistT <= 0 and p.fistBuf > 0 and self:fistOn() and p.slashT <= 0 and p.dashT < 0 and p.hurt <= 0 and p.fistCd <= 0 then
    p.fistBuf = 0
    p.fistStep = p.air and -1 or (p.comboT > 0 and p.comboNext or 0)
    local S = self:fistCfg()
    p.fistEl = 0
    p.fistT = U.sum(S.dur)
    p.fistDir = math.abs(c.move) > 0.2 and sign(c.move) or p.face
    p.face = p.fistDir
    p.fistHits = {}
    p.comboT = 0; p.poseT = 0
    local ch = self:charCfg()
    if ch.sfxFist then
      A.sfx(p.fistStep == 3 and ch.sfxFist2 or ch.sfxFist, (p.fistStep == 3 and 0.7 or 0.5) * (ch.sfxFistVol or 1))
    else
      A.sfx("sfx_slash", p.fistStep == 3 and 0.7 or 0.45)
    end
  end

  -- dash
  local D = CFG.DASH
  if p.dashT < 0 and c.dash and not p.air and p.hurt <= 0 and p.dashCd <= 0 then
    p.dashT = 0
    p.dashDir = math.abs(c.move) > 0.2 and sign(c.move) or p.face
    p.face = p.dashDir
    p.land = 0; p.poseT = 0
    A.sfx("sfx_dash", 0.9)
  end
  if p.dashT >= 0 then
    p.dashT = p.dashT + dt
    local f = self:dashFrame()
    if c.melee and not p.dashSlash and f >= 0 and f <= 2 and p.hurt <= 0 then
      p.dashSlash = true
      p.dashSlashT = 0
      p.slashDir = p.dashDir
      p.slashHits = {}
      local ch = self:charCfg()
      A.sfx(ch.sfxDashSlash or "sfx_slash", 0.8 * (ch.sfxSlashVol or 1))
    end
    if p.dashSlash then p.dashSlashT = p.dashSlashT + dt end
    if f < 0 then
      p.dashT = -1
      p.dashSlash = false
      p.dashCd = D.COOLDOWN
    else
      local k = 1
      if f >= D.FADE_FROM then
        local t0, tl = 0, 0
        for i = 1, #D.FRAMES do
          if i <= D.FADE_FROM then t0 = t0 + D.FRAMES[i] else tl = tl + D.FRAMES[i] end
        end
        k = math.max(0, 1 - (p.dashT - t0) / tl)
      end
      local half = CFG.PLAYER_W * D.WIDTH / 2
      p.x = clamp(p.x + p.dashDir * D.SPEED * k * dt, half, CFG.W - half)
      p.moving = false
      p.aimIdx = nil
      return
    end
  end

  -- apuntar: stick C (New 3DS) o mantener el boton de apuntar
  local aimIdx, aimFace = nil, 0
  if c.aim then
    local up = -c.aim.y
    local deg = U.atan2(up, math.abs(c.aim.x)) * 180 / math.pi
    if math.abs(c.aim.x) < 0.22 and up > 0 then deg = 90 end
    aimIdx = self:nearestAim(math.max(0, deg))
    if math.abs(c.aim.x) >= 0.22 then aimFace = sign(c.aim.x) end
  elseif c.stance then
    aimIdx = c.kAim == 0 and VERT or self:nearestAim(45)
    aimFace = c.kAim
  end
  p.aimIdx = aimIdx

  -- movimiento
  local half = CFG.PLAYER_W / 2
  local move = 0
  if p.air then
    if p.knock == 0 then
      local target = c.move * CFG.PLAYER_SPEED * CFG.AIR_MAX
      p.vx = p.vx + (target - p.vx) * math.min(1, CFG.AIR_CONTROL * dt) * (c.move ~= 0 and 1 or 0.35)
    end
    p.x = p.x + p.vx * dt
  else
    if p.land > 0 and (math.abs(c.move) > 0.2 or c.jump) then p.land = 0 end
    move = (c.stance or p.land > 0 or p.fistT > 0) and 0 or c.move
    p.x = p.x + move * CFG.PLAYER_SPEED * dt
  end
  p.x = clamp(p.x, half, CFG.W - half)
  p.moving = not p.air and math.abs(move) > 0.05
  if aimFace ~= 0 then p.face = aimFace
  elseif aimIdx == nil and p.moving then p.face = move > 0 and 1 or -1 end
  if p.moving then
    local dir = sign(move) == p.face and 1 or -1
    p.walkDist = p.walkDist + dir * math.abs(move) * CFG.PLAYER_SPEED * dt
  end

  -- salto
  if c.jump and not p.air and p.land <= 0 then
    p.air = true
    p.vy = -CFG.JUMP_SPEED
    p.vx = move * CFG.PLAYER_SPEED
  end
  if p.air then
    p.vy = p.vy + CFG.JUMP_GRAVITY * dt
    p.h = p.h - p.vy * dt
    if p.h <= 0 then
      p.h = 0; p.vy = 0; p.air = false; p.knock = 0
      p.land = CFG.LAND_TIME
    end
  end

  if c.fire and not self.shot and p.hurt <= 0 and p.slashT <= 0 and p.fistT <= 0 then
    self:shoot(aimIdx == nil and VERT or aimIdx)
  end
end

function Game:dashSlashKey()
  local p = self.player
  if not p.dashSlash then return nil end
  local f = self:dashFrame()
  if f < 0 or f >= 4 then return nil end
  local st = p.dashSlashT
  if f == 3 then return "dslash3" end
  if st < 0.06 or f < 2 then return "dslash0" end
  return st < 0.16 and "dslash1" or "dslash2"
end

function Game:slashBox()
  local p, MEL = self.player, CFG.MELEE
  local feet = CFG.FLOOR - p.h
  local key = self:dashSlashKey()
  if key == "dslash1" or key == "dslash2" then
    local DS = CFG.DASH_SLASH
    local a, b = p.x - p.slashDir * DS.BACK, p.x + p.slashDir * DS.REACH
    return { lo = math.min(a, b), hi = math.max(a, b), top = feet - DS.HEIGHT, bot = feet + 6, dir = p.slashDir }
  end
  local st = MEL.TIME - p.slashT
  if p.slashT > 0 and st >= MEL.HIT_FROM and st <= MEL.HIT_TO then
    local reachX = p.x + p.slashDir * MEL.REACH
    return { lo = math.min(p.x, reachX) - 4, hi = math.max(p.x, reachX) + 4, top = feet - MEL.HEIGHT, bot = feet + 6, dir = p.slashDir }
  end
  return nil
end

-- golpes cuerpo a cuerpo de todos los que juegan (para lo que no va por checkCollisions)
function Game:meleeBoxes()
  local keep, out = self.player, {}
  for _, q in ipairs(self:activePlayers()) do
    self.player = q
    out[#out + 1] = { p = q, fbx = self:fistBox(), sbx = self:slashBox() }
  end
  self.player = keep
  return out
end

-- dana a un jugador concreto sin perder el jugador en curso
function Game:hurtPlayer(q, fireX)
  local keep = self.player
  self.player = q
  if q.inv <= 0 and self.state == "play" then self:hitPlayer(fireX) end
  self.player = keep
end

function Game:fistOn() return CFG.actOf(self.level) >= CFG.FIST.FROM_ACT end

function Game:fistCfg()
  local p = self.player
  if p.fistStep < 0 then return CFG.FIST.AIR end
  return CFG.FIST.STEPS[p.fistStep + 1]
end

-- frame del golpe en curso (1-based)
function Game:fistFrame()
  local S, el = self:fistCfg(), self.player.fistEl
  local acc = 0
  for i = 1, #S.dur do
    acc = acc + S.dur[i]
    if el < acc then return i end
  end
  return #S.dur
end

function Game:fistBox()
  local p = self.player
  if p.fistT <= 0 then return nil end
  local S = self:fistCfg()
  if self:fistFrame() ~= S.hit then return nil end
  local feet = CFG.FLOOR - p.h
  local a, b = p.x, p.x + p.fistDir * S.REACH
  return { lo = math.min(a, b) - 4, hi = math.max(a, b) + 4, top = feet - S.TOP, bot = feet - S.BOT, dir = p.fistDir, finisher = S.finisher and true or false }
end

function Game:dashFrame()
  local t = self.player.dashT
  if t < 0 then return -1 end
  local F = CFG.DASH.FRAMES
  for i = 1, #F do
    if t < F[i] then return i - 1 end
    t = t - F[i]
  end
  return -1
end

function Game:aimKey(idx, flash)
  if idx == VERT then return flash and "back1" or "back0" end
  return "aim" .. idx
end

function Game:torsoKey(idx)
  if idx == nil then return "torw" end
  return "tor" .. math.min(idx, 5)
end

function Game:legsKey()
  return "legs" .. ((math.floor((self.player.walkDist / CFG.WALK_STRIDE) * 8) % 8) + 8) % 8
end

function Game:hipY()
  return CFG.FLOOR + 1 - self.player.h - self:pmeta(self:legsKey()).hip + (self:charCfg().overlap or CFG.TORSO_OVERLAP)
end

function Game:shoot(idx)
  local p = self.player
  local x0, y0
  if p.moving then
    local m = self:pmeta(self:torsoKey(idx)).muzzle
    x0 = p.x + m[1] * p.face
    y0 = self:hipY() + m[2]
  else
    local meta = self:pmeta(self:aimKey(idx, true))
    local m = (meta and meta.muzzle) or { 0, -60 }
    x0 = p.x + m[1] * (idx == VERT and 1 or p.face)
    y0 = CFG.FLOOR + 1 - p.h + m[2]
  end
  local ang = aimAngle(idx) * math.pi / 180
  local dx, dy = idx == VERT and 0 or math.cos(ang) * p.face, -math.sin(ang)
  p.flashX, p.flashY = x0, y0
  -- el disparo vertical sale desde el suelo para que no pasen bolas rasas
  -- (los diagonales salen del arma, como siempre)
  if dx == 0 then y0 = CFG.FLOOR end
  self.shot = { x0 = x0, y0 = y0, dx = dx, dy = dy, len = 0, t = 0 }
  p.shotIdx = idx
  p.poseT = CFG.SHOOT_POSE_TIME
  p.flashT = 0.08
  A.sfx("sfx_shot", 0.6)
end

function Game:shotTip()
  local s = self.shot
  return s.x0 + s.dx * s.len, s.y0 + s.dy * s.len
end

function Game:updateShot(dt)
  if not self.shot then return end
  self.shot.len = self.shot.len + CFG.SHOT_SPEED * dt
  self.shot.t = self.shot.t + dt
  local tx, ty = self:shotTip()
  if ty <= CFG.TOP or tx <= 0 or tx >= CFG.W then
    self:spark(clamp(tx, 2, CFG.W - 2), math.max(ty, CFG.TOP + 2), 0xc4ccd8, 5)
    self.shot = nil
  end
end

function Game:shotDist(px, py)
  local s = self.shot
  local t = clamp((px - s.x0) * s.dx + (py - s.y0) * s.dy, 0, s.len)
  return U.hypot(px - (s.x0 + s.dx * t), py - (s.y0 + s.dy * t))
end

-- ---------------------------------------------------------------------------
-- Colisiones con el jugador
-- ---------------------------------------------------------------------------
function Game:playerRect()
  local p = self.player
  local df = self:dashFrame()
  if df >= 0 then
    local h = CFG.PLAYER_H * CFG.DASH.HITBOX[df + 1]
    local w = CFG.PLAYER_W * ((df >= 1 and df <= 3) and CFG.DASH.WIDTH or 1)
    return { left = p.x - w / 2, top = CFG.FLOOR - h, right = p.x + w / 2, bottom = CFG.FLOOR }
  end
  local h = p.air and CFG.PLAYER_H * 0.85 or (p.land > 0 and CFG.PLAYER_H * 0.7 or CFG.PLAYER_H)
  return { left = p.x - CFG.PLAYER_W / 2, top = CFG.FLOOR - p.h - h, right = p.x + CFG.PLAYER_W / 2, bottom = CFG.FLOOR - p.h }
end

function Game:circleHitsPlayer(x, y, r)
  local R = self:playerRect()
  local nx = clamp(x, R.left, R.right)
  local ny = clamp(y, R.top, R.bottom)
  return (x - nx) ^ 2 + (y - ny) ^ 2 < r * r
end

function Game:hitPlayer(fireX)
  local p = self.player
  p.dashT = -1; p.dashSlash = false
  self.hearts = self.hearts - 1
  p.inv = CFG.HURT_TIME
  p.hurt = CFG.HURT_TIME
  p.poseT = 0
  A.sfx("sfx_hurt")
  if fireX ~= nil then
    local dir = p.x < fireX and -1 or 1
    p.knock = dir
    p.air = true; p.land = 0
    p.vy = -CFG.BURN_KNOCK.VY
    p.vx = dir * CFG.BURN_KNOCK.VX
    for _ = 1, 10 do
      self.particles[#self.particles + 1] = { x = p.x, y = CFG.FLOOR - p.h - 40, vx = irnd(-120, 120), vy = irnd(-200, -40), life = 0.5, max = 0.5, color = U.pick({ 0xff7a1a, 0xffd23f, 0xd81e3a }), size = 3 }
    end
  end
  self:shake(180, 0.008)
  if self.hearts <= 0 then self:loseLife() end
end

function Game:loseLife()
  if self:coop() then
    -- varios jugadores: el que cae vuelve en un momento sin repetir la fase; sin vidas se
    -- queda fuera, y si caen todos, Game Over
    local p = self.player
    p.continues = p.continues - 1
    p.shot = nil
    p.h, p.air, p.knock, p.dashT, p.dashSlash = 0, false, 0, -1, false
    self:spark(p.x, CFG.FLOOR - 40, 0xffffff, 16)
    local tag = "J" .. p.idx
    if p.continues > 0 then p.downT = 2.2; self:showBanner("", tag .. " ¡CAÍDO!", 1.4); return end
    p.out = true
    for _, q in ipairs(self.players) do
      if not q.out then self:showBanner("", tag .. " sin vidas", 1.8); return end
    end
    self.state = "over"
    local Save = require("save")
    local best, pts, top = Save.get("record", 0), {}, 0
    for _, q in ipairs(self.players) do pts[#pts + 1] = "J" .. q.idx .. ": " .. q.score; top = math.max(top, q.score) end
    if top > best then Save.set("record", top) end
    self:showBanner("GAME OVER", table.concat(pts, "    ") .. "\n\nA: continuar desde ACTO " .. CFG.actOf(self.level) .. "-1\nSELECT: menú")
    return
  end
  self.continues = self.continues - 1
  self.shot = nil
  self.player.h = 0; self.player.air = false; self.player.knock = 0
  if self.continues > 0 then
    self.state = "down"
    self.timer = 2.2
    self:showBanner("¡CAÍDO!", "Te " .. (self.continues == 1 and "queda 1 vida" or ("quedan " .. self.continues .. " vidas")))
    return
  end
  self.state = "over"
  local Save = require("save")
  local best = Save.get("record", 0)
  local record = self.score > best
  if record then Save.set("record", self.score) end
  self:showBanner("GAME OVER", (record and "¡Nuevo récord! " or "") .. self.score .. " puntos\n\nA: continuar desde ACTO " .. CFG.actOf(self.level) .. "-1\nSELECT: menú")
end

function Game:endDemo(bonus)
  self.state = "end"
  self:addScore(bonus)
  local Save = require("save")
  for _, q in ipairs(self.players) do
    if q.score > Save.get("record", 0) then Save.set("record", q.score) end
  end
  for _, w in ipairs(self.workers) do w.cheer = 99 end
  self.bannerY = "high"
  self:showBanner("FIN DE LA DEMO", "Gracias por probar el juego.\nEl Pérgola de Melilla volverá...\n\n" .. self.score .. " puntos\n\nA: volver al menú")
end

-- ---------------------------------------------------------------------------
-- Particulas
-- ---------------------------------------------------------------------------
function Game:spark(x, y, color, n)
  for _ = 1, n do
    local a = math.random() * math.pi * 2
    local v = irnd(60, 220)
    self.particles[#self.particles + 1] = { x = x, y = y, vx = math.cos(a) * v, vy = math.sin(a) * v - 60, life = 0.45, max = 0.45, color = color, size = irnd(2, 4) }
  end
end

function Game:updateParticles(dt)
  local ps = self.particles
  -- tope para no saturar la consola
  while #ps > 220 do table.remove(ps, 1) end
  for i = #ps, 1, -1 do
    local q = ps[i]
    q.life = q.life - dt
    if q.life <= 0 then
      table.remove(ps, i)
    else
      q.vy = q.vy + 500 * dt
      q.x = q.x + q.vx * dt
      q.y = q.y + q.vy * dt
    end
  end
end

function Game:addScore(n)
  self.score = self.score + math.floor(n * (self.scoreMultT > 0 and self.scoreMult or 1) + 0.5)
end

end
