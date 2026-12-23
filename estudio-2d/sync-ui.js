/* Estúdio 2D: salvar e continuar a edição em outros aparelhos (Mac, iPad, iPhone) pelo servidor da Astra.
   Cada projeto tem uma revisão; se outro aparelho salvou antes, o seu trabalho NÃO é sobrescrito: vira uma cópia. Sem rede, o salvamento espera numa fila neste aparelho. */
(() => {
  'use strict';
  const meta = document.querySelector('meta[name=chave]'), chave = meta?.content || '', ok = chave && chave !== '__CHAVE__'; const hdr = document.querySelector('header'); if (!hdr) return;
  const E = () => window.__estudio, N = window.Estudio2D;
  const el = (t, txt, a = {}) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; Object.assign(e, a); return e; };
  const api = async (r, corpo, q = {}) => { const x = await fetch('/api/' + r + (Object.keys(q).length ? '?' + new URLSearchParams(q) : ''), { method: corpo ? 'POST' : 'GET', headers: { 'X-Astra': chave, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); const j = await x.json().catch(() => ({})); if (!x.ok) throw Object.assign(new Error(j.erro || 'erro ' + x.status), { status: x.status, rev: j.rev }); return j; };
  const vinc = () => { try { return JSON.parse(localStorage.getItem('astra-sync') || 'null'); } catch { return null; } }, gravaVinc = v => v ? localStorage.setItem('astra-sync', JSON.stringify(v)) : localStorage.removeItem('astra-sync');
  const toast = (m, ms = 4500) => { let t = document.getElementById('syncToast'); if (!t) { t = el('div', null, { id: 'syncToast' }); t.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#231e33;color:#eeeaf7;border:1px solid #a77bff;border-radius:10px;padding:8px 14px;z-index:99;max-width:90vw;font:13px system-ui'; document.body.append(t); } t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, ms); };
  // fila offline (IndexedDB): guarda só o último salvamento pendente
  const BD = () => new Promise((o, n) => { const r = indexedDB.open('astra-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => o(r.result); r.onerror = () => n(r.error); });
  const fila = async (op, v) => { const d = await BD(); const r = await new Promise((o, n) => { const t = d.transaction('f', op === 'ler' ? 'readonly' : 'readwrite'), s = t.objectStore('f'), q = op === 'ler' ? s.get('p') : op === 'por' ? s.put(v, 'p') : s.delete('p'); q.onsuccess = () => o(q.result); q.onerror = () => n(q.error); }); d.close(); return r; };
  let ultimo = null, ocupado = false;
  const texto = () => N.salvar(E().P);
  async function enviar(corpo, silencioso) {
    try { const r = await api('sync/salvar', corpo); gravaVinc({ id: r.id, rev: r.rev, nome: corpo.nome }); ultimo = corpo.texto; await fila('apagar'); if (!silencioso) toast('☁ Salvo neste computador'); return r; }
    catch (e) {
      if (e.status === 409) { const c = await api('sync/salvar', { nome: `${corpo.nome} (cópia deste aparelho)`, texto: corpo.texto }); gravaVinc({ id: c.id, rev: c.rev, nome: corpo.nome + ' (cópia)' }); ultimo = corpo.texto; await fila('apagar'); toast('Outro aparelho salvou antes. Seu trabalho foi guardado como cópia; nada se perdeu.', 7000); return c; }
      if (e instanceof TypeError || e.status >= 500) { await fila('por', corpo); toast('Sem conexão: salvo neste aparelho, envio quando voltar.'); return null; } throw e;
    }
  }
  async function salvar(silencioso) {
    if (ocupado || !E()) return; ocupado = true; try { const t = texto(), v = vinc(); await enviar({ id: v?.id, base: v?.rev, nome: E().P.nome || 'Animação', texto: t }, silencioso); } catch (e) { toast('Não salvei: ' + e.message, 6000); } finally { ocupado = false; }
  }
  async function abrir(id) {
    const j = await api('sync/obter', null, { id }), inp = document.getElementById('arqProj'); if (!inp) throw Error('estúdio sem importação de arquivo');
    const dt = new DataTransfer(); dt.items.add(new File([j.texto], 'sync.json', { type: 'application/json' })); inp.files = dt.files; inp.dispatchEvent(new Event('change')); gravaVinc({ id: j.id, rev: j.rev, nome: j.nome }); ultimo = j.texto; toast('Aberto: ' + j.nome);
  }
  const b = el('button', '☁ Aparelhos', { id: 'bNuvem', title: ok ? 'Salvar e continuar em outros aparelhos' : 'Disponível quando o estúdio é aberto pela Astra (servidor Node)' }); if (!ok) b.disabled = true; hdr.append(b);
  b.onclick = async () => {
    const d = el('dialog'); d.style.cssText = 'background:#1c1829;color:#eeeaf7;border:1px solid #332c4a;border-radius:12px;max-width:min(520px,94vw);width:100%;padding:16px'; const v = vinc();
    d.append(el('h3', '☁ Projetos nos seus aparelhos'), el('p', v ? `Este projeto está vinculado: ${v.nome}. Salva sozinho a cada poucos segundos.` : 'Este projeto ainda não está vinculado.', { className: 's' }));
    const s = el('button', v ? 'Salvar agora' : 'Salvar este projeto no computador'); s.onclick = async () => { await salvar(false); d.close(); }; d.append(s);
    if (v) { const u = el('button', 'Desvincular'); u.onclick = () => { gravaVinc(null); d.close(); }; d.append(u); }
    const lst = el('div'); d.append(el('h4', 'Abrir um projeto salvo'), lst);
    try { const r = await api('sync/lista'); if (!r.projetos.length) lst.textContent = 'Nenhum ainda.'; for (const p of r.projetos) { const l = el('div'); l.style.cssText = 'display:flex;gap:8px;align-items:center;border-top:1px solid #332c4a;padding:6px 0'; const t = el('span', `${p.nome} — ${new Date(p.atualizado).toLocaleString()}${p.dispositivo ? ' · ' + p.dispositivo : ''}`); t.style.flex = '1'; const a = el('button', 'Abrir'); a.onclick = async () => { if (confirm('Abrir este projeto? O atual continua no salvamento automático e Ctrl+Z volta.')) { try { await abrir(p.id); d.close(); } catch (e) { toast(e.message); } } }; l.append(t, a); lst.append(l); } } catch (e) { lst.textContent = 'Não consegui listar: ' + e.message; }
    const f = el('button', 'Fechar'); f.onclick = () => d.close(); d.append(f); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  };
  if (!ok) return;
  setInterval(async () => {   // salvamento automático do projeto vinculado + aviso de versão mais nova em outro aparelho
    if (!vinc() || !E() || document.hidden) return; try { const p = await fila('ler'); if (p) { await enviar(p, true); return; } const t = texto(); if (t !== ultimo) await salvar(true); else { const l = await api('sync/lista'), x = l.projetos.find(q => q.id === vinc().id); if (x && x.rev !== vinc().rev) toast(`Há uma versão mais nova de "${x.nome}" em outro aparelho. Abra em ☁ Aparelhos.`, 8000); } } catch { }
  }, 15000);
  addEventListener('online', () => salvar(true)); document.addEventListener('visibilitychange', () => { if (document.hidden && vinc()) salvar(true); });
})();
