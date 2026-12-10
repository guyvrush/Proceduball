-- Trampas del Vomitabalones: bomba TLU, viga "Lamas" y radiocasete
local CFG = require("cfg")
local A = require("snd")
local U = require("util")
local clamp, rnd, irnd, pick = U.clamp, U.rnd, U.irnd, U.pick

return function(Game)

function Game:spawnTrap(kind)
  local T = CFG.BOSS3.TRAPS
  local mx, my = self:mouthPoint()
  local dir = self.player.x < mx and -1 or 1
  if kind == "bomb" then
    self.traps[#self.traps + 1] = { type = kind, x = mx, y = my + 20, vx = dir * irnd(0, 40), vy = 40, t = 0,
      w = 24 * T.BOMB.SCALE, h = 26 * T.BOMB.SCALE, ground = false, sq = 0, key = "bombf0", kx = T.BOMB.SCALE, ky = T.BOMB.SCALE }
  elseif kind == "radio" then
    self.traps[#self.traps + 1] = { type = kind, x = mx, y = my + 20, vx = dir * irnd(40, 160), vy = -irnd(80, 200), t = 0,
      w = 72 * T.RADIO.SCALE, h = 42 * T.RADIO.SCALE, ground = false, waves = 0, waveT = 0.35, pulse = 9, key = "radiof0", wl = {} }
  elseif kind == "beam" then
    -- volcara hacia el jugador; si es a la izquierda sale invertida para que el letrero se lea bien
    local bdir = self.player.x < mx and -1 or 1
    self.traps[#self.traps + 1] = { type = kind, x = mx, y = my, len = 0, state = "out", t = 0, vy = 0, ang = -90, dir = bdir, w = 28, h = 0, alpha = 1 }
  end
  A.sfx("sfx_pop", 0.4)
end

function Game:updateTraps(dt, time)
  local T = CFG.BOSS3.TRAPS
  local boxes = self:meleeBoxes()
  local act = self:activePlayers()
  for i = #self.traps, 1, -1 do
    local o = self.traps[i]
    repeat
      if not o then break end
      o.t = o.t + dt
      if o.dead then table.remove(self.traps, i); break end
      if o.type == "bomb" or o.type == "radio" then
        local C = o.type == "bomb" and T.BOMB or T.RADIO
        if not o.ground or o.vy ~= 0 then
          o.vy = o.vy + C.GRAVITY * dt
          o.x = o.x + o.vx * dt; o.y = o.y + o.vy * dt
          if o.x < o.w / 2 then o.x = o.w / 2; o.vx = math.abs(o.vx) end
          if o.x > CFG.W - o.w / 2 then o.x = CFG.W - o.w / 2; o.vx = -math.abs(o.vx) end
          if o.y >= CFG.FLOOR then
            o.y = CFG.FLOOR
            local bounce = o.type == "bomb" and C.BOUNCE or 0.35
            if math.abs(o.vy) > 140 then
              o.vy = -o.vy * bounce; o.vx = o.vx * 0.5
              if o.type == "bomb" then o.sq = 0.09; self:shake(70, 0.004); A.sfx("sfx_hurt", 0.18) end
            else o.vy = 0; o.vx = 0; o.ground = true end
          end
        end
        local hit = false
        for _, bx in ipairs(boxes) do
          local box = bx.fbx or bx.sbx
          if box and o.x + o.w / 2 > box.lo and o.x - o.w / 2 < box.hi and o.y > box.top and o.y - o.h < box.bot then hit = true end
        end
        if o.type == "bomb" then
          if hit then self:explodeBomb(o); break end
          local burn = C.FUSE - C.SWELL
          o.key = o.t < burn and ("bombf" .. math.min(3, math.floor(o.t / burn * 4))) or ("bombs" .. math.min(2, math.floor((o.t - burn) / C.SWELL * 3)))
          if o.sq > 0 then o.sq = o.sq - dt end
          local q = math.max(0, o.sq) / 0.09
          o.kx, o.ky = C.SCALE * (1 + 0.14 * q), C.SCALE * (1 - 0.16 * q)
          if o.t >= C.FUSE then self:explodeBomb(o); break end
        else
          if o.ground then
            if not o.played then
              o.played = true
              o.snd = A.one("sfx_radio")
              o.playT = 0
              A.duck(C.DUCK)
            end
            o.playT = o.playT + dt
            if o.playT >= C.PLAY then self:stopRadio(o) end
            o.waveT = o.waveT - dt
            if o.waveT <= 0 and o.playT < C.PLAY - 0.5 then
              o.waves = o.waves + 1; o.waveT = C.EVERY; o.pulse = 0
              o.wl[#o.wl + 1] = { x = o.x, d = -1 }
              o.wl[#o.wl + 1] = { x = o.x, d = 1 }
              self:shake(60, 0.003)
              A.sfx("sfx_pop", 0.3)
            end
            o.pulse = o.pulse + dt
            local fr = o.pulse < 0.09 and 2 or (o.pulse < 0.18 and 3 or (o.pulse < 0.3 and 4 or ((o.waveT < 0.1 and o.playT < C.PLAY - 0.5) and 1 or 0)))
            o.key = "radiof" .. fr
          end
          local keep = {}
          for _, w in ipairs(o.wl) do
            w.x = w.x + w.d * C.SPEED * dt
            for _, q in ipairs(act) do
              if math.abs(w.x - q.x) < 18 and q.h < C.WAVE_H then self:hurtPlayer(q) end
            end
            if w.x > -40 and w.x < CFG.W + 40 then keep[#keep + 1] = w end
          end
          o.wl = keep
          if (o.playT or 0) >= C.PLAY and #o.wl == 0 then self:breakTrap(o, true); break end
        end
      elseif o.type == "beam" then
        local C = T.BEAM
        local fullLen = C.LEN
        if o.state == "out" then
          local mx, my
          if self.boss then mx, my = self:mouthPoint() else mx, my = o.x, o.y - o.len end
          o.len = math.min(fullLen, fullLen * (o.t / C.OUT))
          o.x = mx; o.y = my + o.len
          if o.t >= C.OUT then o.state = "fall"; o.t = 0; o.vy = 0 end
        elseif o.state == "fall" then
          o.vy = o.vy + C.GRAVITY * dt; o.y = o.y + o.vy * dt
          if o.y >= CFG.FLOOR then
            o.y = CFG.FLOOR; o.state = "stand"; o.t = 0
            self:shake(120, 0.008)
            A.sfx("sfx_hurt", 0.4)
          end
        elseif o.state == "stand" then
          o.ang = -90 + math.sin(o.t * 30) * 2 * math.min(1, o.t * 3) + o.dir * 6 * (o.t / C.STAND)
          if o.t >= C.STAND then o.state = "topple"; o.t = 0 end
        elseif o.state == "topple" then
          local k = math.min(1, (o.t / C.TOPPLE) ^ 2)
          o.ang = -90 + o.dir * (6 + 84 * k)
          if k >= 1 then
            o.state = "lie"; o.t = 0
            self:shake(260, 0.018)
            A.sfx("sfx_hurt", 0.6)
            local a, b = o.x, o.x + o.dir * fullLen
            for _, q in ipairs(act) do
              if q.x > math.min(a, b) - 10 and q.x < math.max(a, b) + 10 and q.h < 40 then self:hurtPlayer(q) end
            end
            for _ = 1, 16 do
              self.particles[#self.particles + 1] = { x = o.x + o.dir * irnd(0, fullLen), y = CFG.FLOOR - 2, vx = irnd(-120, 120), vy = irnd(-200, -40), life = 0.5, max = 0.5, color = 0x8a7f74, size = 4 }
            end
          end
        elseif o.state == "lie" then
          o.alpha = o.t < C.LIE and 1 or math.max(0, 1 - (o.t - C.LIE) / 0.4)
          if o.t >= C.LIE + 0.4 then table.remove(self.traps, i); break end
        end
        o.crop = (o.state == "out" and o.len or fullLen) / C.SCALE
      end
    until true
  end
end

function Game:explodeBomb(o)
  local C = CFG.BOSS3.TRAPS.BOMB
  o.dead = true
  local cx, cy = o.x, o.y - o.h / 2
  -- animacion de la explosion (frames 6-9) y se desvanece
  self.anims[#self.anims + 1] = { frames = { "bombf6", "bombf7", "bombf8", "bombf9" }, step = 0.09, x = o.x, y = o.y, oy = 68.5 / 79, scale = C.SCALE, fadeAt = 0.3, fade = 0.16, t = 0 }
  self:shake(260, 0.02)
  A.sfx("sfx_hurt", 0.7)
  for _ = 1, 14 do
    self.particles[#self.particles + 1] = { x = cx, y = cy, vx = irnd(-280, 280), vy = irnd(-300, 80), life = 0.5, max = 0.5, color = pick({ 0xffd23f, 0xff7a1a, 0x555555 }), size = irnd(3, 5) }
  end
  for _, q in ipairs(self:activePlayers()) do
    local px, py = q.x, CFG.FLOOR - q.h - CFG.PLAYER_H / 2
    if U.hypot(px - cx, py - cy) < C.RADIUS + 20 then self:hurtPlayer(q) end
  end
  for _, bl in ipairs(U.copy(self.balls)) do
    if U.hypot(bl.x - cx, bl.y - cy) < C.RADIUS + CFG.BALL_RADIUS[bl.size] then self:popBall(bl) end
  end
end

function Game:breakTrap(o, quiet)
  o.dead = true
  self:stopRadio(o)
  if not quiet then
    for _ = 1, 14 do
      self.particles[#self.particles + 1] = { x = o.x, y = o.y - o.h / 2, vx = irnd(-200, 200), vy = irnd(-240, 60), life = 0.5, max = 0.5, color = pick({ 0x555a66, 0xaa2a40, 0xd8e0ee }), size = 4 }
    end
    A.sfx("sfx_pop", 0.6)
    self:addScore(200)
  end
  self.anims[#self.anims + 1] = { frames = { o.key or "radiof0" }, step = 1, x = o.x, y = o.y, oy = 77 / 83, scale = 1, fadeAt = 0, fade = quiet and 0.3 or 0.06, t = 0 }
end

function Game:stopRadio(o)
  if not o.snd then return end
  o.snd:stop()
  o.snd = nil
  local other = false
  for _, t in ipairs(self.traps) do if t ~= o and t.snd then other = true end end
  if not other then A.duck(1) end
end

function Game:clearTraps()
  for _, o in ipairs(self.traps or {}) do self:stopRadio(o) end
  self.traps = {}
end

function Game:updateAnims(dt)
  for i = #self.anims, 1, -1 do
    local a = self.anims[i]
    a.t = a.t + dt
    a.key = a.frames[math.min(#a.frames, 1 + math.floor(a.t / a.step))]
    a.alpha = a.t < a.fadeAt and 1 or math.max(0, 1 - (a.t - a.fadeAt) / a.fade)
    if a.t > a.fadeAt + a.fade then table.remove(self.anims, i) end
  end
end

end
