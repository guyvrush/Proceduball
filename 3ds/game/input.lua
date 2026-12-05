-- Controles de la 3DS con asignacion configurable.
-- Cada accion tiene dos huecos con un boton fisico cada uno. La asignacion se guarda en la
-- tarjeta SD (carpeta de guardado del juego), asi que se conserva al actualizar el juego.
-- Si una version futura anade acciones nuevas, se rellenan con su valor por defecto.
local CFG = require("cfg")

local I = {}

-- botones fisicos: nombre interno -> { texto, como leerlo }
I.BUTTONS = {
  { id = "a", label = "A", pad = "a" },
  { id = "b", label = "B", pad = "b" },
  { id = "x", label = "X", pad = "x" },
  { id = "y", label = "Y", pad = "y" },
  { id = "l", label = "L", pad = "leftshoulder" },
  { id = "r", label = "R", pad = "rightshoulder" },
  { id = "zl", label = "ZL", axis = "triggerleft" },
  { id = "zr", label = "ZR", axis = "triggerright" },
  { id = "start", label = "START", pad = "start" },
  { id = "select", label = "SELECT", pad = "back" },
  { id = "up", label = "CRUCETA ARRIBA", pad = "dpup" },
  { id = "down", label = "CRUCETA ABAJO", pad = "dpdown" },
  { id = "left", label = "CRUCETA IZQ.", pad = "dpleft" },
  { id = "right", label = "CRUCETA DCHA.", pad = "dpright" },
}
I.BY_ID = {}
for _, b in ipairs(I.BUTTONS) do I.BY_ID[b.id] = b end

-- acciones configurables (orden del menu de controles)
I.ACTIONS = {
  { id = "fire", label = "DISPARAR" },
  { id = "jump", label = "SALTAR" },
  { id = "dash", label = "DASH / DESLIZARSE" },
  { id = "melee", label = "NAVAJA" },
  { id = "fist", label = "PUÑOS / PATADA" },
  { id = "stance", label = "APUNTAR ARRIBA (MANTENER)" },
  { id = "pause", label = "PAUSA" },
}
I.DEFAULT = {
  fire = { "r", "" },
  jump = { "b", "" },
  dash = { "l", "" },
  melee = { "zr", "" },
  fist = { "zl", "" },
  stance = { "up", "" },
  pause = { "start", "" },
}
I.FILE = "controles.txt"
I.VERSION = 2   -- al cambiar los controles por defecto se sube: las asignaciones antiguas se descartan

I.map = {}
local held, prev = {}, {}
local stickPrev = { up = false, down = false, left = false, right = false }
I.joy = nil
I.keys = {}           -- teclado (pruebas en PC)

local KEYBOARD = {    -- equivalencias de teclado para probar fuera de la consola
  a = "z", b = "x", x = "s", y = "a", l = "q", r = "w", zl = "1", zr = "2",
  start = "return", select = "backspace", up = "up", down = "down", left = "left", right = "right",
}

local function copyDefault()
  local m = {}
  for k, v in pairs(I.DEFAULT) do m[k] = { v[1], v[2] } end
  return m
end

function I.load()
  I.map = copyDefault()
  local ok, data = pcall(love.filesystem.read, I.FILE)
  if not ok or not data then return end
  local v = tonumber(string.match(data, "v=(%d+)") or "0")
  if v < I.VERSION then I.save(); return end
  for line in string.gmatch(data, "[^\n]+") do
    local act, a, b = string.match(line, "^(%w+)=([%w]*),([%w]*)$")
    if act and I.map[act] then
      I.map[act] = { (a ~= "" and I.BY_ID[a]) and a or "", (b ~= "" and I.BY_ID[b]) and b or "" }
    end
  end
end

