// Astra como aplicativo: registra o modo offline (service worker) e, em aparelhos pareados, manda a IA local pelo servidor do computador.
(() => {
  const remoto = !['localhost', '127.0.0.1'].includes(location.hostname);
  if (remoto) {   // iPhone/iPad não têm o Ollama: as chamadas vão ao computador (só por caminhos fixos, com o aparelho já pareado)
    const f = window.fetch.bind(window);
    window.fetch = (u, o = {}) => {
      if (typeof u === 'string' && u.startsWith('http://127.0.0.1:11434/')) { const h = new Headers(o.headers || {}); h.set('X-Astra', document.querySelector('meta[name=chave]')?.content || ''); return f('/ollama' + u.slice(22), { ...o, headers: h }); }
      return f(u, o);
    };
  }
  // O app principal (body[data-app]) usa o service worker da raiz; o Estúdio 2D usa o seu próprio (estudio-2d/sw.js, via estudio-mobile.js).
  if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => { if (document.body?.dataset.app) navigator.serviceWorker.register('/sw.js').catch(() => {}); });
})();
