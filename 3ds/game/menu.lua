-- Menu principal, opciones y selector de niveles (beta)
local CFG = require("cfg")
local G = require("gfx")
local A = require("snd")
local Save = require("save")

local M = {}
M.__index = M

local BTN_Y0, BTN_H, BTN_GAP = 40, 34, 8
local LV_X0, LV_DX, LV_W, LV_Y1, LV_DY = 10, 102, 96, 50, 50
local BOSS_FACE = { "boss0", "boss2_j0", "boss3_a0" }
local BOSS_NAME = { CFG.BOSS.NAME, CFG.BOSS2.NAME, CFG.BOSS3.NAME }

function M.new(app, page)
  local self = setmetatable({}, M)
  self.app = app
  self.page = page or "main"
  self.sel = 1
  self.time = 0
  self.starting = nil
  self.toast, self.toastT = nil, 0
  self.pick = Save.get("lastPicked", 1)
  if self.pick > CFG.DEMO_LAST_ACT * 3 then self.pick = 1 end
  self.lvView = CFG.actOf(self.pick)
  A.music("music_menu")
  return self
end

function M:items()
  if self.page == "main" then return { "EMPEZAR", "OPCIONES", "SALIR" } end
  if self.page == "options" then
    if CFG.BETA then return { "SELECTOR DE NIVELES", "CONTROLES", "VOLVER" } end
    return { "CONTROLES", "VOLVER" }
  end
  return {}
end

function M:go(page) self.page = page; self.sel = 1 end

function M:startGame(level)
  self.starting = { t = 0.75, level = level }
  A.stop()
  A.sfx("sfx_start")
end

function M:activate(i)
  local label = self:items()[i]
  if label ~= "EMPEZAR" then A.sfx("sfx_accept") end
  if label == "EMPEZAR" then self:startGame(1)
  elseif label == "OPCIONES" then self:go("options")
  elseif label == "SALIR" then love.event.quit()
  elseif label == "SELECTOR DE NIVELES" then self:go("levels")
  elseif label == "CONTROLES" then self.sub = require("controls").new(self.app, false)
  elseif label == "VOLVER" then self:go("main") end
end

-- niveles visibles en el selector: 3 por acto (hasta el ultimo acto de la beta)
function M:levelCount() return CFG.DEMO_LAST_ACT * CFG.BOSS_EVERY end

function M:update(dt, c)
  self.time = self.time + dt
  if self.toastT > 0 then self.toastT = self.toastT - dt end
  if self.sub then
    if self.sub:update(dt, c) == "done" then self.sub = nil end
    return
  end
  if self.starting then
    self.starting.t = self.starting.t - dt
    if self.starting.t <= 0 then self.app:startGame(self.starting.level) end
    return
  end
  if self.page == "levels" then return self:updateLevels(c, dt) end
  local n = #self:items()
  if c.navUp then self.sel = (self.sel - 2) % n + 1; A.sfx("sfx_move", 0.7) end
  if c.navDown then self.sel = self.sel % n + 1; A.sfx("sfx_move", 0.7) end
  if c.confirm then self:activate(self.sel) end
  if c.back and self.page ~= "main" then self:go("main"); A.sfx("sfx_move") end
  if self.app.tapItem then
    local i = self.app.tapItem
    self.app.tapItem = nil
    if i <= n then self.sel = i; self:activate(i) end
  end
end

function M:updateLevels(c, dt)
  local target = CFG.actOf(self.pick)
  self.lvView = self.lvView + (target - self.lvView) * math.min(1, (dt or 0.016) * 9)
  if math.abs(target - self.lvView) < 0.002 then self.lvView = target end
  local n = self:levelCount()
  local p = self.pick
  -- izquierda / derecha: acto (misma fase); arriba / abajo: fase dentro del acto
  local st = (p - 1) % 3
  if c.navLeft then p = p - 3 end
  if c.navRight then p = p + 3 end
  if c.navUp and st > 0 then p = p - 1 end
  if c.navDown and st < 2 then p = p + 1 end
  if p ~= self.pick then
    if p >= 1 and p <= n then self.pick = p; A.sfx("sfx_move", 0.7) end
  end
  local go = c.confirm
  if self.app.tapItem then
    local i = self.app.tapItem
    self.app.tapItem = nil
    if i == -1 then self:go("options"); A.sfx("sfx_move"); return end
    if i >= 1 and i <= n then
      if i == self.pick then go = true else self.pick = i; A.sfx("sfx_move", 0.7) end
    end
  end
  if go then
    Save.set("lastPicked", self.pick)
    self:startGame(self.pick)
  elseif c.back then
    self:go("options"); A.sfx("sfx_move")
  end
end

function M:touch(x, y)
  if self.sub then if self.sub.touch then self.sub:touch(x, y) end return end
  if self.page == "levels" then
    if y >= 206 then self.app.tapItem = -1; return end
    local col = math.floor((x - LV_X0) / LV_DX)
    local row = math.floor((y - LV_Y1) / LV_DY)
    if col >= 0 and col < CFG.DEMO_LAST_ACT and row >= 0 and row < 3 then self.app.tapItem = col * 3 + row + 1 end
    return
  end
  for i = 1, #self:items() do
    local by = BTN_Y0 + (i - 1) * (BTN_H + BTN_GAP)
    if y >= by and y < by + BTN_H and x >= 30 and x < 290 then self.app.tapItem = i end
  end
end

