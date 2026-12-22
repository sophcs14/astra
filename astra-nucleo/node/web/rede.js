(() => {
  const $ = i => document.getElementById(i), chave = document.querySelector('meta[name=chave]').content;
  const api = async (r, corpo) => { const x = await fetch('/api/' + r, { method: corpo ? 'POST' : 'GET', headers: { 'X-Astra': chave, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }), j = await x.json(); if (!x.ok) { alert(j.erro); throw Error(j.erro); } return j; };
  const el = (t, txt, cls) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  const hora = ms => new Date(ms).toLocaleTimeString().slice(0, 5), dia = ms => new Date(ms).toLocaleDateString();
  function mostrar(e) {
    $('rede').textContent = e.ativa ? `LIGADA até ${hora(e.ate)}` : 'DESLIGADA (nenhum aparelho consegue conectar)'; $('ends').replaceChildren(...[...e.enderecos, ...e.nomes].map(u => el('div', u, 's')));
    $('pin').textContent = e.pareamento ? e.pareamento.pin : ''; $('fp').textContent = e.impressaoCA || '— (aparece depois de ativar a rede)';
    $('ped').replaceChildren(...e.pedidos.map(p => { const l = el('div', null, 'lin'); l.append(el('span', `"${p.nome}" (${p.ip}) pede acesso. Código: ${p.codigo}. Só permita se o aparelho mostrar o mesmo código.`)); const a = el('button', 'Permitir', 'p'), r = el('button', 'Recusar', 'x'); a.onclick = async () => mostrar(await api('rede/aprovar', { id: p.id })); r.onclick = async () => mostrar(await api('rede/recusar', { id: p.id })); l.append(a, r); return l; }));
    $('dis').replaceChildren(...(e.dispositivos.length ? e.dispositivos.map(d => { const l = el('div', null, 'lin'); l.append(el('span', `${d.nome} — pareado em ${dia(d.criado)}, visto ${dia(d.visto)} ${hora(d.visto)}`)); const b = el('button', 'Revogar', 'x'); b.onclick = async () => { if (confirm(`Revogar "${d.nome}"?`)) mostrar(await api('rede/revogar', { id: d.id })); }; l.append(b); return l; }) : [el('span', 'nenhum')]));
  }
  $('ativar').onclick = async () => mostrar(await api('rede/ativar', { minutos: +$('min').value })); $('desativar').onclick = async () => mostrar(await api('rede/desativar', {})); $('abrir').onclick = async () => mostrar(await api('rede/pareamento', {}));
  const t = async () => { try { mostrar(await api('rede/estado')); } catch { } }; t(); setInterval(t, 2500);
})();
