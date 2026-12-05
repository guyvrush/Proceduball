local t = 0
function love.update(dt) t = t + dt end
function love.draw(screen)
  love.graphics.setColor(1, 0.8, 0.2)
  love.graphics.rectangle("fill", 20 + (t * 60) % 300, 100, 40, 40)
  love.graphics.setColor(1, 1, 1)
  love.graphics.print("HOLA " .. tostring(screen) .. " " .. math.floor(t), 10, 10)
end
