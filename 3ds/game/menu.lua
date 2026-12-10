-- Menu principal, opciones y selector de niveles (beta)
local CFG = require("cfg")
local G = require("gfx")
local A = require("snd")
local Save = require("save")

local M = {}
M.__index = M

-- Fondo del menu por capas: cielo al fondo, bolas pequenas, medianas, el prota a media
-- profundidad, las bolas grandes delante y el logo por encima de todo.
-- { imagen, x, y (centro en la pantalla de arriba), profundidad 3D, vaiven }
local MENU_BALLS = {
  { "menu_ball_s1", 130, 20, 5 }, { "menu_ball_s2", 182, 126, 5 }, { "menu_ball_s3", 318, 92, 5 },
  { "menu_ball_s4", 12, 58, 5 }, { "menu_ball_s5", 110, 116, 5 }, { "menu_ball_s6", 352, 190, 5 },
  { "menu_ball_m1", 16, 96, 3.5 }, { "menu_ball_m2", 236, 152, 3.5 }, { "menu_ball_m3", 376, 146, 3.5 },
  { "menu_ball_m4", 262, 216, 3.5 },
  { "menu_ball_l1", 20, 222, -1 }, { "menu_ball_l2", 152, 246, -1 }, { "menu_ball_l3", 390, 226, -1 },
}
M.PRELOAD = { "menu_sky", "menu_hero", "menu_it" }
for _, b in ipairs(MENU_BALLS) do M.PRELOAD[#M.PRELOAD + 1] = b[1] end

local function ease(t) return t < 0.5 and 4 * t * t * t or 1 - (-2 * t + 2) ^ 3 / 2 end

-- itT: 0 = prota en pantalla, 1 = IT (al elegirlo en el selector de personaje)
function M.drawMenuBg(t, itT)
  local k = ease(itT or 0)
  G.layer(7)
  if G.image("menu_sky") then G.pic("menu_sky", -6, 0, 1) else G.pic("menu_bg", -6, 0, 1) end
  local function balls(minD, maxD)
    for i, b in ipairs(MENU_BALLS) do
      if b[4] >= minD and b[4] <= maxD then
        G.layer(b[4])
        local amp = b[4] < 0 and 4 or (b[4] < 4 and 3 or 2)
        local sp = 0.9 + (i % 4) * 0.17
        local x = b[2] + math.sin(t * sp * 0.7 + i * 1.7) * amp * 0.5
        local y = b[3] + math.sin(t * sp + i * 2.3) * amp
        G.pic(b[1], x, y, 1, { ox = 0.5, oy = 0.5, smooth = true })
      end
    end
  end
  balls(4, 6)          -- pequenas
  balls(3, 3.9)        -- medianas
  G.layer(2)
  -- el prota sale de plano por la izquierda e IT entra por la derecha
  if k < 1 and G.image("menu_hero") then G.pic("menu_hero", -6 - 430 * k, 0, 1) end
  if k > 0 and G.image("menu_it") then
    local im = G.image("menu_it")
    -- dibujo completo: cabe entero, apoyado abajo (si es el antiguo, asoma por arriba)
    local y = im:getHeight() > 240 and -8 or (240 - im:getHeight() - 2)
    G.pic("menu_it", 396 - im:getWidth() + 260 * (1 - k), y, 1)
  end
  balls(-2, 0)         -- grandes, por delante del prota
end

-- pantalla tactil: fondo del menu (sin personajes ni logo) y panel semitransparente encima,
-- con el mismo diseno que el menu del juego en las otras plataformas
local PANEL = { x = 18, y = 10, w = 284, h = 196, r = 10 }
local ITEM_DY = 36
local LV_X0, LV_DX, LV_W, LV_Y1, LV_DY = 24, 92, 88, 52, 48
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
  self.testLevel = nil       -- fase elegida en el selector de niveles (luego se elige modo y personaje)
  self.mode = "single"
  A.music("music_menu")
  return self
end

function M:items()
  if self.page == "main" then return { "EMPEZAR", "OPCIONES", "SALIR" } end
  -- (aqui ira tambien el versus contra la CPU)
  if self.page == "mode" then return { "SINGLE PLAYER", "COOP CON CPU", "VOLVER" } end
  if self.page == "options" then
    if CFG.BETA then return { "SELECTOR DE NIVELES", "CONTROLES", "SONIDO", "VOLVER" } end
    return { "CONTROLES", "SONIDO", "VOLVER" }
  end
  return {}
end

function M:go(page)
  self.page = page; self.sel = 1
  if page == "char" then
    -- el cursor empieza en el personaje que se uso la ultima vez
    local last = Save.get("lastChar", "hero")
    self.charSel = 1
    for i, id in ipairs(CFG.CHAR_IDS) do if id == last then self.charSel = i end end
    self.charT = 0
  end
end

function M:startGame(level, setup)
  self.starting = { t = 0.75, level = level, setup = setup }
  A.stop()
  A.sfx("sfx_start")
end

function M:activate(i)
  local label = self:items()[i]
  if label ~= "EMPEZAR" then A.sfx("sfx_accept") end
  if label == "EMPEZAR" then A.sfx("sfx_accept"); self.testLevel = nil; self:go("mode")
  elseif label == "SINGLE PLAYER" then self.mode = "single"; self:go("char")
  elseif label == "COOP CON CPU" then self.mode = "coop"; self:go("char")
  elseif label == "OPCIONES" then self:go("options")
  elseif label == "SALIR" then love.event.quit()
  elseif label == "SELECTOR DE NIVELES" then self:go("levels")
  elseif label == "CONTROLES" then self.sub = require("controls").new(self.app, false)
  elseif label == "SONIDO" then self.sub = require("sound").new(self.app, false)
  elseif label == "VOLVER" then self:back() end
end

-- un paso atras
function M:back()
  if self.page == "char" then self:go("mode"); self.sel = self.mode == "coop" and 2 or 1
  elseif self.page == "mode" and self.testLevel then self:go("levels")
  elseif self.page == "levels" then self:go("options")
  else self:go("main") end
end

-- personaje elegido: en coop la CPU lleva el que queda libre
function M:charAccept()
  local id = CFG.CHAR_IDS[self.charSel]
  Save.set("lastChar", id)
  local players = { { char = id } }
  if self.mode == "coop" then
    local other = CFG.CHAR_IDS[self.charSel == 1 and 2 or 1]
    players[2] = { char = other, cpu = true }
  end
  self:startGame(self.testLevel or 1, { players = players })
end

function M:updateChar(c, dt)
  self.charT = (self.charT or 0) + dt
  local n = #CFG.CHAR_IDS
  -- tope en los extremos (no da la vuelta)
  if c.navLeft and self.charSel > 1 then self.charSel = self.charSel - 1; A.sfx("sfx_move", 0.7) end
  if c.navRight and self.charSel < n then self.charSel = self.charSel + 1; A.sfx("sfx_move", 0.7) end
  local tap = self.app.tapItem
  self.app.tapItem = nil
  if tap == -1 then self:back(); A.sfx("sfx_move"); return end
  if tap and tap >= 1 and tap <= n then self.charSel = tap; self:charAccept(); return end
  if c.confirm then self:charAccept()
  elseif c.back then self:back(); A.sfx("sfx_move") end
end

-- niveles visibles en el selector: 3 por acto (hasta el ultimo acto de la beta)
function M:levelCount() return CFG.DEMO_LAST_ACT * CFG.BOSS_EVERY end

function M:update(dt, c)
  self.time = self.time + dt
  local wantIT = (self.page == "char" and CFG.CHAR_IDS[self.charSel or 1] == "jedi") and 1 or 0
  self.itT = self.itT or 0
  if self.itT < wantIT then self.itT = math.min(wantIT, self.itT + dt / 0.6)
  elseif self.itT > wantIT then self.itT = math.max(wantIT, self.itT - dt / 0.6) end
  if self.toastT > 0 then self.toastT = self.toastT - dt end
  if self.sub then
    if self.sub:update(dt, c) == "done" then self.sub = nil end
    return
  end
  if self.starting then
    self.starting.t = self.starting.t - dt
    if self.starting.t <= 0 then self.app:startGame(self.starting.level, self.starting.setup) end
    return
  end
  if self.page == "levels" then return self:updateLevels(c, dt) end
  if self.page == "char" then return self:updateChar(c, dt) end
  local n = #self:items()
  if c.navUp then self.sel = (self.sel - 2) % n + 1; A.sfx("sfx_move", 0.7) end
  if c.navDown then self.sel = self.sel % n + 1; A.sfx("sfx_move", 0.7) end
  if c.confirm then self:activate(self.sel) end
  if c.back and self.page ~= "main" then self:back(); A.sfx("sfx_move") end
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
    -- despues de la fase se elige modo y personaje (para probar fases sin jugar todo)
    self.testLevel = self.pick
    A.sfx("sfx_accept")
    self:go("mode")
  elseif c.back then
    self:go("options"); A.sfx("sfx_move")
  end
end

function M:touch(x, y)
  if self.sub then if self.sub.touch then self.sub:touch(x, y) end return end
  if self.page == "levels" then
    local col = math.floor((x - LV_X0) / LV_DX)
    local row = math.floor((y - LV_Y1) / LV_DY)
    if col >= 0 and col < CFG.DEMO_LAST_ACT and row >= 0 and row < 3 then self.app.tapItem = col * 3 + row + 1 end
    return
  end
  if self.page == "char" then
    for i = 1, #CFG.CHAR_IDS do
      local cx = self:charX(i)
      if x >= cx - 52 and x < cx + 52 and y >= 44 and y < 160 then self.app.tapItem = i end
    end
    if y >= 168 and y < 200 and x >= 110 and x < 210 then self.app.tapItem = -1 end
    return
  end
  local y0 = self:itemY0()
  for i = 1, #self:items() do
    local by = y0 + (i - 1) * self:itemDY() - 10 + ((self.page == "mode" and i == 3) and 10 or 0)
    if y >= by and y < by + ITEM_DY and x >= PANEL.x and x < PANEL.x + PANEL.w then self.app.tapItem = i end
  end
end

function M:itemDY() return #self:items() > 3 and 33 or ITEM_DY end
function M:itemY0() return self.page == "main" and 70 or 66 end
function M:charX(i) return 160 + (i - 1.5) * 120 end

function M:badge(x, y)
  local tag = CFG.BETA and "BETA" or "DEMO"
  local w = G.textWidth(tag, 14) + 14
  G.box(x - w, y, w, 20, 0x000000)
  G.box(x - w + 2, y + 2, w - 4, 16, CFG.BETA and 0xff8c1e or 0x3bc8f0)
  G.text(tag, x - w / 2, y + 3, { size = 14, align = "center", color = 0x000000, stroke = 0 })
end

function M:drawTop()
  if self.sub and self.sub.drawTop then self.sub:drawTop(); return end
  if self.page == "levels" then return self:drawLevelsTop() end
  M.drawMenuBg(self.time, self.itT)
  G.layer(-2.5)
  -- el logo se pasa a la izquierda cuando entra IT
  local lx = 185 + (8 - 185) * ease(self.itT or 0)
  local lw, lh = G.pic("logo", lx, 6, 1)
  self:badge(lx + 210 - 4, 6 + lh - 14)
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
          G.pic(BOSS_FACE[act], 200 + dx, 120, 130 / face:getHeight() * pulse, { ox = 0.5, oy = 0.5 })
          G.layer(0)
        end
      end
    end
  end
  -- franja fina arriba con el titulo (no tapa el suelo de las ilustraciones)
  local lv = self.pick
  G.layer(-1)
  G.box(0, 0, 400, 30, 0x0a0820, 0.7)
  local t = CFG.actName(lv)
  if CFG.isBossLevel(lv) then t = t .. "  ·  " .. BOSS_NAME[CFG.actOf(lv)] end
  G.text(t, 200, 5, { size = 16, align = "center", color = CFG.isBossLevel(lv) and 0xff5a5a or 0xffffff })
  G.layer(0)
  if self.starting and math.floor(self.time / 0.08) % 2 == 0 then G.box(0, 0, 400, 240, 0xffe678, 0.25) end
end

function M:panel()
  G.pic("menu_touch_bg", 0, 0, 1)
  G.rbox(PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r, 0x0a0820, 0.55)
  G.rframe(PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r, 0xffd23f, 0.6, 2)
end

function M:drawBottom()
  if self.sub then self.sub:drawBottom(); return end
  if not G.image("menu_touch_bg") then G.box(0, 0, 320, 240, 0x15102e) end
  self:panel()
  if self.page == "levels" then return self:drawLevels() end
  if self.page == "char" then return self:drawChar() end
  local best = Save.get("record", 0)
  if self.page == "main" then
    G.text("RÉCORD  " .. string.format("%06d", math.floor(best)), 160, 22, { size = 13, align = "center", color = 0x3bceac })
  else
    G.text(self.page == "mode" and "¿CÓMO QUIERES JUGAR?" or "OPCIONES", 160, 22, { size = 13, align = "center", color = 0xffd23f })
    if self.page == "mode" and self.testLevel then
      G.text("Fase " .. CFG.key(self.testLevel), 160, 38, { size = 10, align = "center", color = 0xc4ccd8 })
    end
  end
  local size = self.page == "main" and 20 or 16
  local y0 = self:itemY0()
  for i, label in ipairs(self:items()) do
    local sel = i == self.sel
    local y = y0 + (i - 1) * self:itemDY() + ((self.page == "mode" and i == 3) and 10 or 0)
    G.text(sel and ("▶ " .. label .. " ◀") or label, 160, y - size * 0.6, { size = size, align = "center", color = sel and 0xffd23f or 0xffffff, stroke = 2 })
    if self.page == "mode" and label == "COOP CON CPU" then
      G.text("tú + un compañero de la CPU", 160, y + 12, { size = 10, align = "center", color = 0xc4ccd8 })
    end
  end
  G.text("Cruceta: elegir · A: aceptar · B: volver", 160, PANEL.y + PANEL.h - 18, { size = 10, align = "center", color = 0xe0e6f0 })
  G.text((CFG.BETA and "BETA v" or "DEMO v") .. CFG.VERSION .. " · 3DS", 314, 222, { size = 10, align = "right", color = CFG.BETA and 0xffb347 or 0x7fe0ff })
end

-- Selector de personaje: las caras del contador de vidas. J1 en rojo con su flecha; en coop
-- la CPU (turquesa) se queda con el personaje que no elijas.
function M:drawChar()
  G.text("ELIGE PERSONAJE", 160, 18, { size = 14, align = "center", color = 0xffd23f })
  local t = self.charT or 0
  for i, id in ipairs(CFG.CHAR_IDS) do
    local cx = self:charX(i)
    local sel = i == self.charSel
    local fk = id == "hero" and "hud_face" or ("hud_" .. id .. "_face")
    G.rbox(cx - 46, 56, 92, 96, 8, 0x15102e, 0.85)
    local im = G.image(fk)
    if im then
      local k = 72 / im:getHeight()
      G.pic(fk, cx, 64, k, { ox = 0.5 })
    end
    G.text(CFG.CHARS[id].name, cx, 140 - 2, { size = 12, align = "center", color = 0xffffff })
    -- marcos de color siempre visibles: rojo el del J1, turquesa el de la CPU
    if sel then
      G.rframe(cx - 50, 52, 100, 104, 10, CFG.PLAYER_COLORS[1], 1, 3)
      local bob = math.floor(math.sin(t * 6) * 3 + 0.5)
      G.text("J1", cx, 30 + bob, { size = 11, align = "center", color = CFG.PLAYER_COLORS[1] })
      love.graphics.setColor(1, 0.29, 0.29, 1)
      love.graphics.polygon("fill", cx - 6, 44 + bob, cx + 6, 44 + bob, cx, 51 + bob)
      love.graphics.setColor(1, 1, 1, 1)
    elseif self.mode == "coop" then
      G.rframe(cx - 50, 52, 100, 104, 10, CFG.PLAYER_COLORS[2], 1, 2)
      G.text("CPU", cx, 34, { size = 11, align = "center", color = CFG.PLAYER_COLORS[2] })
    end
  end
  local bsel = false
  G.rbox(110, 170, 100, 26, 6, 0x2a2150, 0.9)
  G.rframe(110, 170, 100, 26, 6, 0xffd23f, 0.6, 1)
  G.text("VOLVER", 160, 175, { size = 13, align = "center", color = 0xffffff })
  G.text("◀ ▶ elegir · A: jugar · B: volver", 160, 222, { size = 10, align = "center", color = 0xe0e6f0 })
end

-- Selector (pantalla tactil): una columna de fases por acto
function M:drawLevels()
  G.text("ELIGE FASE", 160, 16, { size = 14, align = "center", color = 0xffd23f })
  for act = 1, CFG.DEMO_LAST_ACT do
    local x = LV_X0 + (act - 1) * LV_DX
    local cur = CFG.actOf(self.pick) == act
    G.text("ACTO " .. act, x + LV_W / 2, 34, { size = 12, align = "center", color = cur and 0xffd23f or 0xc4ccd8 })
    for st = 1, 3 do
      local i = (act - 1) * 3 + st
      local y = LV_Y1 + (st - 1) * LV_DY
      local sel = i == self.pick
      G.rbox(x, y, LV_W, LV_DY - 8, 6, sel and 0xffd23f or (cur and 0x3a2f70 or 0x2a2150), sel and 1 or 0.85)
      G.text(st == 3 and "JEFE" or (act .. "-" .. st), x + LV_W / 2, y + 11, { size = 16, align = "center", color = sel and 0x15102e or 0xffffff, stroke = sel and 0 or 1 })
    end
  end
  G.text("A: elegir · B: volver", 160, 222, { size = 11, align = "center", color = 0xe0e6f0 })
end

return M
