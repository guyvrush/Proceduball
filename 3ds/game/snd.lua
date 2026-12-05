-- Musica (en streaming) y efectos (cargados en memoria)
local CFG = require("cfg")
local A = {}
local srcs = {}
A.current, A.key = nil, nil
A.musicVol = CFG.MUSIC_VOLUME

local function source(key, kind)
  local ok, s = pcall(love.audio.newSource, "snd/" .. key .. ".ogg", kind)
  if ok then return s end
  print("sin audio " .. key .. ": " .. tostring(s))
  return nil
end

function A.music(key)
  if A.key == key and A.current then return end
  A.stop()
  local s = source(key, "stream")
  if not s then return end
  s:setLooping(true)
  s:setVolume(A.musicVol)
  s:play()
  A.current, A.key = s, key
end

function A.duck(k)
  if A.current then A.current:setVolume(A.musicVol * (k or 1)) end
end

function A.stop()
  if A.current then A.current:stop() end
  A.current, A.key = nil, nil
end

function A.pauseMusic(on)
  if not A.current then return end
  if on then A.current:pause() else A.current:play() end
end

-- efectos: varias copias por efecto para que se puedan solapar
function A.sfx(key, vol)
  local list = srcs[key]
  if list == nil then
    local s = source(key, "static")
    list = s and { s } or false
    srcs[key] = list
  end
  if not list then return end
  local s
  for _, c in ipairs(list) do if not c:isPlaying() then s = c; break end end
  if not s then
    if #list < 4 then s = list[1]:clone(); list[#list + 1] = s else s = list[1]; s:stop() end
  end
  s:setVolume(CFG.SFX_VOLUME * (vol or 1))
  s:play()
end

-- un sonido aparte que se puede parar (el radiocasete)
function A.one(key)
  local s = source(key, "stream")
  if s then s:setVolume(CFG.SFX_VOLUME); s:play() end
  return s
end

return A
