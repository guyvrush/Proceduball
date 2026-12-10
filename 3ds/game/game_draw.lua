-- Dibujo de la partida: pantalla de arriba (juego, con 3D) y de abajo (marcador y pausa)
local CFG = require("cfg")
local META = require("meta")
local G = require("gfx")
local I = require("input")
local U = require("util")
local SM = META.sprite
local VERT = #META.AIM_ANGLES - 1
local lg = love.graphics

-- profundidad de cada capa en 3D (px por ojo con el deslizador al maximo)
-- (figurantes, sillas, mesas y camarero comparten capa: delante del fondo, detras del juego)
local D_BG, D_WORKERS, D_FRONT, D_GROUND, D_PLAY, D_UI = 6, 2.5, 2.5, 0, 0, -2

return function(Game)

function Game:placeSprite(key, x, y, flip, anchorBase, alpha)
  key = self:ck(key)
  local meta = SM[key] or {}
  local w, h = G.size(key)
  local ox = meta.ox or w / 2
  local oy = (anchorBase and meta.base) or h
  G.spr(key, math.floor(x + 0.5), math.floor(y + (meta.yoff or 0) + 0.5), { px = ox, py = oy, flip = flip, alpha = alpha })
end

function Game:drawPlayer(time)
  local p = self.player
  if p.out and self.state ~= "over" then return end
  if p.downT > 0 then return end
  local key
  local flip = p.face < 0
  local split = false
  if self.state == "over" then key = "dead"
  elseif (self.state == "clear" or self.state == "end") and not self.boss then key = "win"
  elseif p.knock ~= 0 and p.air then key = "burn"; flip = p.knock > 0
  elseif p.hurt > CFG.HURT_TIME - 0.4 then key = "hurt"
  elseif p.fistT > 0 then key = self:fistCfg().frames[self:fistFrame()]; flip = p.fistDir < 0
  elseif p.slashT > 0 then
    local t = (CFG.MELEE.TIME - p.slashT) / CFG.MELEE.TIME
    key = "slash" .. math.min(3, math.floor(t * 4))
    flip = p.slashDir < 0
  elseif self:dashFrame() >= 0 then
    key = self:dashSlashKey() or ("dash" .. self:dashFrame())
    flip = p.dashDir < 0
  elseif p.land > 0 then key = "land"
  elseif p.moving then split = true
  elseif p.poseT > 0 or p.aimIdx ~= nil then
    local idx = p.poseT > 0 and p.shotIdx or p.aimIdx
    key = self:aimKey(idx, p.poseT > CFG.SHOOT_POSE_TIME - 0.09)
    if idx == VERT then flip = false end
  elseif p.air then key = "jump"
  else
    local ph = (1 - math.cos((time / 1700) * math.pi * 2)) / 2
    key = ({ "idle0", "breath1", "breath2" })[math.min(2, math.floor(ph * 3)) + 1]
  end
  local blink = p.inv > 0 and self.state ~= "over" and math.floor(time / 70) % 2 == 0
  local alpha = blink and 0.25 or 1
  local ground = CFG.FLOOR + 1 - p.h
  if split then
    local idx = p.poseT > 0 and p.shotIdx or p.aimIdx
    self:placeSprite(self:legsKey(), p.x, ground, flip, false, alpha)
    self:placeSprite(self:torsoKey(idx), p.x, self:hipY(), flip, true, alpha)
  else
    self:placeSprite(key, p.x, ground, flip, false, alpha)
  end
  if p.flashT > 0 and p.shotIdx ~= VERT then
    G.rect(p.flashX - 2, p.flashY - 2, 4, 4, 0xfff4c8)
    G.rect(p.flashX - 4, p.flashY - 1, 8, 2, 0xffb030)
    G.rect(p.flashX - 1, p.flashY - 4, 2, 8, 0xffb030)
  end
end

