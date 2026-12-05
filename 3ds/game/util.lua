local U = {}
function U.clamp(v, a, b) if v < a then return a elseif v > b then return b end return v end
function U.sign(v) if v > 0 then return 1 elseif v < 0 then return -1 end return 0 end
function U.rnd(a, b) return a + math.random() * (b - a) end
function U.irnd(a, b) return math.random(math.floor(a), math.floor(b)) end
function U.pick(t) return t[math.random(1, #t)] end
function U.lerp(a, b, t) return a + (b - a) * t end
function U.cubicOut(t) t = t - 1; return t * t * t + 1 end
function U.quadIn(t) return t * t end
function U.quadOut(t) return t * (2 - t) end
function U.quadInOut(t) if t < 0.5 then return 2 * t * t end return -1 + (4 - 2 * t) * t end
function U.wrap(a)
  while a > math.pi do a = a - 2 * math.pi end
  while a < -math.pi do a = a + 2 * math.pi end
  return a
end
function U.hypot(x, y) return math.sqrt(x * x + y * y) end
function U.atan2(y, x)
  if math.atan2 then return math.atan2(y, x) end
  return math.atan(y, x)
end
function U.indexOf(t, v) for i = 1, #t do if t[i] == v then return i end end return nil end
function U.remove(t, v) local i = U.indexOf(t, v); if i then table.remove(t, i) end return i ~= nil end
function U.copy(t) local r = {} for i = 1, #t do r[i] = t[i] end return r end
function U.sum(t) local s = 0 for i = 1, #t do s = s + t[i] end return s end
function U.shuffle(t)
  for i = #t, 2, -1 do local j = math.random(1, i); t[i], t[j] = t[j], t[i] end
  return t
end
function U.pad(n, w)
  local s = tostring(math.floor(n))
  while #s < w do s = "0" .. s end
  return s
end
return U
