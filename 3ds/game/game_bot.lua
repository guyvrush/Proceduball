-- Companero controlado por la CPU (coop): mismo criterio que en el juego web.
-- Predice por donde van a pasar bolas, fuego, balones y minions, huye a un hueco seguro
-- (con dash si no da tiempo), persigue la bola que no persigue el companero y dispara cuando
-- el arpon llegaria a tiempo.
local CFG = require("cfg")
local U = require("util")
local clamp, sign, rnd = U.clamp, U.sign, U.rnd

return function(Game)

local function blankControls()
  return { move = 0, aim = nil, stance = false, kAim = 0, fire = false, jump = false, dash = false, melee = false, fist = false }
end

function Game:botControls(p, dt)
  local c = blankControls()
  local bt = p.bot
  if not bt then bt = { think = 0, wantX = p.x, fireCd = 0.6, flee = false, dashDir = 0 }; p.bot = bt end
  bt.think = bt.think - dt; bt.fireCd = bt.fireCd - dt
  local W, half, step = CFG.W, CFG.PLAYER_W / 2, 0.05
  -- lo que hace dano: bolas, fuego, balones del jefe y minions
  local hz = {}
  for _, b in ipairs(self.balls) do hz[#hz + 1] = { x = b.x, y = b.y, vx = b.vx, vy = b.vy, r = CFG.BALL_RADIUS[b.size], g = CFG.GRAVITY, bh = CFG.BALL_BOUNCE[b.size] } end
  for _, f in ipairs(self.fires) do hz[#hz + 1] = { x = f.x, y = f.y, vx = f.vx, vy = f.vy, r = CFG.FIRE.RADIUS[f.size], g = CFG.GRAVITY, bh = 120 } end
  for _, f in ipairs(self.fballs) do
    if not f.flying and not ((f.hold or 0) > 0) then hz[#hz + 1] = { x = f.x, y = f.y, vx = f.vx, vy = f.vy, r = f.r, g = 0, bh = 0 } end
  end
  for _, e in ipairs(self.enemies) do
    if not e.dead then hz[#hz + 1] = { x = e.x, y = CFG.FLOOR - 30, vx = 0, vy = 0, r = 26, g = 0, bh = 0 } end
  end
  -- segundos hasta que algo le daria si se quedase en x (math.huge: nada)
  local reach = CFG.FLOOR - CFG.PLAYER_H - 6
  local function danger(x, horizon)
    local first = math.huge
    for _, h in ipairs(hz) do
      local hx, hy, vx, vy = h.x, h.y, h.vx, h.vy
      local t = 0
      while t <= horizon and t < first do
        if math.abs(hx - x) < h.r + half + 8 and hy + h.r > reach then first = t; break end
        vy = vy + h.g * step; hx = hx + vx * step; hy = hy + vy * step
        if hx < h.r then hx = h.r; vx = math.abs(vx) end
        if hx > W - h.r then hx = W - h.r; vx = -math.abs(vx) end
        if hy > CFG.FLOOR - h.r then
          hy = CFG.FLOOR - h.r
          if h.bh ~= 0 then vy = -math.sqrt(2 * h.g * h.bh) else vy = -math.abs(vy) end
        end
        if hy < CFG.TOP + h.r then hy = CFG.TOP + h.r; vy = math.abs(vy) end
        t = t + step
      end
    end
    return first
  end
  local others = {}
  for _, q in ipairs(self:activePlayers()) do if q ~= p then others[#others + 1] = q end end
  local b0 = self.boss
  local boss = (b0 and b0.state ~= "dead" and b0.state ~= "enter") and self:bossEllipse() or nil

  if bt.think <= 0 then
    bt.think = rnd(0.08, 0.16)
    local here = danger(p.x, 1)
    local tx = nil
    local heart = nil
    if p.hearts < CFG.LIVES then
      for _, it in ipairs(self.items) do if it.landed and math.abs(it.x - p.x) < 320 then heart = it; break end end
    end
    if heart then tx = heart.x
    elseif #self.balls > 0 then
      -- la bola mas a mano, mejor si no es la que persigue el companero
      local best, bestCost = nil, math.huge
      for _, b in ipairs(self.balls) do
        local near = 999
        for _, q in ipairs(others) do near = math.min(near, math.abs(q.x - b.x)) end
        local cost = math.abs(b.x - p.x) + math.max(0, 160 - near) * 1.2 - b.size * 25
        if cost < bestCost then bestCost = cost; best = b end
      end
      local r = CFG.BALL_RADIUS[best.size]
      -- se adelanta a la bola, pero si viene baja se espera a un lado
      local ahead = best.x + best.vx * 0.45
      tx = best.y > CFG.FLOOR - 150 and (ahead - (sign(best.vx) ~= 0 and sign(best.vx) or 1) * (r + 50)) or ahead
    elseif boss then tx = boss.x + math.random(-30, 30) end
    -- si algo le va a caer encima, al hueco mas seguro cercano
    bt.flee = here < 0.75
    if bt.flee then
      local bestX, bestT = p.x, here
      for _, d in ipairs({ -220, -150, -90, -45, 45, 90, 150, 220 }) do
        local x = clamp(p.x + d, half, W - half)
        local t = danger(x, 1) - math.abs(d) / CFG.PLAYER_SPEED * 0.6
        if t > bestT then bestT = t; bestX = x end
      end
      tx = bestX
      -- ya no da tiempo a andar: dash por debajo hacia el hueco
      if here < 0.3 and p.dashCd <= 0 and not p.air and p.dashT < 0 then
        bt.dashDir = sign(bestX - p.x) ~= 0 and sign(bestX - p.x) or (math.random() < 0.5 and -1 or 1)
        c.dash = true
      end
    end
    bt.wantX = tx == nil and p.x or clamp(tx, half, W - half)
  end
  local dx = bt.wantX - p.x
  c.move = math.abs(dx) > 10 and sign(dx) or 0
  if c.dash then c.move = bt.dashDir end

  -- disparo vertical: dispara si la bola estara encima cuando llegue el arpon
  if not p.shot and bt.fireCd <= 0 and not p.air and p.dashT < 0 then
    local go = false
    for _, b in ipairs(self.balls) do
      local t = math.max(0, (CFG.FLOOR - b.y) / CFG.SHOT_SPEED)
      if math.abs(b.x + b.vx * t - p.x) < CFG.BALL_RADIUS[b.size] * 0.9 then go = true; break end
    end
    if not go and boss and math.abs(boss.x - p.x) < boss.rx * 0.7 then go = true end
    if go and math.random() < 0.85 then c.fire = true; c.move = 0; bt.fireCd = rnd(0.2, 0.45) end
  end
  -- cuerpo a cuerpo: bola baja o minion pegados, de cara a ellos
  if p.slashT <= 0 and p.slashCd <= 0 and p.dashT < 0 then
    local close = nil
    for _, b in ipairs(self.balls) do
      if math.abs(b.x - p.x) < CFG.MELEE.REACH + CFG.BALL_RADIUS[b.size] and b.y > CFG.FLOOR - 70 - CFG.BALL_RADIUS[b.size] then close = b; break end
    end
    if not close then
      for _, e in ipairs(self.enemies) do
        if not e.dead and math.abs(e.x - p.x) < CFG.MELEE.REACH + 10 then close = e; break end
      end
    end
    if close and math.random() < 0.6 then
      if sign(close.x - p.x) ~= 0 then p.face = sign(close.x - p.x) end
      c.melee = true
    end
  end
  return c
end

end