-- Arpon: cable recto hecho de secciones (el serpenteo no se entiende a 400x240)
function Game:drawShot()
  local s = self.player.shot
  if not s then return end
  local tx, ty = self:shotTip()
  local px, py = -s.dy, s.dx
  G.line({ s.x0, s.y0, tx, ty }, 0x1c2028, 1, 4)
  G.line({ s.x0, s.y0, tx, ty }, 0xc8d0dc, 1, 2)
  -- juntas cada 22 unidades (avanzan con el cable)
  local SEG = 22
  local d = s.len % SEG
  while d < s.len - 8 do
    local u = s.len - d
    local x, y = s.x0 + s.dx * u, s.y0 + s.dy * u
    G.line({ x - px * 5, y - py * 5, x + px * 5, y + py * 5 }, 0x1c2028, 1, 2)
    d = d + SEG
  end
  G.tri(tx + s.dx * 13, ty + s.dy * 13, tx + px * 8 - s.dx * 3, ty + py * 8 - s.dy * 3, tx - px * 8 - s.dx * 3, ty - py * 8 - s.dy * 3, 0x1c2028)
  G.tri(tx + s.dx * 10, ty + s.dy * 10, tx + px * 6 - s.dx * 1, ty + py * 6 - s.dy * 1, tx - px * 6 - s.dx * 1, ty - py * 6 - s.dy * 1, 0xffffff)
end

function Game:drawBall(b, time)
  local M = CFG.MITOSIS
  local p = (b.age - ((self:coop() and CFG.COOP.MITOSIS_EVERY or M.EVERY) - M.WOBBLE)) / M.WOBBLE
  local key = "ball" .. b.size
  if p <= 0 or not b.turn then
    G.spr(key, math.floor(b.x + 0.5), math.floor(b.y + 0.5), { sx = 2, sy = 2 })
  elseif p < 0.7 then
    local a = (0.05 + 0.13 * (p / 0.7)) * math.sin(time / 1000 * (18 + 20 * p))
    G.spr(key, b.x, b.y, { sx = 2 * (1 + a), sy = 2 * (1 - a) })
  else
    local q = (p - 0.7) / 0.3
    local r = CFG.BALL_RADIUS[b.size]
    for _, d in ipairs({ -1, 1 }) do
      G.spr(key, b.x + d * r * 0.6 * q, b.y, { sx = 2 * (1 - 0.12 * q), sy = 2 * (1 - 0.12 * q) * (1 - 0.1 * q) })
    end
  end
end

function Game:drawBoss()
  local b = self.boss
  if not b then return end
  local S = b.cfg.SCALE
  if b.kind == "demon" then
    G.spr(b.tex, math.floor(b.x + b.sx + 0.5), math.floor(b.y + 0.5), { sx = S, alpha = b.alpha, white = b.white, tint = b.tint })
  elseif b.kind == "head" then
    G.spr(b.tex, math.floor(b.x + b.sx + 0.5), math.floor(b.y + 0.5), { sx = S, oy = 124 / 128, alpha = b.alpha, white = b.white })
  else
    G.spr(b.tex, math.floor(b.x + 0.5), math.floor(b.y + 0.5), { sx = S, oy = 93 / 96, alpha = b.alpha, white = b.white })
  end
end

function Game:drawFlames()
  local b = self.boss
  if not b or b.kind ~= "demon" or b.flameLen <= 0 then return end
  for _, side in ipairs({ -1, 1 }) do
    local ex, ey = self:bossEar(side)
    G.spr(b.flameKey or "flame0", math.floor(ex + 0.5), math.floor(ey + 0.5), { ox = 0, oy = 0.5, flip = side < 0, sx = CFG.BOSS.SCALE * b.flameLen, sy = CFG.BOSS.SCALE })
  end
end

