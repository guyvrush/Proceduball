-- Prueba automatica para el emulador: recorre el menu y varias fases pulsando botones
-- al azar. Solo se mete en el romfs de las compilaciones de prueba.
local I = require("input")
local A = {}
local t, step = 0, 0
local plan = {
  { at = 3, fn = function(app) app:startGame(1) end },
  { at = 14, fn = function(app) app:startGame(4) end },
  { at = 25, fn = function(app) app:startGame(6) end },
  { at = 36, fn = function(app) app:startGame(7) end },
  { at = 47, fn = function(app) app:startGame(9) end },
  { at = 62, fn = function(app) app:goMenu() end },
}
A.log = {}
function A.init(app) end
local hold = {}
function A.update(app, dt)
  t = t + dt
  local nxt = plan[step + 1]
  if nxt and t >= nxt.at then step = step + 1; nxt.fn(app) end
  -- botones al azar (se mantienen un rato)
  for k in pairs(I.keys) do I.keys[k] = nil end
  if step >= 1 and step < #plan then
    for _, b in ipairs({ "left", "right", "r", "b", "l", "zr", "zl", "up" }) do
      hold[b] = (hold[b] or 0) - dt
      if hold[b] <= 0 then hold[b] = math.random() * 0.6; hold[b .. "on"] = math.random() < (b == "r" and 0.5 or 0.25) end
      if hold[b .. "on"] then I.keys[b] = true end
    end
    if app.scene.state == "intro" then I.keys.a = true end
    if app.scene.state == "over" or app.scene.state == "down" then I.keys.a = (math.floor(t * 4) % 2 == 0) end
    if app.scene.hearts and app.scene.hearts < 2 then app.scene.hearts = 3 end   -- que no muera para ver mas
  end
end
function A.drawBottom(app)
  love.graphics.setColor(1, 1, 0, 1)
  love.graphics.print(string.format("AUTOTEST t=%d fps=%d", math.floor(t), love.timer.getFPS()), 4, 226)
  love.graphics.setColor(1, 1, 1, 1)
end
return A
