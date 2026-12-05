-- Escenas para las vistas previas
return function(app, step, snap, I)
  math.randomseed(3)
  step(30); snap("01_menu")
  local M = app.scene
  M:go("options"); step(2); snap("02_opciones")
  M:go("levels"); M.pick = 6; step(2); snap("03_selector")
  M.sub = require("controls").new(app, false); step(2); snap("04_controles")
  M.sub = nil
  app:startGame(1); step(40); snap("05_intro_1-1")
  step(1, { "a" }); step(90); snap("06_juego_1-1")
  local g = app.scene
  g.player.x = 300; step(1, { "zr" }); step(8); snap("07_disparo")
  app:startGame(4); step(40); step(1, { "a" }); step(300, { "right" }); snap("08_acto2_minions")
  app:startGame(6); step(60); step(1, { "a" })
  for _ = 1, 9 do step(30, { "left" }); step(1, { "zr" }) end
  snap("09_cabezon")
  app:startGame(7); step(40); step(1, { "a" }); step(400); snap("10_acto3")
  app:startGame(9); step(40); step(1, { "a" }); step(150)
  g = app.scene
  g:spawnTrap("beam"); g:spawnTrap("bomb"); step(70); snap("11_vomitabalones")
  g.player.inv = 99; step(1, { "start" }); step(2); snap("12_pausa")
  step(1, { "start" }); step(2)
  while g.boss and g.boss.state ~= "dead" do g:hitBoss(5); step(2) end
  step(400); snap("13_infierno")
  while g.boss and g.boss.state ~= "dead" do g:hitBoss(5); step(2) end
  step(200); snap("14_fin_demo")
end
