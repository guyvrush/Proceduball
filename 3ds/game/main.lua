-- prueba minima: texto, rectangulo que se mueve con la cruceta y log de botones
local x, y, t = 200, 120, 0
local log = {}
function love.load()
  love.graphics.setBackgroundColor(0.1, 0.1, 0.3)
end
function love.gamepadpressed(j, b) table.insert(log, 1, b); if #log > 6 then table.remove(log) end end
function love.update(dt)
  t = t + dt
  local js = love.joystick.getJoysticks()[1]
  if js then
    if js:isGamepadDown("dpleft") then x = x - 120 * dt end
    if js:isGamepadDown("dpright") then x = x + 120 * dt end
  end
end
function love.draw(screen)
  if screen == "bottom" then
    love.graphics.print("ABAJO " .. table.concat(log, " "), 10, 10)
    return
  end
  love.graphics.setColor(1, 0.8, 0.2)
  love.graphics.rectangle("fill", x - 20, y - 20, 40, 40)
  love.graphics.setColor(1, 1, 1)
  love.graphics.print(("PROCEDU BALL 3DS  t=%.1f  fps=%d"):format(t, love.timer.getFPS()), 10, 10)
end