function M:badge(x, y)
  local tag = CFG.BETA and "BETA" or "DEMO"
  local w = G.textWidth(tag, 14) + 14
  G.box(x - w, y, w, 20, 0x000000)
  G.box(x - w + 2, y + 2, w - 4, 16, CFG.BETA and 0xff8c1e or 0x3bc8f0)
  G.text(tag, x - w / 2, y + 3, { size = 14, align = "center", color = 0x000000, stroke = 0 })
end

function M:drawTop()
  if self.sub then self.sub:drawTop(); return end
  if self.page == "levels" then return self:drawLevelsTop() end
  G.layer(5)
  G.pic("menu_bg", -6, 0, 1)
  G.layer(-1)
  local lw, lh = G.pic("logo", 290 - 105, 6, 1)
  self:badge(290 + 105 - 4, 6 + lh - 14)
  local best = Save.get("record", 0)
  G.text("RÉCORD  " .. string.format("%06d", math.floor(best)), 290, 6 + lh + 10, { size = 13, align = "center", color = 0x3bceac })
  G.text((CFG.BETA and "BETA v" or "DEMO v") .. CFG.VERSION .. " · 3DS", 396, 224, { size = 10, align = "right", color = CFG.BETA and 0xffb347 or 0x7fe0ff })
  if self.starting and math.floor(self.time / 0.08) % 2 == 0 then
    G.box(0, 0, 400, 240, 0xffe678, 0.25)
  end
  G.layer(0)
end

-- Selector (pantalla de arriba): el escenario del acto en grande, que se desliza al cambiar
-- de acto; en las fases de jefe, su cara en el centro
function M:drawLevelsTop()
  G.box(0, 0, 400, 240, 0x000000)
  for act = 1, CFG.DEMO_LAST_ACT do
    local dx = (act - self.lvView) * 430
    if dx > -440 and dx < 440 then
      local info = CFG.ACTS[math.min(act, #CFG.ACTS)]
      G.layer(5)
      local im = G.image(info.bg)
      if im then
        local k = 240 / im:getHeight()
        G.pic(info.bg, 200 + dx, 0, k, { ox = 0.5 })
      end
      G.layer(0)
      if CFG.isBossLevel(self.pick) and act == CFG.actOf(self.pick) then
        local face = G.image(BOSS_FACE[act])
        if face then
          G.layer(-2)
          local pulse = 1 + 0.03 * math.sin(self.time * 4)
          G.pic(BOSS_FACE[act], 200 + dx, 104, 130 / face:getHeight() * pulse, { ox = 0.5, oy = 0.5 })
          G.layer(0)
        end
      end
    end
  end
  local lv = self.pick
  G.layer(-1)
  G.box(0, 184, 400, 56, 0x0a0820, 0.8)
  local t = CFG.actName(lv)
  if CFG.isBossLevel(lv) then t = t .. "  ·  " .. BOSS_NAME[CFG.actOf(lv)] end
  G.text(t, 200, 190, { size = 20, align = "center", color = CFG.isBossLevel(lv) and 0xff5a5a or 0xffffff })
  G.text("A: jugar · B: volver", 200, 220, { size = 11, align = "center", color = 0xc4ccd8 })
  G.layer(0)
  if self.starting and math.floor(self.time / 0.08) % 2 == 0 then G.box(0, 0, 400, 240, 0xffe678, 0.25) end
end

function M:drawBottom()
  if self.sub then self.sub:drawBottom(); return end
  G.box(0, 0, 320, 240, 0x15102e)
  G.box(0, 0, 320, 3, 0xffd23f)
  if self.page == "levels" then return self:drawLevels() end
  local title = self.page == "main" and "PROCEDU BALL" or "OPCIONES"
  G.text(title, 160, 10, { size = 16, align = "center", color = 0xffd23f })
  local on = math.floor(self.time / 0.26) % 2 == 0
  for i, label in ipairs(self:items()) do
    local by = BTN_Y0 + (i - 1) * (BTN_H + BTN_GAP)
    local sel = i == self.sel
    G.box(30, by, 260, BTN_H, sel and 0xffd23f or 0x2a2150)
    if sel then G.frame(30, by, 260, BTN_H, 0xffffff, on and 1 or 0.3) end
    G.text(label, 160, by + 9, { size = 15, align = "center", color = sel and 0x15102e or 0xffffff, stroke = sel and 0 or 1 })
  end
  G.text("Cruceta: elegir · A: aceptar · B: volver\nTambién puedes tocar las opciones", 160, 196, { size = 10, align = "center", color = 0xc4ccd8 })
end

-- Selector (pantalla tactil): una columna de fases por acto
function M:drawLevels()
  G.text("ELIGE FASE", 160, 6, { size = 14, align = "center", color = 0xffd23f })
  for act = 1, CFG.DEMO_LAST_ACT do
    local x = LV_X0 + (act - 1) * LV_DX
    local cur = CFG.actOf(self.pick) == act
    G.text("ACTO " .. act, x + LV_W / 2, 28, { size = 12, align = "center", color = cur and 0xffd23f or 0x9a94c0 })
    for st = 1, 3 do
      local i = (act - 1) * 3 + st
      local y = LV_Y1 + (st - 1) * LV_DY
      local sel = i == self.pick
      G.box(x, y, LV_W, LV_DY - 8, sel and 0xffd23f or (cur and 0x3a2f70 or 0x2a2150))
      G.text(st == 3 and "JEFE" or (act .. "-" .. st), x + LV_W / 2, y + 12, { size = 16, align = "center", color = sel and 0x15102e or 0xffffff, stroke = sel and 0 or 1 })
    end
  end
  G.box(100, 208, 120, 26, 0x2a2150)
  G.text("VOLVER", 160, 214, { size = 12, align = "center" })
end

return M
