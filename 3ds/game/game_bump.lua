-- Coop: choque de punos al pasar de acto (tras ganar al jefe), como en el juego web.
-- El J1 entra por la izquierda y el J2 por la derecha: primero despacio hasta el 72 % del
-- recorrido, un momento casi quietos y encarados, y el golpe rapido. Impacto: pantalla en
-- blanco con los dos en silueta gris, estallido y temblor; la fase siguiente se prepara
-- detras del blanco, se separan y el blanco se desvanece.
local CFG = require("cfg")
local G = require("gfx")
local A = require("snd")
local lg = love.graphics

local SLOW, HOLD, FAST = 1.3, 0.9, 0.2
local HIT = SLOW + HOLD + FAST
-- en el dibujo: el prota mira a la derecha, IT a la izquierda
local ART = { hero = { key = "bump_hero", right = true }, jedi = { key = "bump_jedi", right = false } }

local function easeOutSine(t) return math.sin(t * math.pi / 2) end
local function easeInOutSine(t) return -(math.cos(math.pi * t) - 1) / 2 end
local function easeInCubic(t) return t * t * t end

return function(Game)

function Game:startBump()
  local imgs = {}
  for i = 1, 2 do
    local q = self.players[i]
    local a = q and ART[q.char]
    if not a or not G.image(a.key) then self.level = self.level + 1; self:startLevel(); return end
    local im = G.image(a.key)
    local w = im:getWidth()
    local left = i == 1
    -- los punos se encuentran en el centro (el puno de cada dibujo va en su borde)
    local meetX = 200 + (left and 1 or -1) * w * 0.01
    local outX = left and -20 or 420
    imgs[i] = { key = a.key, left = left, flip = left ~= a.right, w = w, h = im:getHeight(),
      outX = outX, meetX = meetX, midX = outX + (meetX - outX) * 0.72, holdX = outX + (meetX - outX) * 0.77, x = outX }
  end
  self.bump = { t = 0, imgs = imgs, white = 0, hit = false, burst = 0 }
  self.state = "bump"
  self:showBanner("", "")
  for _, q in ipairs(self.players) do q.shot = nil end
end

function Game:updateBump(dt)
  local b = self.bump
  b.t = b.t + dt
  local t = b.t
  for _, im in ipairs(b.imgs) do
    if t < SLOW then im.x = im.outX + (im.midX - im.outX) * easeOutSine(t / SLOW)
    elseif t < SLOW + HOLD then im.x = im.midX + (im.holdX - im.midX) * easeInOutSine((t - SLOW) / HOLD)
    elseif t < HIT then im.x = im.holdX + (im.meetX - im.holdX) * easeInCubic((t - SLOW - HOLD) / FAST)
    else
      local u = math.max(0, math.min(1, (t - HIT - 0.26) / 0.56))
      im.x = im.meetX + (im.outX - im.meetX) * easeInCubic(u)
    end
  end
  if not b.hit and t >= HIT then
    b.hit = true
    b.white = 1
    self:shake(260, 0.012)
    A.sfx("sfx_pop", 1)
    A.sfx("sfx_hurt", 0.5)
    -- detras del blanco ya se prepara la fase siguiente
    self.level = self.level + 1
    self:startLevel()
  end
  if b.hit then
    b.burst = t - HIT
    b.white = 1 - math.max(0, math.min(1, (t - HIT - 0.7) / 0.52))
    if t >= HIT + 1.25 then self.bump = nil end
  end
end

function Game:drawBump()
  local b = self.bump
  if not b then return end
  G.layer(-1)
  if b.white > 0 then
    lg.setColor(1, 1, 1, b.white)
    lg.rectangle("fill", 0, 0, 400, 240)
  end
  for _, im in ipairs(b.imgs) do
    local key = b.hit and (im.key .. "_s") or im.key
    local img = G.image(key) or G.image(im.key)
    if img then
      -- apoyados en el borde de abajo; origen en el borde del puno (derecha para el J1)
      local x = math.floor(im.x + G.par() + 0.5)
      local sx = im.flip and -1 or 1
      -- con flip el dibujo se refleja sobre su origen: el origen en x pasa a ser el otro borde
      local ox = im.left and (im.flip and 0 or im.w) or (im.flip and im.w or 0)
      lg.setColor(1, 1, 1, 1)
      lg.draw(img, x, 240, 0, sx, 1, ox, im.h)
    end
  end
  if b.hit and b.burst < 0.38 then
    local k = 1 + 0.15 * b.burst / 0.38
    local al = 1 - b.burst / 0.38
    lg.setColor(0x8c / 255, 0x8c / 255, 0x98 / 255, al)
    for n = 0, 13 do
      local a = n / 14 * math.pi * 2
      local r0, r1 = 30 * 0.42 * k, (140 + (n % 2) * 70) * 0.42 * k
      lg.setLineWidth(n % 2 == 1 and 3 or 4)
      local cx, cy = 200 + G.par(), 120
      lg.line(cx + math.cos(a) * r0, cy + math.sin(a) * r0, cx + math.cos(a) * r1, cy + math.sin(a) * r1)
    end
  end
  lg.setColor(1, 1, 1, 1)
  G.layer(0)
end

end