function Game:drawTraps()
  local T = CFG.BOSS3.TRAPS
  for _, o in ipairs(self.traps) do
    if not o.dead then
      if o.type == "bomb" then
        G.spr(o.key, math.floor(o.x + 0.5), math.floor(o.y + 0.5), { oy = 68.5 / 79, sx = o.kx, sy = o.ky })
      elseif o.type == "radio" then
        G.spr(o.key, math.floor(o.x + 0.5), math.floor(o.y + 0.5), { oy = 77 / 83, sx = T.RADIO.SCALE })
        -- ondas: tres arcos azules a ras de suelo
        for _, w in ipairs(o.wl) do
          for k = 0, 2 do
            local r = 10 + k * 9
            local fx = w.x - w.d * k * 7
            local pts = {}
            for n = 0, 6 do
              local a
              if w.d > 0 then a = -1.25 + 1.25 * n / 6 else a = math.pi + 1.25 * n / 6 end
              local cx = w.d > 0 and (fx - r) or (fx + r)
              pts[#pts + 1] = cx + math.cos(a) * r
              pts[#pts + 1] = CFG.FLOOR + math.sin(a) * r
            end
            G.line(pts, k == 0 and 0xbfe8ff or 0x3aa0ff, 1 - k * 0.25, 2)
          end
        end
      elseif o.type == "beam" then
        local flip = o.dir < 0
        G.spr("beam", math.floor(o.x + 0.5), math.floor(o.y + 0.5), { ox = 0, oy = 0.5, sx = T.BEAM.SCALE, r = o.ang * math.pi / 180,
          flip = flip, flipY = flip, crop = math.max(1, o.crop or 1), alpha = o.alpha })
      end
    end
  end
  for _, a in ipairs(self.anims) do
    if a.key then G.spr(a.key, math.floor(a.x + 0.5), math.floor(a.y + 0.5), { oy = a.oy, sx = a.scale, alpha = a.alpha }) end
  end
end

-- Pantalla de arriba
function Game:drawTop()
  if self.sub and self.sub.drawTop then self.sub:drawTop(); return end
  local time = self.time
  if self.shakeT > 0 then
    local k = self.shakeI * math.min(1, self.shakeT / math.max(0.05, self.shakeDur) + 0.3)
    G.shakeX, G.shakeY = U.rnd(-1, 1) * k * CFG.W, U.rnd(-1, 1) * k * CFG.H
  else
    G.shakeX, G.shakeY = 0, 0
  end
  -- fondo (al fondo en 3D)
  G.layer(D_BG)
  if self.facadeKey then
    -- acto 2 por capas: soportales al fondo, ventanas algo mas cerca y la fachada delante
    G.layer(D_BG + 2); G.spr("bg_act2_arc", 0, 0, { ox = 0, oy = 0, sx = 2 })
    G.layer(D_BG - 0.6); G.spr("bg_act2_win", 0, 0, { ox = 0, oy = 0, sx = 2 })
    G.layer(D_BG - 1.5); G.spr(self.facadeKey, 0, 0, { ox = 0, oy = 0, sx = 2 })
  elseif self.bgKey == "bg_act3" and G.has("bg_act3_band") then
    -- acto 3 por capas, de la mas honda a la mas cercana. El techo es una rampa:
    -- abajo a la altura de la franja de pantallas, arriba del todo a la de la banda fina.
    local o = { ox = 0, oy = 0, sx = 2 }
    local NEAR, BIG = D_BG - 3, D_BG - 2
    G.layer(D_BG + 1.5); G.spr("bg_act3_truss", 0, 0, o)
    G.layer(D_BG);       G.spr("bg_act3_upper", 0, 0, o)
    G.layer(D_BG - 1);   G.spr("bg_act3_mid", 0, 0, o)
    G.layer(BIG);        G.spr("bg_act3_big", 0, 0, o)
    G.layer(BIG);        G.spr("bg_act3_screens", 0, 0, o)
    for i = 0, 7 do
      G.layer(BIG + (NEAR - BIG) * (i + 1) / 8); G.spr("bg_act3_ceil" .. i, 0, 0, o)
    end
    G.layer(NEAR);       G.spr("bg_act3_band", 0, 0, o)
  elseif self.bgKey then
    G.spr(self.bgKey, 0, 0, { ox = 0, oy = 0, sx = 2 })
  else
    G.rect(0, -CFG.OY, CFG.W, CFG.FLOOR + CFG.OY, 0x141a26)
  end
  G.layer(D_WORKERS)
  if self.furnKey then G.spr(self.furnKey, 0, 0, { ox = 0, oy = 0, sx = 2 }) end
  for _, w in ipairs(self.workers) do
    if w.type ~= "waiter" and w.tex then
      if w.px then G.spr(w.tex, w.x, w.y, { px = w.px, oy = 1, flip = w.flip, sx = w.scale })
      else G.spr(w.tex, w.x, w.y, { oy = 1, flip = w.flip, sx = w.scale }) end
    end
  end
  G.layer(D_FRONT)
  if self.frontKey then G.spr(self.frontKey, 0, 0, { ox = 0, oy = 0, sx = 2 }) end
  for _, w in ipairs(self.workers) do
    if w.type == "waiter" and w.tex then G.spr(w.tex, w.x, w.y, { oy = 1, sx = w.scale }) end
  end
  G.layer(D_GROUND)
  G.spr(self.groundKey, 0, CFG.FLOOR - 4, { ox = 0, oy = 0, sx = 2 })

  -- juego (en el plano de la pantalla)
  G.layer(D_PLAY)
  local keepP = self.player
  for _, q in ipairs(self.players) do self.player = q; self:drawShot() end
  self.player = keepP
  for _, b in ipairs(self.balls) do self:drawBall(b, time) end
  for _, it in ipairs(self.items) do
    if not it.hidden then G.spr("heart", math.floor(it.x + 0.5), math.floor(it.y + 0.5), { sx = 2 }) end
  end
  for _, f in ipairs(self.fires) do G.spr(f.key or "fireL0", math.floor(f.x + 0.5), math.floor(f.y + 0.5), { sx = 2 }) end
  self:drawBoss()
  for _, e in ipairs(self.enemies) do
    G.spr(e.tex or "minion0", math.floor(e.x + 0.5), math.floor((e.drawY or CFG.FLOOR + 1) + 0.5), { oy = 1, r = (e.ang or 0) * math.pi / 180, alpha = e.alpha or 1 })
  end
  self:drawTraps()
  for _, f in ipairs(self.fballs) do
    local tint = (f.flying or f.hold > 0) and 0xfff2a8 or nil
    G.spr(f.key or "fball0", math.floor(f.x + 0.5), math.floor(f.y + 0.5), { sx = CFG.BOSS3.BALL_SCALE, tint = tint, white = f.flashT > 0 and 1 or 0 })
  end
  -- jugadores: la CPU detras, el J1 delante
  for k = #self.players, 1, -1 do
    self.player = self.players[k]
    self:drawPlayer(time)
  end
  self.player = keepP
  self:drawFlames()
  -- estela del navajazo / sable
  for _, pl in ipairs(self.players) do
  if pl.slashT > 0 and pl.downT <= 0 and not pl.out then
    local M = CFG.MELEE
    local t = (M.TIME - pl.slashT) / M.TIME
    if t < 0.8 then
      local cx, cy = pl.x + pl.slashDir * 8, CFG.FLOOR - pl.h - 32
      local a0, a1 = -1.3 + 2.6 * math.max(0, t - 0.3), -1.3 + 2.6 * math.min(1, t * 1.5)
      if a1 > a0 then
        local pts = {}
        for k = 0, 8 do
          local a = a0 + (a1 - a0) * (k / 8)
          pts[#pts + 1] = cx + pl.slashDir * math.cos(a) * M.REACH * 0.85
          pts[#pts + 1] = cy + math.sin(a) * 34
        end
        G.line(pts, CFG.CHARS[pl.char].trail, 0.85 * (1 - t), 2)
      end
    end
  end
  end
  -- coop: J1 / J2 en el subsuelo, bajo cada jugador
  if #self.players > 1 then
    for _, pl in ipairs(self.players) do
      if not pl.out and pl.downT <= 0 then
        local x = G.sx(pl.x)
        G.text("J" .. pl.idx, x - G.par(), G.sy(CFG.FLOOR + 6), { size = 10, align = "center", color = CFG.PLAYER_COLORS[pl.idx] or 0xffffff })
      end
    end
  end
  for _, q in ipairs(self.particles) do
    G.rect(q.x, q.y, q.size, q.size, q.color, math.min(1, (q.life / q.max) * 1.5))
  end
  G.shakeX, G.shakeY = 0, 0

  -- textos y avisos (un pelin hacia fuera)
  G.layer(D_UI)
  if self.chainShow and self.chainX then
    G.text("×" .. (self.chain.n + 1), G.sx(self.chainX), G.sy(self.chainY) - 20 * self.chainScale, { size = math.floor(16 * self.chainScale), color = 0xffe14d, alpha = self.chainAlpha })
  end
  -- barra fina de vida del boss arriba del todo
  local b = self.boss
  if b then
    local frac = math.max(0, b.hp / b.max)
    G.box(100, 2, 200, 5, 0x000000)
    G.box(101, 3, 198, 3, 0x3a0d12)
    G.box(101, 3, math.floor(198 * frac), 3, (frac <= (b.cfg.RAGE_AT or 0) and math.floor(time / 150) % 2 == 1) and 0xff7a1a or 0xd81e3a)
  end
  if self.state == "end" then G.box(0, 0, 400, 240, 0x000000, 0.6) end
  if (self.banner ~= "" or self.subBanner ~= "") and not self.paused and self.state ~= "intro" then
    local by = self.bannerY == "high" and 40 or 86
    if self.banner ~= "" then G.text(self.banner, 200, by, { size = 26, align = "center", stroke = 2 }) end
    if self.subBanner ~= "" then G.text(self.subBanner, 200, by + 40, { size = 13, align = "center", color = 0xd8dee8 }) end
  end
  if self.paused then
    G.box(0, 0, 400, 240, 0x000000, 0.45)
    G.text("PAUSA", 200, 96, { size = 30, align = "center", stroke = 2 })
    G.text("Opciones en la pantalla táctil", 200, 136, { size = 12, align = "center", color = 0xc4ccd8 })
  end
  if self.state == "intro" and self.intro then self:drawIntro() end
  if self.flashT > 0 then
    local c = self.flashC
    lg.setColor(c[1], c[2], c[3], 0.8 * self.flashT / self.flashDur)
    lg.rectangle("fill", 0, 0, 400, 240)
    lg.setColor(1, 1, 1, 1)
  end
  self:drawBump()
  G.layer(0)
end

function Game:introText(info)
  return (info.text:gsub("%%(%w+)%%", function(a) return I.label(a, true) end))
end

function Game:drawIntro()
  local info = self.intro
  local W, H = 340, (info.balls or info.icons) and 196 or 130
  local x0, y0 = 200 - W / 2, 120 - H / 2
  -- mismo recuadro que los menus (panel semitransparente con borde amarillo), sobre el juego
  G.box(0, 0, 400, 240, 0x000000, 0.35)
  G.rbox(x0, y0, W, H, 10, 0x0a0820, 0.88)
  G.rframe(x0, y0, W, H, 10, 0xffd23f, 0.6, 2)
  G.box(x0 + 24, y0 + 29, W - 48, 1, 0xffd23f, 0.35)
  G.text(info.title, 200, y0 + 7, { size = 16, align = "center", color = 0xffd23f })
  G.text(self:introText(info), 200, y0 + 36, { size = 12, align = "center" })
  if info.balls then
    local sizes = self:mitosisSizes()
    for i, size in ipairs({ 3, 2, 1, 0 }) do
      local x = 200 - 105 + (i - 1) * 70
      local y = y0 + H - 62
      local w, h = G.size("ball" .. size)
      G.spr("ball" .. size, x / G.S, y / G.S - CFG.OY, { sx = 26 / G.S / h })
      local yes = false
      for _, s in ipairs(sizes) do if s == size then yes = true end end
      G.text(yes and "MITOSIS" or "NO", x, y + 16, { size = 10, align = "center", color = yes and 0xff8a8a or 0x9dff9d })
    end
  elseif info.icons then
    local n = #info.icons
    for i, ic in ipairs(info.icons) do
      local x = 200 + ((i - 1) - (n - 1) / 2) * 110
      local y = y0 + H - 34
      local w, h = G.size(ic.key)
      local k = math.min((ic.h or 80) * 0.6 / h, 70 / w) / G.S
      if ic.key:sub(1, 5) == "fball" then k = k / 1 end
      G.spr(ic.key, x / G.S, y / G.S - CFG.OY, { oy = 1, sx = k })
      G.text(ic.label, x, y + 4, { size = 10, align = "center", color = 0xffd23f })
    end
  end
  local on = math.floor(self.time / 450) % 2 == 0
  G.text("Pulsa cualquier botón", 200, y0 + H - 16, { size = 10, align = "center", color = 0x3bceac, alpha = on and 1 or 0.4 })
end

-- Pantalla de abajo (tactil): marcador, vida del boss, pausa
function Game:drawBottom()
  if self.sub then self.sub:drawBottom(); return end
  local time = self.time
  -- fondo del menu algo oscurecido, con los recuadros del mismo estilo encima
  G.box(0, 0, 320, 240, 0x15102e)
  G.pic("menu_touch_bg", 0, 0, 1)
  G.box(0, 0, 320, 240, 0x0a0820, 0.45)
  if #self.players > 1 then
    -- coop: un recuadro compacto por jugador (cara con las vidas a la izquierda, corazones a la derecha)
    for k, q in ipairs(self.players) do
      local x0 = 4 + (k - 1) * 158
      local sad = q.hurt > 0 or q.downT > 0 or q.out or self.state == "over"
      G.rbox(x0, 8, 154, 74, 8, 0x0a0820, q.out and 0.35 or 0.7)
      G.rframe(x0, 8, 154, 74, 8, CFG.PLAYER_COLORS[k] or 0xffd23f, q.out and 0.4 or 0.8, 2)
      local fk = (q.char == "hero" and "hud_s_face" or "hud_s_" .. q.char .. "_face") .. (sad and "_hurt" or "")
      G.pic(fk, x0 + 5, 16, 1, { alpha = q.out and 0.45 or 1 })
      G.text("J" .. k .. (q.cpu and " CPU" or ""), x0 + 48, 14, { size = 11, color = CFG.PLAYER_COLORS[k] or 0xffffff })
      G.text("×" .. math.max(q.continues, 0), x0 + 48, 30, { size = 16, color = 0xffffff })
      G.text(U.pad(q.score, 6), x0 + 150, 30, { size = 14, align = "right" })
      for i = 1, CFG.LIVES do
        G.pic(i <= q.hearts and not q.out and "hud_heart" or "hud_heart_empty", x0 + 150 - (CFG.LIVES - i + 1) * 28, 54, 1)
      end
    end
  else
  local sad = self.player.hurt > 0 or self.state == "down" or self.state == "over"
  G.rbox(4, 6, 312, 72, 10, 0x0a0820, 0.7)
  G.rframe(4, 6, 312, 72, 10, 0xffd23f, 0.6, 2)
  local hf = self.player.char == "hero" and "hud_face" or ("hud_" .. self.player.char .. "_face")
  G.pic(hf .. (sad and "_hurt" or ""), 12, 13, 1)
  G.text("×" .. math.max(self.continues, 0), 74, 46, { size = 20, color = 0xffffff })
  for i = 1, CFG.LIVES do
    G.pic(i <= self.hearts and "hud_heart" or "hud_heart_empty", 320 - 10 - (CFG.LIVES - i + 1) * 30, 14, 1)
  end
  G.text(U.pad(self.score, 6), 214, 44, { size = 22, align = "center" })
  end
  if self.scoreMultT > 0 then
    G.text("×" .. self.scoreMult .. "  " .. math.ceil(self.scoreMultT) .. "s", #self.players > 1 and 160 or 214, #self.players > 1 and 84 or 70, { size = 13, align = "center", color = 0xffd23f })
  end

  local b = self.boss
  if b then
    G.text(b.cfg.NAME, 160, 96, { size = 13, align = "center", color = 0xffffff })
    local w, x, y, hh = 280, 20, 116, 16
    G.box(x - 3, y - 3, w + 6, hh + 6, 0x000000)
    G.box(x, y, w, hh, 0x3a0d12)
    local frac = math.max(0, b.hp / b.max)
    G.box(x, y, math.floor(w * frac), hh, (frac <= (b.cfg.RAGE_AT or 0) and math.floor(time / 150) % 2 == 1) and 0xff7a1a or 0xd81e3a)
    G.box(x, y, math.floor(w * frac), 4, 0xffffff, 0.25)
  else
    G.text(CFG.actName(self.level), 160, 100, { size = 16, align = "center", color = 0xc4ccd8 })
  end

  if self.paused then
    -- mismo diseno que el menu: fondo del menu y panel semitransparente
    G.pic("menu_touch_bg", 0, 0, 1)
    G.rbox(18, 10, 284, 196, 10, 0x0a0820, 0.55)
    G.rframe(18, 10, 284, 196, 10, 0xffd23f, 0.6, 2)
    G.text("PAUSA", 160, 20, { size = 16, align = "center", color = 0xffd23f })
    for i, label in ipairs(Game.PAUSE_ITEMS) do
      local sel = i == self.pauseSel
      local y = Game.PAUSE_Y0 + (i - 1) * Game.PAUSE_DY
      G.text(sel and ("▶ " .. label .. " ◀") or label, 160, y - 10, { size = 16, align = "center", color = sel and 0xffd23f or 0xffffff, stroke = 2 })
    end
    G.text("A: elegir · B: seguir · SELECT: salir", 160, 188, { size = 10, align = "center", color = 0xe0e6f0 })
    return
  end

  -- ayuda de controles y boton de pausa
  local help = "Disparar " .. I.label("fire", true) .. " · Saltar " .. I.label("jump", true) ..
    "\nDash " .. I.label("dash", true) .. " · Navaja " .. I.label("melee", true)
  if self:fistOn() then help = help .. " · Puños " .. I.label("fist", true) end
  help = help .. "\nApuntar: stick C o " .. I.label("stance", true)
  G.text(help, 8, 150, { size = 10, color = 0xc4ccd8 })
  if self.state ~= "over" and self.state ~= "end" then
    G.rbox(222, 200, 90, 32, 8, 0x0a0820, 0.7)
    G.rframe(222, 200, 90, 32, 8, 0xffd23f, 0.6, 2)
    G.text("II PAUSA", 267, 209, { size = 13, align = "center" })
  end
  if self.state == "over" or self.state == "end" then
    G.text("Toca para continuar", 110, 212, { size = 11, align = "center", color = 0x3bceac })
  end
end

end
