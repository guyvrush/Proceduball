-- Dibujo: el juego usa coordenadas de 960x540 y aqui se pasan a la pantalla de arriba
-- (400x240). Las imagenes ya vienen reducidas (tools/convert_assets.py) al tamano al que
-- se ven normalmente; meta.lua guarda cuanto se redujo cada una.
local CFG = require("cfg")
local META = require("meta")

local G = {}
local lg = love.graphics
G.S = 400 / CFG.W                -- escala del juego a la pantalla
G.shakeX, G.shakeY = 0, 0        -- temblor de camara (unidades del juego)
-- 3D: ojo que se esta dibujando (-1 izquierdo, 1 derecho, 0 sin 3D), fuerza del deslizador
-- y profundidad de la capa actual (px de separacion con el deslizador al maximo;
-- positivo = hacia dentro de la pantalla, negativo = hacia fuera)
G.eye, G.depth3d, G.layerDepth = 0, 0, 0
function G.layer(d) G.layerDepth = d or 0 end
local function par() return G.eye * G.depth3d * G.layerDepth end
G.par = par
local cache = {}
local quads = {}

local function rgb(c, a)
  local r = math.floor(c / 65536) % 256
  local g = math.floor(c / 256) % 256
  local b = c % 256
  return r / 255, g / 255, b / 255, a or 1
end
G.rgb = rgb

function G.color(c, a)
  lg.setColor(rgb(c, a))
end

function G.image(key)
  local im = cache[key]
  if im == nil then
    local ok, res = pcall(lg.newImage, "img/" .. key .. ".png")
    im = ok and res or false
    if not ok then print("sin imagen " .. key .. ": " .. tostring(res)) end
    cache[key] = im
  end
  return im or nil
end

function G.has(key) return META.img[key] ~= nil or G.image(key) ~= nil end

-- tamano original (pixeles del sprite del juego web)
function G.size(key)
  local m = META.img[key]
  if m then return m.w, m.h end
  local im = G.image(key)
  if im then return im:getWidth(), im:getHeight() end
  return 1, 1
end

-- de coordenadas del juego a la pantalla de arriba
function G.sx(x) return math.floor((x + G.shakeX) * G.S + par() + 0.5) end
function G.sy(y) return math.floor((y + CFG.OY + G.shakeY) * G.S + 0.5) end

-- Dibuja un sprite. o = { ox, oy (origen 0..1, por defecto 0.5, 1 si no), sx, sy (escala del
-- juego web), r (radianes), flip, flipY, alpha, tint (0xRRGGBB), white (0..1 destello) }
function G.spr(key, x, y, o)
  if not key then return end
  local im = G.image(key)
  if not im then return end
  o = o or {}
  local m = META.img[key] or { w = im:getWidth(), h = im:getHeight(), fx = 1, fy = 1, oy0 = 0, ox0 = 0 }
  local sx = o.sx or 1
  local sy = o.sy or sx
  local kx, ky = sx * G.S / m.fx, sy * G.S / m.fy
  if o.flip then kx = -kx end
  if o.flipY then ky = -ky end
  local ox, oy = (o.ox or 0.5) * m.w, (o.oy or 0.5) * m.h
  if o.px then ox = o.px end          -- origen en pixeles del sprite
  if o.py then oy = o.py end
  local a = o.alpha or 1
  if o.tint then lg.setColor(rgb(o.tint, a)) else lg.setColor(1, 1, 1, a) end
  local X, Y = G.sx(x), G.sy(y)
  local q = o.crop and G.quad(key, im, o.crop, m) or nil
  if q then
    lg.draw(im, q, X, Y, o.r or 0, kx, ky, (ox + (m.ox0 or 0)) * m.fx, (oy + m.oy0) * m.fy)
  else
    lg.draw(im, X, Y, o.r or 0, kx, ky, (ox + (m.ox0 or 0)) * m.fx, (oy + m.oy0) * m.fy)
  end
  if o.white and o.white > 0 then
    lg.setBlendMode("add")
    lg.setColor(1, 1, 1, o.white * a)
    for _ = 1, 2 do
      if q then lg.draw(im, q, X, Y, o.r or 0, kx, ky, (ox + (m.ox0 or 0)) * m.fx, (oy + m.oy0) * m.fy)
      else lg.draw(im, X, Y, o.r or 0, kx, ky, (ox + (m.ox0 or 0)) * m.fx, (oy + m.oy0) * m.fy) end
    end
    lg.setBlendMode("alpha")
  end
  lg.setColor(1, 1, 1, 1)
