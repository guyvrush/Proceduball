-- Musica (en streaming) y efectos (cargados en memoria)
local CFG = require("cfg")
local A = {}
local srcs = {}
A.current, A.key = nil, nil
-- volumen elegido en SONIDO (0-100 %), sobre el volumen base de cada cosa
A.volMusic, A.volSfx = 100, 100
A.sfxK = 1
A.musicVol = CFG.MUSIC_VOLUME

function A.setVolumes(m, s)
  A.volMusic, A.volSfx = m, s
  A.musicVol = CFG.MUSIC_VOLUME * m / 100
  A.sfxK = s / 100
  if A.current then A.current:setVolume(A.muted and 0 or A.musicVol * (A.duckK or 1)) end
end

function A.loadVolumes()
  local Save = require("save")
  A.setVolumes(Save.get("volMusic", 100), Save.get("volSfx", 100))
end

function A.sfxVol() return CFG.SFX_VOLUME * A.sfxK end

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
  A.muted, A.duckK = false, 1
  s:setVolume(A.musicVol)
  s:play()
  s:setVolume(A.musicVol)
  A.current, A.key = s, key
end

function A.duck(k)
  A.duckK = k or 1
  if A.current and not A.muted then A.current:setVolume(A.musicVol * A.duckK) end
end

function A.stop()
  if A.current then A.current:stop() end
  A.current, A.key = nil, nil
end

-- En pausa se silencia en vez de pausar: Source:pause() de LovePotion cuelga la consola
A.muted = false
function A.pauseMusic(on)
  A.muted = on
  if A.current then A.current:setVolume(on and 0 or A.musicVol * (A.duckK or 1)) end
end

-- efectos: varias copias por efecto para que se puedan solapar. Se crean todas al
-- arrancar (A.preload): Source:clone() cuelga LovePotion en 3DS y crear sonidos en mitad
-- de la partida da tirones.
local COPIES = 3
function A.load(key)
  if srcs[key] ~= nil then return end
  local list = {}
  for _ = 1, COPIES do
    local s = source(key, "static")
    if not s then break end
    list[#list + 1] = s
  end
  srcs[key] = #list > 0 and list or false
end

A.SFX = { "sfx_accept", "sfx_move", "sfx_start", "sfx_shot", "sfx_pop", "sfx_hurt", "sfx_heart", "sfx_fire", "sfx_slash", "sfx_dash", "sfx_saber", "sfx_saber2", "sfx_force", "sfx_force2" }

function A.sfx(key, vol)
  if srcs[key] == nil then A.load(key) end
  local list = srcs[key]
  if not list then return end
  local s
  for _, c in ipairs(list) do if not c:isPlaying() then s = c; break end end
  if not s then s = list[1]; s:stop() end
  -- LovePotion solo aplica el volumen a un sonido que ya suena (antes de play() lo guarda
  -- pero no lo usa y el canal se queda con el volumen anterior): se fija despues de play()
  local v = CFG.SFX_VOLUME * A.sfxK * (vol or 1)
  s:setVolume(v)
  s:play()
  s:setVolume(v)
end

-- un sonido aparte que se puede parar (el radiocasete)
function A.one(key)
  local s = source(key, "stream")
  if s then s:setVolume(A.sfxVol()); s:play(); s:setVolume(A.sfxVol()) end
  return s
end

return A
