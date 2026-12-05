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
local font = { getWidth = function(_, s) return #s * 7 end, getHeight = function() return 14 end }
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
    newImage = function(p) local w, h = pngsize(dir .. "/" .. p); if not w then error("no existe " .. p) end return obj(w, h) end,
    newQuad = function() return {} end,
    newFont = function() return font end, getFont = function() return font end, setFont = function() end,
    draw = count, rectangle = count, line = count, polygon = count, print = count, printf = count,
    setColor = function(r, g, b, a) assert(type(r) == "number" and type(g) == "number", "setColor") end,
    setBlendMode = function() end, setLineWidth = function() end, setScissor = function() end,
    setDefaultFilter = function() end, set3D = function() end, getDepth = function() return 1 end,
  },
  audio = { newSource = function(p) if not exists(dir .. "/" .. p) then error("no existe " .. p) end return src() end },
  filesystem = {
    read = function(n) local f = io.open(savedir .. "/" .. n, "r"); if not f then return nil end local d = f:read("*a"); f:close(); return d end,
    write = function(n, d) local f = io.open(savedir .. "/" .. n, "w"); f:write(d); f:close(); return true end,
  },
  timer = { getFPS = function() return 60 end },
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
love.load()
local dt = 1 / 60
local frames = math.floor(secs / dt)
local levelEvery = 20 * 60
local hold = {}
local maxLevel = 9
for f = 1, frames do
  for k in pairs(I.keys) do I.keys[k] = nil end
  for _, b in ipairs({ "left", "right", "zr", "a", "l", "y", "x", "up", "start", "b" }) do
    hold[b] = (hold[b] or 0) - dt
    if hold[b] <= 0 then
      hold[b] = math.random() * 0.5
      local p = ({ zr = 0.5, start = 0.01, b = 0.15 })[b] or 0.25
      hold[b .. "on"] = math.random() < p
    end
    if hold[b .. "on"] then I.keys[b] = true end
  end
  love.update(dt)
  love.draw("left"); love.draw("right"); love.draw("bottom")
  -- cambia de fase y abre menus de vez en cuando
  if f % levelEvery == 0 then
    local lv = math.floor(f / levelEvery) % maxLevel + 1
    PB_APP:startGame(lv)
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
  love.load()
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
  assert(I.map.fire[1] == "x" and I.map.fist[1] == "", "reasignacion fallida " .. I.map.fire[1] .. "/" .. I.map.fist[1])
  I.load()
  assert(I.map.fire[1] == "x", "no se guardo")
  print("controles OK (guardados)")
  I.reset()
  for k, v in pairs(cov) do io.write(k, "=", v, " ") end print()
end
local ok, err = xpcall(arg[4] == "scen" and scen or run, debug.traceback)
if not ok then print("ERROR: " .. err) os.exit(1) end
