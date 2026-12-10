-- Procedu Ball para New Nintendo 3DS (LovePotion)
local CFG = require("cfg")
local G = require("gfx")
local I = require("input")

local app = { scene = nil, tapped = false }
PB_APP = app   -- (para las pruebas automaticas)

function app:goMenu(page)
  local Menu = require("menu")
  self.scene = Menu.new(self, page)
end

function app:startGame(level, setup)
  local Game = require("game")
  self.scene = Game.new(self, level, setup)
end

-- modo de prueba automatica (solo en las compilaciones de prueba: existe autotest.lua)
local auto = nil

function love.load()
  math.randomseed(os.time())
  if love.graphics.set3D then pcall(love.graphics.set3D, true) end
  love.graphics.setDefaultFilter("nearest", "nearest")
  I.load()
  require("snd").loadVolumes()
  local ok, a = pcall(require, "autotest")
  if ok and type(a) == "table" then auto = a; auto.init(app) end
  app.scene = require("loader").new(app)
end

function love.update(dt)
  I.update()
  if auto then auto.update(app, dt) end
  local c = I.poll()
  app.scene:update(dt, c)
  app.tapped = false
end

function love.draw(screen)
  if screen == "bottom" then
    G.eye, G.depth3d = 0, 0
    app.scene:drawBottom()
    if auto and auto.drawBottom then auto.drawBottom(app) end
    return
  end
  -- pantalla de arriba: un dibujo por ojo si el 3D esta activo
  G.eye = screen == "left" and -1 or (screen == "right" and 1 or 0)
  local d = 0
  if love.graphics.getDepth then
    local ok, v = pcall(love.graphics.getDepth)
    d = ok and v or 0
  end
  G.depth3d = d
  app.scene:drawTop()
  G.eye = 0
end

function love.touchpressed(id, x, y)
  if app.scene.touch then app.scene:touch(x, y) end
  app.tapped = true
end

function love.gamepadpressed() end
