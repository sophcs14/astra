local Grade = {}

local function livre(grade, x, y)
    local linha = grade[y]
    if linha == nil or x < 1 or x > #linha then return false end
    return linha:sub(x, x) ~= "#"
end

function Grade.caminho(grade, ax, ay, bx, by)
    if not livre(grade, ax, ay) or not livre(grade, bx, by) then return nil end
    if ax == bx and ay == by then return {} end
    local pai = {}
    local function chave(x, y) return y * 100000 + x end
    pai[chave(ax, ay)] = false
    local fila, ini = { { ax, ay } }, 1
    local dirs = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
    while ini <= #fila do
        local x, y = fila[ini][1], fila[ini][2]
        ini = ini + 1
        for _, d in ipairs(dirs) do
            local nx, ny = x + d[1], y + d[2]
            if livre(grade, nx, ny) and pai[chave(nx, ny)] == nil then
                pai[chave(nx, ny)] = { x, y }
                if nx == bx and ny == by then
                    local rota, cx, cy = {}, nx, ny
                    while not (cx == ax and cy == ay) do
                        table.insert(rota, 1, { x = cx, y = cy })
                        local p = pai[chave(cx, cy)]
                        cx, cy = p[1], p[2]
                    end
                    return rota
                end
                fila[#fila + 1] = { nx, ny }
            end
        end
    end
    return nil
end

return Grade
