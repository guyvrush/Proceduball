-- Pantalla de configuracion de controles (desde OPCIONES o desde la pausa).
-- Cada accion tiene dos huecos: se elige uno y se pulsa el boton nuevo.
local G = require("gfx")
local A = require("snd")
local I = require("input")

local C = {}
C.__index = C

local ROW0, ROWH = 28, 21

function C.new(app, fromPause)
  local self = setmetatable({}, C)
  self.app = app
  self.fromPause = fromPause
  self.row, self.col = 1, 1
  self.capture = nil       -- { act, slot, t }
  self.msg, self.msgT = nil, 0
  self.time = 0
  return self
end

function C:rows() return #I.ACTIONS + 2 end

function C:startCapture(row, col)
  local act = I.ACTIONS[row]
  self.capture = { act = act.id, slot = col, t = 5, wait = 0.25 }
  A.sfx("sfx_accept")
end

function C:assign(btn)
  local cap = self.capture
  -- el boton deja de estar en otras acciones (para que no haga dos cosas a la vez)
  for _, a in ipairs(I.ACTIONS) do
    local m = I.map[a.id]
    for s = 1, 2 do
      if m[s] == btn and not (a.id == cap.act and s == cap.slot) then m[s] = "" end
    end
  end
  I.map[cap.act][cap.slot] = btn
  I.save()
  self.capture = nil
  self.msg, self.msgT = "Guardado: " .. I.BY_ID[btn].label, 1.6
  A.sfx("sfx_accept")
end

function C:activate()
  local n = #I.ACTIONS
  if self.row <= n then self:startCapture(self.row, self.col)
  elseif self.row == n + 1 then
    I.reset()
    self.msg, self.msgT = "Controles por defecto", 1.6
    A.sfx("sfx_accept")
  else
    A.sfx("sfx_move")
    return "done"
  end
end

function C:update(dt, c)
  self.time = self.time + dt
  if self.msgT > 0 then self.msgT = self.msgT - dt end
  if self.capture then
    local cap = self.capture
    cap.t = cap.t - dt
    if cap.wait > 0 then cap.wait = cap.wait - dt; return end
    if cap.t <= 0 then self.capture = nil; self.msg, self.msgT = "Sin cambios", 1.2; return end
    if I.lastPressed == "select" then
      -- SELECT deja el hueco vacio (y queda reservado para salir desde la pausa)
      I.map[cap.act][cap.slot] = ""
      I.save()
      self.capture = nil
      self.msg, self.msgT = "Hueco vacío", 1.2
    elseif I.lastPressed then
      self:assign(I.lastPressed)
    end
    return
  end
  local n = self:rows()
  if c.navUp then self.row = (self.row - 2) % n + 1; A.sfx("sfx_move", 0.7) end
  if c.navDown then self.row = self.row % n + 1; A.sfx("sfx_move", 0.7) end
  if (c.navLeft or c.navRight) and self.row <= #I.ACTIONS then self.col = 3 - self.col; A.sfx("sfx_move", 0.7) end
  if c.confirm then return self:activate() end
  if c.back then A.sfx("sfx_move"); return "done" end
  if self.app.tapRow then
    local r, col = self.app.tapRow, self.app.tapCol
    self.app.tapRow = nil
    self.row, self.col = r, col or self.col
    return self:activate()
  end
end

function C:touch(x, y)
  if self.capture then return end
  local r = math.floor((y - ROW0) / ROWH) + 1
  if r >= 1 and r <= self:rows() then
    self.app.tapRow = r
    self.app.tapCol = x < 238 and 1 or 2
  end
end

function C:drawTop()
  G.box(0, 0, 400, 240, 0x0a0820)
  G.text("CONTROLES", 200, 20, { size = 26, align = "center", color = 0xffd23f, stroke = 2 })
  local lines
  if self.capture then
    local label
    for _, a in ipairs(I.ACTIONS) do if a.id == self.capture.act then label = a.label end end
    lines = "Pulsa el botón para\n" .. label .. "\n\n(SELECT: dejar vacío · espera " .. math.ceil(self.capture.t) .. " s: cancelar)"
  else
    lines = "Elige una acción y un hueco con la cruceta\ny pulsa A (o tócalo en la pantalla de abajo).\n\nLos cambios se guardan en la tarjeta SD\ny se mantienen al actualizar el juego.\n\nB: volver"
  end
  G.text(lines, 200, 70, { size = 13, align = "center" })
  if self.msg and self.msgT > 0 then G.text(self.msg, 200, 205, { size = 14, align = "center", color = 0x3bceac }) end
end

function C:drawBottom()
  G.box(0, 0, 320, 240, 0x15102e)
  G.text("ACCIÓN", 8, 6, { size = 11, color = 0xc4ccd8, stroke = 0 })
  G.text("BOTÓN 1", 196, 6, { size = 11, align = "center", color = 0xc4ccd8, stroke = 0 })
  G.text("BOTÓN 2", 280, 6, { size = 11, align = "center", color = 0xc4ccd8, stroke = 0 })
  local blink = math.floor(self.time * 3) % 2 == 0
  for r = 1, self:rows() do
    local y = ROW0 + (r - 1) * ROWH
    local sel = r == self.row
    if r <= #I.ACTIONS then
      local a = I.ACTIONS[r]
      G.text(a.label, 6, y + 4, { size = 10, color = sel and 0xffd23f or 0xffffff, stroke = 0 })
      for s = 1, 2 do
        local x = s == 1 and 156 or 240
        local on = sel and self.col == s
        local cap = self.capture and self.capture.act == a.id and self.capture.slot == s
        G.box(x, y + 1, 78, ROWH - 3, cap and (blink and 0xff8c1e or 0x2a2150) or (on and 0xffd23f or 0x2a2150))
        local b = I.map[a.id][s]
        local t = cap and "..." or (b ~= "" and I.BY_ID[b].label:gsub("CRUCETA ", "") or "-")
        G.text(t, x + 39, y + 4, { size = 10, align = "center", color = on and not cap and 0x15102e or 0xffffff, stroke = 0 })
      end
    else
      local t = r == #I.ACTIONS + 1 and "RESTABLECER POR DEFECTO" or "VOLVER"
      G.box(40, y + 1, 240, ROWH - 3, sel and 0xffd23f or 0x2a2150)
      G.text(t, 160, y + 4, { size = 11, align = "center", color = sel and 0x15102e or 0xffffff, stroke = 0 })
    end
  end
end

return C
