-- Prueba sin consola: simula LovePotion lo justo para ejecutar el juego muchos frames
-- con botones al azar y detectar errores de Lua. Uso: texlua harness.lua <dir_juego> <segundos> [semilla]
local dir, secs, seed = arg[1], tonumber(arg[2] or "120"), tonumber(arg[3] or "1")
package.path = dir .. "/?.lua;" .. package.path
math.randomseed(seed)
unpack = unpack or table.unpack
local savedir = os.tmpname() .. "_save"
os.execute("mkdir -p " .. savedir)

local function obj(w, h)
  return { getWidth = function() return w end, getHeight = function() return h end, getDimensions = function() return w, h end }
end
local draws = 0
local function count() draws = draws + 1 end
local function ulen(s) local _, n = string.gsub(s, "[^\128-\191]", ""); return n end
local function mkfont(size) return { size = size, getWidth = function(_, s) return math.floor(ulen(s) * size * 0.56 + 0.5) end, getHeight = function() return math.floor(size * 1.25) end } end
local font = mkfont(14)
local curFont = font
-- registro de dibujo para las vistas previas (tools/preview.py)
REC = nil
local cur = { 1, 1, 1, 1 }
local blend = "alpha"
local function rec(line) if REC then REC[#REC + 1] = line end end
local function src()
  local s = {}
  s.play = function() s.p = true end; s.stop = function() s.p = false end; s.pause = function() s.p = false end
  s.isPlaying = function() return s.p end; s.setVolume = function() end; s.setLooping = function() end
  s.clone = function() return src() end
  return s
end
local function exists(p) local f = io.open(p, "rb"); if f then f:close(); return true end return false end
local function pngsize(p)
  local f = io.open(p, "rb"); if not f then return nil end
  local d = f:read(24); f:close()
  local function u32(i) local a, b, c, e = d:byte(i, i + 3); return ((a * 256 + b) * 256 + c) * 256 + e end
  return u32(17), u32(21)
end
love = {
  graphics = {
    newImage = function(p) local w, h = pngsize(dir .. "/" .. p); if not w then error("no existe " .. p) end local o = obj(w, h); o.path = p; return o end,
    newQuad = function(x, y, w, h) return { q = { x, y, w, h } } end,
    newFont = function(sz) return mkfont(tonumber(sz) or 14) end, getFont = function() return curFont end, setFont = function(f) curFont = f end,
    draw = function(im, a, ...)
      count()
      local q, x, y, r, sx, sy, ox, oy
      if type(a) == "table" and a.q then q = a.q; x, y, r, sx, sy, ox, oy = ... else x, y, r, sx, sy, ox, oy = a, ... end
      rec(string.format("I|%s|%s|%g|%g|%g|%g|%g|%g|%g|%g,%g,%g,%g|%s", im.path, q and table.concat(q, ",") or "", x or 0, y or 0, r or 0, sx or 1, sy or sx or 1, ox or 0, oy or 0, cur[1], cur[2], cur[3], cur[4] or 1, blend))
    end,
    rectangle = function(mode, x, y, w, h) count(); rec(string.format("R|%s|%g|%g|%g|%g|%g,%g,%g,%g", mode, x, y, w, h, cur[1], cur[2], cur[3], cur[4] or 1)) end,
    line = function(t, ...) count(); if type(t) ~= "table" then t = { t, ... } end rec("L|" .. table.concat(t, ",") .. string.format("|%g,%g,%g,%g", cur[1], cur[2], cur[3], cur[4] or 1)) end,
    polygon = function(mode, ...) count(); rec("P|" .. table.concat({ ... }, ",") .. string.format("|%g,%g,%g,%g", cur[1], cur[2], cur[3], cur[4] or 1)) end,
    print = function(s, x, y) count(); rec(string.format("T|%s|%g|%g|0|left|%d|%g,%g,%g,%g", (tostring(s):gsub("\n", "\\n")), x, y, curFont.size or 14, cur[1], cur[2], cur[3], cur[4] or 1)) end,
    printf = function(s, x, y, w, al, r, sx) sx = sx or 1; count(); rec(string.format("T|%s|%g|%g|%g|%s|%d|%g,%g,%g,%g", (tostring(s):gsub("\n", "\\n")), x, y, (w or 0) * sx, al or "left", math.floor((curFont.size or 14) * sx + 0.5), cur[1], cur[2], cur[3], cur[4] or 1)) end,
    setColor = function(r, g, b, a) assert(type(r) == "number" and type(g) == "number", "setColor"); cur = { r, g, b, a or 1 } end,
    setBlendMode = function(m) blend = m end, setLineWidth = function() end, setScissor = function(x, y, w, h) rec(x and string.format("S|%g|%g|%g|%g", x, y, w, h) or "S|") end,
    setDefaultFilter = function() end, set3D = function() end, getDepth = function() return 1 end,
  },
  audio = { newSource = function(p) if not exists(dir .. "/" .. p) then error("no existe " .. p) end return src() end },
  filesystem = {
    read = function(n) local f = io.open(savedir .. "/" .. n, "r"); if not f then return nil end local d = f:read("*a"); f:close(); return d end,
    write = function(n, d) local f = io.open(savedir .. "/" .. n, "w"); f:write(d); f:close(); return true end,
  },
  timer = { getFPS = function() return 60 end, getTime = function() return os.clock() end },
  event = { quit = function() end },
  joystick = { getJoysticks = function() return {} end },
}
local ok_, err_ = xpcall(function() require("main") end, debug.traceback); if not ok_ then print(err_) os.exit(1) end
local I = require("input")
local cov = {}
local function run()
local Game = require("game")
for _, m in ipairs({ "popBall", "killEnemy", "hitBoss", "startFinale", "endDemo", "levelCleared", "loseLife", "spawnTrap", "explodeBomb", "launchFball", "chainHit", "spawnFball", "spawnMinionFrom", "spawnFire", "dropHeart", "showIntro", "breakTrap", "setPaused", "pausePick" }) do
  local orig = Game[m]
  Game[m] = function(...) cov[m] = (cov[m] or 0) + 1; return orig(...) end
end
love.load(); while not PB_APP.scene.items do love.update(1 / 60) end
while not PB_APP.scene.items do love.update(1 / 60) end
local dt = 1 / 60
local frames = math.floor(secs / dt)
local levelEvery = 20 * 60
local hold = {}
local maxLevel = 9
for f = 1, frames do
  for k in pairs(I.keys) do I.keys[k] = nil end
  for _, b in ipairs({ "left", "right", "r", "b", "l", "zr", "zl", "up", "start", "a" }) do
    hold[b] = (hold[b] or 0) - dt
    if hold[b] <= 0 then
      hold[b] = math.random() * 0.5
      local p = ({ r = 0.5, start = 0.01, a = 0.1 })[b] or 0.25
      hold[b .. "on"] = math.random() < p
    end
    if hold[b .. "on"] then I.keys[b] = true end
  end
  love.update(dt)
  love.draw("left"); love.draw("right"); love.draw("bottom")
  -- cambia de fase y abre menus de vez en cuando
  if f % levelEvery == 0 then
    local lv = math.floor(f / levelEvery) % maxLevel + 1
    -- una de cada dos partidas en coop con la CPU, con personajes al azar
    local c1 = math.random() < 0.5 and "hero" or "jedi"
    local setup = { players = { { char = c1 } } }
    if math.random() < 0.5 then setup.players[2] = { char = c1 == "hero" and "jedi" or "hero", cpu = true } end
    PB_APP:startGame(lv, setup)
  end
  local sc = PB_APP.scene
  if sc.boss and sc.boss.hp > 8 and math.random() < 0.002 then sc.boss.hp = 8 end
  if sc.hearts and sc.hearts < 2 and math.random() < 0.5 then sc.hearts = 3 end
  if f % 600 == 0 then
    love.touchpressed(1, math.random(0, 319), math.random(0, 239))
  end
end
print("OK", frames, "frames", draws, "dibujos")
local ks = {} for k, v in pairs(cov) do ks[#ks + 1] = k .. "=" .. v end table.sort(ks) print(table.concat(ks, " "))
end
local function step(n, keys)
  for _ = 1, n do
    for k in pairs(I.keys) do I.keys[k] = nil end
    for _, k in ipairs(keys or {}) do I.keys[k] = true end
    love.update(1 / 60); love.draw("left"); love.draw("bottom")
  end
end
local function scen()
  love.load(); while not PB_APP.scene.items do love.update(1 / 60) end
  local app = PB_APP
  -- 1) fase 1-1: reventar todo -> nivel superado -> pasa a 1-2
  app:startGame(1); step(40); step(1, { "a" }); step(5)
  local g = app.scene
  assert(g.state == "play", "intro no se cerro: " .. g.state)
  local n = 0
  while #g.balls > 0 and n < 50 do g:popBall(g.balls[1]); n = n + 1 end
  step(2)
  assert(g.state == "clear", "no se supero el nivel: " .. g.state)
  step(200)
  assert(g.level == 2, "no paso al nivel 2: " .. g.level)
  print("nivel superado OK")
  -- 2) game over: quitar corazones
  for _ = 1, 40 do if g.state == "over" then break end g.player.inv = 0; if g.state == "play" then g:hitPlayer() end; step(30) end
  assert(g.state == "over", "no hubo game over: " .. g.state)
  step(5, { "a" }); step(2)
  assert(g.state ~= "over" and g.level == 1, "no continuo tras game over")
  print("game over OK")
  -- 3) boss 3-3 -> trampas -> derrota -> jefe final -> fin de la demo
  app:startGame(9); step(40); step(1, { "a" }); step(120)
  g = app.scene
  for _, k in ipairs({ "bomb", "radio", "beam" }) do g:spawnTrap(k) end
  step(400)
  g.player.inv = 99
  local tries = 0
  while g.boss and g.boss.kind == "mouth" and tries < 100 do g:hitBoss(5); step(3); tries = tries + 1 end
  step(200)
  assert(g.finaleDone, "no salio el jefe final")
  step(250)
  assert(g.boss and g.boss.kind == "demon", "no hay demonio final")
  print("jefe final OK", g.boss.cfg.NAME, g.bgKey)
  while g.boss and g.boss.state ~= "dead" do g:hitBoss(5); step(2) end
  step(200)
  assert(g.state == "end", "no termino la demo: " .. g.state)
  print("fin de la demo OK")
  step(5, { "a" }); step(2)
  assert(app.scene.page == "main", "no volvio al menu")
  -- 4) menu de controles: reasignar disparar a X
  local M = app.scene
  M.sel = 2; step(1); step(1, { "a" }); step(2)   -- opciones
  local idx; for i, v in ipairs(M:items()) do if v == "CONTROLES" then idx = i end end
  M.sel = idx; step(1, { "a" }); step(2)
  assert(M.sub, "no se abrio controles")
  step(1, { "a" }); step(20); step(1, { "x" }); step(2)
  assert(I.map.fire[1] == "x", "reasignacion fallida " .. I.map.fire[1] .. "/" .. I.map.fist[1])
  I.load()
  assert(I.map.fire[1] == "x", "no se guardo")
  print("controles OK (guardados)")
  I.reset()
  for k, v in pairs(cov) do io.write(k, "=", v, " ") end print()
end
local function shots()
  -- arg[5]: guion de vistas previas (archivo lua que devuelve una funcion(app, step, snap))
  love.load(); while not PB_APP.scene.items do love.update(1 / 60) end
  local outdir = arg[6]
  local n = 0
  local function snap(name)
    for _, scr in ipairs({ "left", "bottom" }) do
      REC = {}
      love.draw(scr)
      local f = io.open(outdir .. "/" .. name .. "_" .. (scr == "left" and "top" or "bottom") .. ".txt", "w")
      f:write(table.concat(REC, "\n")); f:close()
      REC = nil
    end
    n = n + 1
  end
  local script = dofile(arg[5])
  script(PB_APP, step, snap, I)
  print("vistas", n)
end
local modes = { scen = scen, shots = shots }
local ok, err = xpcall(modes[arg[4]] or run, debug.traceback)
if not ok then print("ERROR: " .. err) os.exit(1) end
