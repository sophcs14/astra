-- Emula o require relativo do Luau em Lua 5.3+ (lua, lua5.4, texlua) para conferir a LOGICA dos desafios Luau sem o luau.exe.
-- Nao confere tipos nem o luau-analyze: isso so o Luau real faz (no Ally). Uso: lua lua-shim.lua <raiz do projeto com testes/rodar.luau>
local raiz = arg[1]
local pilha, cache = { raiz .. "/testes" }, {}
local function norm(p)
  local partes = {}
  for s in p:gmatch("[^/]+") do
    if s == ".." then table.remove(partes) elseif s ~= "." then partes[#partes + 1] = s end
  end
  return (p:sub(1, 1) == "/" and "/" or "") .. table.concat(partes, "/")
end
function require(rel)
  local cheio = norm(pilha[#pilha] .. "/" .. rel) .. ".luau"
  if cache[cheio] ~= nil then return cache[cheio] end
  local f, e = loadfile(cheio)
  if not f then error("require falhou: " .. cheio .. " " .. tostring(e)) end
  pilha[#pilha + 1] = cheio:match("^(.*)/[^/]*$")
  local r = f()
  pilha[#pilha] = nil
  cache[cheio] = r == nil and true or r
  return cache[cheio]
end
dofile(raiz .. "/testes/rodar.luau")
