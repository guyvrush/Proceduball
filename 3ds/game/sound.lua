-- Submenu SONIDO (desde OPCIONES o desde la pausa): volumen de musica y de efectos (0-100 %)
local G = require("gfx")
local A = require("snd")
local Save = require("save")

local S = {}
S.__index = S

local ROWS = { "MÚSICA", "EFECTOS", "VOLVER" }
local Y0, DY = 70, 44

function S.new(app, fromPause)
  local self = setmetatable({}, S)
  self.app = app
  self.fromPause = fromPause
  self.sel = 1
  self.done = false
  return self
end

function S:value(i) return i == 1 and A.volMusic or A.volSfx end

function S:change(i, d)
  local m, s = A.volMusic, A.volSfx
  if i == 1 then m = math.max(0, math.min(100, m + d)) else s = math.max(0, math.min(100, s + d)) end
  if m == A.volMusic and s == A.volSfx then return end
  A.setVolumes(m, s)
  Save.set("volMusic", m); Save.set("volSfx", s)
  A.sfx("sfx_move", 1)          -- se oye al volumen nuevo de efectos
end

function S:update(dt, c)
  if self.done then return "done" end
  if c.navUp then self.sel = (self.sel - 2) % #ROWS + 1; A.sfx("sfx_move", 0.7) end
  if c.navDown then self.sel = self.sel % #ROWS + 1; A.sfx("sfx_move", 0.7) end
  if self.sel <= 2 then
    if c.navLeft then self:change(self.sel, -10) end
    if c.navRight then self:change(self.sel, 10) end
  end
  if (c.confirm and self.sel == 3) or c.back then A.sfx("sfx_move"); return "done" end
end

function S:touch(x, y)
  for i = 1, #ROWS do
    local y0 = Y0 + (i - 1) * DY - 14
    if y >= y0 and y < y0 + DY then
      self.sel = i
      if i == 3 then A.sfx("sfx_move"); self.done = true
      elseif x < 160 + 40 and x >= 120 then self:change(i, -10)
      elseif x >= 160 + 80 then self:change(i, 10) end
    end
  end
end

function S:drawBottom()
  G.pic("menu_touch_bg", 0, 0, 1)
  G.rbox(18, 10, 284, 196, 10, 0x0a0820, 0.55)
  G.rframe(18, 10, 284, 196, 10, 0xffd23f, 0.6, 2)
  G.text("SONIDO", 160, 22, { size = 14, align = "center", color = 0xffd23f })
  for i, label in ipairs(ROWS) do
    local sel = i == self.sel
    local y = Y0 + (i - 1) * DY
    local col = sel and 0xffd23f or 0xffffff
    if i == 3 then
      G.text(sel and "▶ VOLVER ◀" or "VOLVER", 160, y - 6, { size = 16, align = "center", color = col, stroke = 2 })
    else
      G.text(label, 40, y - 10, { size = 15, color = col, stroke = 2 })
      local v = self:value(i)
      G.text("◀", 140, y - 10, { size = 15, color = col })
      G.text(v .. "%", 200, y - 10, { size = 15, align = "center", color = col, stroke = 2 })
      G.text("▶", 262, y - 10, { size = 15, align = "right", color = col })
      G.box(150, y + 10, 100, 5, 0x2a2150)
      G.box(150, y + 10, v, 5, sel and 0xffd23f or 0x3bceac)
    end
  end
  G.text("◀ ▶ ajustar · B: volver", 160, 222, { size = 10, align = "center", color = 0xe0e6f0 })
end

return S
