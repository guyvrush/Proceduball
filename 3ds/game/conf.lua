function love.conf(t)
  local ch = require("channel")
  t.identity = ch.channel == "beta" and "proceduball-beta" or "proceduball"
  t.version = "12.0"
end