function I.save()
  local out = { "v=" .. I.VERSION }
  for _, a in ipairs(I.ACTIONS) do
    local m = I.map[a.id]
    out[#out + 1] = a.id .. "=" .. (m[1] or "") .. "," .. (m[2] or "")
  end
  pcall(love.filesystem.write, I.FILE, table.concat(out, "\n") .. "\n")
end

function I.reset()
  I.map = copyDefault()
  I.save()
end

-- nombre del boton (o botones) de una accion, para los textos de ayuda
function I.label(action, short)
  local m = I.map[action] or {}
  local t = {}
  for i = 1, 2 do
    if m[i] and m[i] ~= "" then
      local l = I.BY_ID[m[i]].label
      if short then l = l:gsub("CRUCETA ", "") end
      t[#t + 1] = l
    end
  end
  if #t == 0 then return "(sin asignar)" end
  return table.concat(t, " / ")
end

local function readButton(b)
  local j = I.joy
  local v = false
  if j then
    if b.pad then
      local ok, r = pcall(j.isGamepadDown, j, b.pad)
      v = ok and r or false
    elseif b.axis then
      local ok, r = pcall(j.getGamepadAxis, j, b.axis)
      v = ok and r and r > 0.5 or false
    end
  end
  if not v and love.keyboard and love.keyboard.isDown then
    local k = KEYBOARD[b.id]
    if k then
      local ok, r = pcall(love.keyboard.isDown, k)
      v = ok and r or false
    end
  end
  if I.keys[b.id] then v = true end    -- pulsaciones simuladas (pruebas)
  return v
end

local function axis(name)
  local j = I.joy
  if not j then return 0 end
  local ok, r = pcall(j.getGamepadAxis, j, name)
  return ok and r or 0
end

I.lastPressed = nil   -- ultimo boton fisico pulsado (para reasignar)

-- Lee todo una vez por frame
function I.update()
  if not I.joy and love.joystick then
    local js = love.joystick.getJoysticks()
    I.joy = js and js[1] or nil
  end
  I.lastPressed = nil
  for _, b in ipairs(I.BUTTONS) do
    prev[b.id] = held[b.id]
    held[b.id] = readButton(b)
    if held[b.id] and not prev[b.id] then I.lastPressed = b.id end
  end
end

function I.down(id) return held[id] == true end
function I.hit(id) return held[id] == true and not prev[id] end

local function actDown(a)
  local m = I.map[a]
  return (m[1] ~= "" and I.down(m[1])) or (m[2] ~= "" and I.down(m[2]))
end
local function actHit(a)
  local m = I.map[a]
  return (m[1] ~= "" and I.hit(m[1])) or (m[2] ~= "" and I.hit(m[2]))
end
I.actDown, I.actHit = actDown, actHit

-- Estado de juego (como Controls.poll del juego web)
-- El eje Y de los sticks de la 3DS va hacia arriba en positivo.
I.INVERT_Y = true
function I.poll()
  local lx = axis("leftx")
  local ly = axis("lefty") * (I.INVERT_Y and -1 or 1)   -- abajo positivo, como en el juego web
  local rx = axis("rightx")
  local ry = axis("righty") * (I.INVERT_Y and -1 or 1)
  if math.abs(lx) < CFG.DEADZONE then lx = 0 end
  if math.abs(ly) < CFG.DEADZONE then ly = 0 end
  -- la cruceta mueve salvo los botones que esten asignados a alguna accion
  local function dpadFree(id)
    for _, m in pairs(I.map) do if m[1] == id or m[2] == id then return false end end
    return true
  end
  local move = lx
  if I.down("left") and dpadFree("left") then move = move - 1 end
  if I.down("right") and dpadFree("right") then move = move + 1 end
  -- con la cruceta asignada a apuntar, izquierda / derecha siguen moviendo
  if I.down("left") and not dpadFree("left") and I.map.stance[1] ~= "left" then move = move - 1 end
  if I.down("right") and not dpadFree("right") and I.map.stance[1] ~= "right" then move = move + 1 end
  move = math.max(-1, math.min(1, move))

  local stance = actDown("stance")
  local kAim = 0
  if stance then kAim = move < -0.3 and -1 or move > 0.3 and 1 or 0 end

  local aim = nil
  if math.sqrt(rx * rx + ry * ry) > CFG.AIM_STICK and ry < 0.35 then aim = { x = rx, y = ry } end

  -- navegacion de menus: cruceta y stick (con repeticion al mantener)
  local function stickEdge(name, on)
    local was = stickPrev[name]
    stickPrev[name] = on
    return on and not was
  end
  local nUp = I.hit("up") or stickEdge("up", ly < -0.6)
  local nDown = I.hit("down") or stickEdge("down", ly > 0.6)
  local nLeft = I.hit("left") or stickEdge("left", lx < -0.6)
  local nRight = I.hit("right") or stickEdge("right", lx > 0.6)

  local fire, jump = actHit("fire"), actHit("jump")
  return {
    move = move, aim = aim, stance = stance, kAim = kAim,
    fire = fire, jump = jump, dash = actHit("dash"), melee = actHit("melee"), fist = actHit("fist"),
    pause = actHit("pause") or (I.map.pause[1] == "" and I.map.pause[2] == "" and I.hit("start")),
    confirm = I.hit("a"), back = I.hit("b"),
    quit = I.hit("select"),
    any = I.lastPressed ~= nil,
    navUp = nUp, navDown = nDown, navLeft = nLeft, navRight = nRight,
  }
end

function I.rumble() end   -- la 3DS no vibra

return I
