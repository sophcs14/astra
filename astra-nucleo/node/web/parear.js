(() => {
  const $ = i => document.getElementById(i); $('nome').value = /iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Aparelho';
  if (!isSecureContext) $('msg').textContent = 'Esta conexão não é segura (HTTPS). Abra o endereço https:// mostrado no computador.';
  $('ok').onclick = async () => {
    $('msg').textContent = ''; try {
      const r = await fetch('/rede/parear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('pin').value, nome: $('nome').value }) }), j = await r.json(); if (!r.ok) throw Error(j.erro);
      $('p1').hidden = true; $('p2').hidden = false; $('cod').textContent = j.codigo;
      const t = setInterval(async () => { try { const x = await (await fetch(`/rede/parear/estado?id=${j.id}&poll=${j.poll}`)).json(); if (x.estado === 'aprovado') { clearInterval(t); location.href = '/'; } else if (x.estado === 'recusado') { clearInterval(t); $('st').textContent = 'O computador recusou este aparelho.'; } } catch { $('st').textContent = 'Sem conexão com o computador…'; } }, 2000);
    } catch (e) { $('msg').textContent = e.message; }
  };
})();
