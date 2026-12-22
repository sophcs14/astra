/* Estúdio 2D no toque: pinça com dois dedos (zoom) e arrastar com dois dedos (mover a tela), toque de 2 dedos = desfazer,
   3 dedos = refazer, Apple Pencil (a caneta desenha; com a caneta em uso o dedo só navega) e pressão da caneta no pincel.
   Não muda o formato dos projetos nem o comportamento do mouse. Modo do dedo (botão ☝ ao lado do zoom): auto / editar / navegar. */
(() => {
  'use strict';
  const box = document.getElementById('palcoBox'), palco = document.getElementById('palco'); if (!box || !palco) return;
  const st = document.createElement('style'); st.textContent = '#palcoBox,#palco{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#modoToque{min-height:24px;padding:0 7px}';
  document.head.append(st);
  const MODOS = ['auto', 'editar', 'navegar'], ROT = { auto: '☝ auto', editar: '☝ editar', navegar: '☝ navegar' }, DICA = { auto: 'Dedo: edita; se a Apple Pencil for usada, o dedo só move e dá zoom', editar: 'Dedo sempre edita (dois dedos: zoom e mover)', navegar: 'Dedo só move a tela (um dedo arrasta, dois dedos dão zoom)' };
  let modo = MODOS.includes(localStorage.getItem('astra-toque')) ? localStorage.getItem('astra-toque') : 'auto', viuCaneta = false;
  const dedos = new Map(); let g = null, tap = null, pan1 = null, escala = 1, espOrig = null;
  const navega = () => modo === 'navegar' || (modo === 'auto' && viuCaneta);
  const zoomEm = (ac, cx, cy) => {   // cada passo vira um "Ctrl + roda", que o layout do estúdio já trata (mantém o ponto sob os dedos)
    escala *= ac; while (escala > 1.12) { escala /= 1.12; box.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -1, clientX: cx, clientY: cy, bubbles: true, cancelable: true })); }
    while (escala < 1 / 1.12) { escala *= 1.12; box.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: 1, clientX: cx, clientY: cy, bubbles: true, cancelable: true })); }
  };
  const medir = () => { const p = [...dedos.values()].slice(0, 2); return { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 }; };
  const tecla = (shift) => document.dispatchEvent(new KeyboardEvent('keydown', { key: shift ? 'Z' : 'z', code: 'KeyZ', ctrlKey: true, shiftKey: !!shift, bubbles: true, cancelable: true }));
  const esp = () => document.getElementById('pincelEsp');
  const restaurarEsp = () => { const e = esp(); if (e && espOrig != null) { e.value = espOrig; espOrig = null; } };

  box.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') { viuCaneta = true; const x = esp(); if (x && x.type !== 'hidden' && e.pressure > 0 && espOrig == null) { espOrig = x.value; const mx = +x.max || 60; x.value = String(Math.max(+x.min || 1, Math.min(mx, +espOrig * (0.35 + 1.3 * e.pressure)))); } return; }
    if (e.pointerType !== 'touch') return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!tap) tap = { n: 0, t: performance.now(), mov: false }; tap.n = Math.max(tap.n, dedos.size);
    if (dedos.size >= 2) {
      if (!g) { for (const id of dedos.keys()) if (id !== e.pointerId) palco.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch', bubbles: true })); const m = medir(); g = { d: m.d, cx: m.cx, cy: m.cy }; escala = 1; pan1 = null; }
      e.stopPropagation(); e.preventDefault(); return;
    }
    if (navega()) { e.stopPropagation(); e.preventDefault(); pan1 = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; }
  }, true);
  box.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch' || !dedos.has(e.pointerId)) return;
    const d0 = dedos.get(e.pointerId); if (Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 0 && tap && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 0) { /* movimento medido abaixo */ }
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (tap && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 2) tap.mov = tap.mov || performance.now() - tap.t > 120 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 14;
    if (g && dedos.size >= 2) { const m = medir(); zoomEm(m.d / g.d, m.cx, m.cy); box.scrollLeft -= m.cx - g.cx; box.scrollTop -= m.cy - g.cy; g = { d: m.d, cx: m.cx, cy: m.cy }; e.stopPropagation(); e.preventDefault(); }
    else if (pan1) { box.scrollLeft = pan1.l - (e.clientX - pan1.x); box.scrollTop = pan1.t - (e.clientY - pan1.y); e.stopPropagation(); e.preventDefault(); }
  }, true);
  const fim = e => {
    if (!e.isTrusted) return;   // o cancelamento que nós mesmos enviamos ao palco não conta
    if (e.pointerType === 'pen') { restaurarEsp(); return; } if (e.pointerType !== 'touch') return;
    const tinha = dedos.delete(e.pointerId); if (!tinha) return; if (dedos.size < 2) g = null; if (!dedos.size) { pan1 = null; if (tap && !tap.mov && performance.now() - tap.t < 320 && e.type === 'pointerup') { if (tap.n === 2) tecla(false); else if (tap.n === 3) tecla(true); } tap = null; }
    if (g === null && dedos.size === 1 && tap && tap.n >= 2) { e.stopPropagation(); }
  };
  box.addEventListener('pointerup', fim, true); box.addEventListener('pointercancel', fim, true);
  // pinça do trackpad no Safari/Mac (eventos de gesto próprios)
  let gs = 1; box.addEventListener('gesturestart', e => { e.preventDefault(); gs = e.scale; });
  box.addEventListener('gesturechange', e => { e.preventDefault(); const b = box.getBoundingClientRect(); zoomEm(e.scale / gs, b.left + b.width / 2, b.top + b.height / 2); gs = e.scale; });
  // botão de modo do dedo ao lado do zoom
  const pôr = () => { const z = document.getElementById('zoomPalco'); if (!z || document.getElementById('modoToque')) return !!z; const b = document.createElement('button'); b.id = 'modoToque'; const at = () => { b.textContent = ROT[modo]; b.title = DICA[modo]; }; b.onclick = () => { modo = MODOS[(MODOS.indexOf(modo) + 1) % 3]; localStorage.setItem('astra-toque', modo); if (modo !== 'auto') viuCaneta = false; at(); }; at(); z.append(b); return true; };
  if (!pôr()) { const t = setInterval(() => { if (pôr()) clearInterval(t); }, 300); setTimeout(() => clearInterval(t), 8000); }
})();