end

-- recorte horizontal (la viga que asoma de la boca): ancho en pixeles del sprite original
function G.quad(key, im, w, m)
  local pw = math.max(1, math.floor(w * m.fx + 0.5))
  local k = key .. ":" .. pw
  local q = quads[k]
  if not q then
    q = lg.newQuad(0, 0, pw, im:getHeight(), im:getWidth(), im:getHeight())
    quads[k] = q
  end
  return q
end

-- Primitivas en coordenadas del juego
function G.rect(x, y, w, h, c, a)
  G.color(c, a)
  local X, Y = G.sx(x), G.sy(y)
  lg.rectangle("fill", X, Y, math.max(1, G.sx(x + w) - X), math.max(1, G.sy(y + h) - Y))
end

function G.line(pts, c, a, width)
  G.color(c, a)
  lg.setLineWidth(width or 1)
  local s = {}
  for i = 1, #pts, 2 do
    s[#s + 1] = (pts[i] + G.shakeX) * G.S + par()
    s[#s + 1] = (pts[i + 1] + CFG.OY + G.shakeY) * G.S
  end
  if #s >= 4 then lg.line(s) end
end

function G.tri(x1, y1, x2, y2, x3, y3, c)
  G.color(c)
  local f = function(x, y) return (x + G.shakeX) * G.S + par(), (y + CFG.OY + G.shakeY) * G.S end
  local a1, b1 = f(x1, y1)
  local a2, b2 = f(x2, y2)
  local a3, b3 = f(x3, y3)
  lg.polygon("fill", a1, b1, a2, b2, a3, b3)
end

-- Textos con fuentes de mapa de bits propias (img/fontNNo con borde, img/fontNNp sin borde).
-- Tamano en pixeles de la pantalla; se elige el atlas mas cercano y se escala.
local FONTS = META.fonts
local fquads = {}
-- atlas del tamano mas cercano (pixel a pixel si el tamano existe); plain = sin borde
local function fontFor(size, plain)
  local best = META.FONT_SIZES[1]
  for _, v in ipairs(META.FONT_SIZES) do
    if math.abs(v - size) < math.abs(best - size) then best = v end
  end
  local key = best .. (plain and "p" or "o")
  local atlas = G.image("font" .. key)
  local k = size / best
  if atlas and k ~= 1 and not fquads["lin" .. key] then
    fquads["lin" .. key] = true
    if atlas.setFilter then pcall(atlas.setFilter, atlas, "linear", "linear") end
  end
  return key, FONTS[key], atlas, k
end

-- recorre un texto UTF-8 devolviendo codigos de caracter
local function codes(str)
  local out = {}
  for ch in string.gmatch(str, "[%z\1-\127\194-\244][\128-\191]*") do
    local c1 = ch:byte(1)
    local cp = c1
    if c1 >= 240 then cp = ((c1 % 8) * 262144) + ((ch:byte(2) % 64) * 4096) + ((ch:byte(3) % 64) * 64) + (ch:byte(4) % 64)
    elseif c1 >= 224 then cp = ((c1 % 16) * 4096) + ((ch:byte(2) % 64) * 64) + (ch:byte(3) % 64)
    elseif c1 >= 192 then cp = ((c1 % 32) * 64) + (ch:byte(2) % 64) end
    out[#out + 1] = cp
  end
  return out
end
local codeCache = setmetatable({}, { __mode = "k" })
local lineCache = {}
local function lineCodes(str)
  local r = lineCache[str]
  if not r then
    r = {}
    for line in string.gmatch(str .. "\n", "(.-)\n") do r[#r + 1] = codes(line) end
    lineCache[str] = r
  end
  return r
end

local function lineWidth(fm, cs)
  local w = 0
  for i = 1, #cs do
    local g = fm.g[cs[i]] or fm.g[63]
    w = w + g[6]
  end
  return w
end

function G.textWidth(str, size)
  local _, fm, _, k = fontFor(size or 14)
  local w = 0
  for _, cs in ipairs(lineCodes(str)) do w = math.max(w, lineWidth(fm, cs)) end
  return w * k
end

function G.text(str, x, y, o)
  o = o or {}
  local b, fm, atlas, k = fontFor(o.size or 14, o.stroke == 0)
  if not atlas then return 0 end
  local lines = lineCodes(str)
  local align = o.align or "left"
  local a = o.alpha or 1
  lg.setColor(rgb(o.color or 0xffffff, a))
  local lh = fm.h * k
  local aw, ah = atlas:getWidth(), atlas:getHeight()
  local px = par()
  for li, cs in ipairs(lines) do
    local w = lineWidth(fm, cs) * k
    local X = x
    if align == "center" then X = x - w / 2 elseif align == "right" then X = x - w end
    X = math.floor(X + px + 0.5)
    local Y = math.floor(y + (li - 1) * lh + 0.5)
    local pen = 0
    for i = 1, #cs do
      local cp = cs[i]
      local g = fm.g[cp] or fm.g[63]
      if cp ~= 32 then
        local key = b .. cp
        local q = fquads[key]
        if not q then q = lg.newQuad(g[1], g[2], g[3], g[4], aw, ah); fquads[key] = q end
        lg.draw(atlas, q, X + (pen + g[5]) * k, Y - fm.stroke * k, 0, k, k)
      end
      pen = pen + g[6]
    end
  end
  lg.setColor(1, 1, 1, 1)
  return lh * #lines
end

-- Rectangulos en pantalla (pixeles reales)
function G.box(x, y, w, h, c, a)
  G.color(c, a)
  lg.rectangle("fill", math.floor(x + par()), math.floor(y), math.floor(w), math.floor(h))
  lg.setColor(1, 1, 1, 1)
end

function G.frame(x, y, w, h, c, a, lw)
  G.color(c, a)
  lg.setLineWidth(lw or 1)
  lg.rectangle("line", math.floor(x) + 0.5, math.floor(y) + 0.5, math.floor(w) - 1, math.floor(h) - 1)
  lg.setColor(1, 1, 1, 1)
end

-- Recuadro con esquinas redondeadas (filas sin solapes: la transparencia no se dobla)
function G.rbox(x, y, w, h, r, c, a)
  G.color(c, a)
  x, y, w, h = math.floor(x + par()), math.floor(y), math.floor(w), math.floor(h)
  lg.rectangle("fill", x, y + r, w, h - 2 * r)
  for i = 0, r - 1 do
    local dy = r - i - 0.5
    local inset = math.floor(r - math.sqrt(r * r - dy * dy) + 0.5)
    lg.rectangle("fill", x + inset, y + i, w - 2 * inset, 1)
    lg.rectangle("fill", x + inset, y + h - 1 - i, w - 2 * inset, 1)
  end
  lg.setColor(1, 1, 1, 1)
end

function G.rframe(x, y, w, h, r, c, a, lw)
  G.color(c, a)
  lg.setLineWidth(lw or 1)
  x, y = math.floor(x + par()) + 0.5, math.floor(y) + 0.5
  w, h = math.floor(w) - 1, math.floor(h) - 1
  local pts = {}
  local corners = { { x + w - r, y + r, -math.pi / 2 }, { x + w - r, y + h - r, 0 }, { x + r, y + h - r, math.pi / 2 }, { x + r, y + r, math.pi } }
  for _, cn in ipairs(corners) do
    for k = 0, 4 do
      local an = cn[3] + (math.pi / 2) * k / 4
      pts[#pts + 1] = cn[1] + math.cos(an) * r
      pts[#pts + 1] = cn[2] + math.sin(an) * r
    end
  end
  pts[#pts + 1] = pts[1]; pts[#pts + 1] = pts[2]
  lg.line(pts)
  lg.setColor(1, 1, 1, 1)
end

-- Imagen en pantalla real (pantalla de abajo, menus): esquina (x, y), escala k
G.linear = {}
function G.pic(key, x, y, k, o)
  local im = G.image(key)
  if not im then return 0, 0 end
  o = o or {}
  lg.setColor(1, 1, 1, o.alpha or 1)
  local ox = (o.ox or 0) * im:getWidth()
  local oy = (o.oy or 0) * im:getHeight()
  if o.smooth then
    -- posicion con decimales (movimiento suave): la imagen debe tener filtro lineal
    if not G.linear[key] and im.setFilter then G.linear[key] = true; pcall(im.setFilter, im, "linear", "linear") end
    lg.draw(im, x + par(), y, 0, k or 1, k or 1, ox, oy)
  else
    lg.draw(im, math.floor(x + par() + 0.5), math.floor(y + 0.5), 0, k or 1, k or 1, ox, oy)
  end
  lg.setColor(1, 1, 1, 1)
  return im:getWidth() * (k or 1), im:getHeight() * (k or 1)
end

return G
