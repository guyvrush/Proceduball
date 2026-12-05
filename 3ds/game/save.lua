-- Datos guardados en la SD (record, ultima fase elegida...)
local S = {}
local FILE = "datos.txt"
local data = nil
local function load()
  data = {}
  local ok, txt = pcall(love.filesystem.read, FILE)
  if ok and txt then
    for k, v in string.gmatch(txt, "([%w_%.]+)=([^\n]*)") do data[k] = v end
  end
end
function S.get(k, def)
  if not data then load() end
  local v = data[k]
  if v == nil then return def end
  return tonumber(v) or v
end
function S.set(k, v)
  if not data then load() end
  data[k] = tostring(v)
  local out = {}
  for key, val in pairs(data) do out[#out + 1] = key .. "=" .. val end
  table.sort(out)
  pcall(love.filesystem.write, FILE, table.concat(out, "\n") .. "\n")
end
return S
