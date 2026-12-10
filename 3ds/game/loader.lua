-- Pantalla de carga: carga todas las imagenes y efectos al arrancar para que no haya
-- tirones (ni cortes de audio) cuando aparecen por primera vez en la partida
local META = require("meta")
local G = require("gfx")
local A = require("snd")

local L = {}
L.__index = L

function L.new(app)
  local self = setmetatable({}, L)
  self.app = app
  local list = { "menu_bg", "logo", "hud_face", "hud_face_hurt", "hud_heart", "hud_heart_empty", "hud_jedi_face", "hud_jedi_face_hurt",
    "hud_s_face", "hud_s_face_hurt", "hud_s_jedi_face", "hud_s_jedi_face_hurt", "bump_hero", "bump_jedi", "bump_hero_s", "bump_jedi_s", "menu_touch_bg" }
  for k in pairs(META.img) do list[#list + 1] = k end
  for k in pairs(META.fonts) do list[#list + 1] = "font" .. k end
  for _, k in ipairs(require("menu").PRELOAD) do list[#list + 1] = k end
  table.sort(list, function(a, b) return a < b end)
  self.list = list
  self.sfx = A.SFX
  self.i = 0
  self.total = #list + #self.sfx
  return self
end

function L:update(dt)
  -- carga durante ~25 ms por frame
  local t0 = love.timer.getTime and love.timer.getTime() or 0
  repeat
    self.i = self.i + 1
    local i = self.i
    if i <= #self.list then G.image(self.list[i])
    elseif i <= self.total then A.load(self.sfx[i - #self.list]) end
    local now = love.timer.getTime and love.timer.getTime() or (t0 + 1)
  until self.i >= self.total or now - t0 > 0.025
  if self.i >= self.total then
    collectgarbage("collect")
    self.app:goMenu()
  end
end

function L:drawTop()
  G.box(0, 0, 400, 240, 0x15102e)
  if G.image("logo") then G.pic("logo", 200, 70, 1, { ox = 0.5, oy = 0.5 }) end
  local p = self.i / self.total
  G.box(100, 180, 200, 10, 0x2a2150)
  G.box(100, 180, math.floor(200 * p), 10, 0xffd23f)
end

function L:drawBottom()
  G.box(0, 0, 320, 240, 0x15102e)
end

return L
