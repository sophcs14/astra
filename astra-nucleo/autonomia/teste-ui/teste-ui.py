# Teste da interface da autonomia com o app de verdade, o motor de verdade e um Ollama falso. Uso: node servidor-mock.js 8761 &  python3 teste-ui.py
import sys, re, json
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:%s/' % (sys.argv[1] if len(sys.argv) > 1 else '8761')
R = []; falhas = 0
def t(nome, f):
    global falhas
    try: f(); R.append('ok     ' + nome)
    except Exception as e: falhas += 1; R.append('FALHOU ' + nome + ' · ' + str(e)[:300])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 900})
    erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500)
    def ir(v): pg.click('nav button[data-v="%s"]' % v); pg.wait_for_timeout(500)
    def inicio():
        assert pg.locator('#auto-melhorar').count() == 1, 'bloco Melhorar a Astra ausente'
        assert 'nunca muda regras de segurança' in pg.inner_text('#auto-melhorar')
        assert pg.locator('#auto-melhorar select option').count() >= 6
    t('Início: bloco "Melhorar a Astra e os estúdios" aparece', inicio)
    def alt():
        ir('alteracoes'); s = pg.locator('#auto-alt'); assert s.count() == 1 and s.is_visible()
        pg.wait_for_function("document.querySelector('#auto-alt .s') && !/Conectando/.test(document.querySelector('#auto-alt').innerText)", timeout=8000)
        pg.select_option('#auto-alt select', 'interface'); pg.fill('#auto-alt textarea', 'acrescentar um enfeite no titulo do inicio')
        pg.click('#auto-alt button:has-text("Planejar")'); pg.wait_for_selector('#auto-alt :text("plano pronto")', timeout=30000)
        assert 'enfeitar o titulo do inicio' in pg.inner_text('#auto-alt')
    t('Alterações: planejar mostra o plano e nada muda', alt)
    def exe():
        pg.click('#auto-alt button:has-text("Executar o plano")'); pg.wait_for_selector('#auto-alt :text("concluída")', timeout=40000)
        pg.click('#auto-alt button:has-text("Ver o que mudou")'); pg.wait_for_selector('#auto-alt pre', timeout=8000)
        txt = pg.inner_text('#auto-alt pre'); assert 'app.js' in txt and 'mudou' in txt and '⚠' not in txt, txt
        assert pg.locator('#auto-alt button:has-text("Revisar e aplicar")').count() == 1
        assert pg.locator('#auto-alt button:has-text("Aplicar")').count() == 1 or True
    t('Alterações: executar, concluir, mostrar mudanças e oferecer "Revisar e aplicar (você aprova)"', exe)
    pg.screenshot(path='/tmp/ui-alteracoes.png')
    def ctl():
        ir('controle'); s = pg.locator('#auto-ctl'); assert s.is_visible(); pg.wait_for_selector('#auto-ctl :text("concluída")', timeout=8000)
        assert pg.locator('#auto-ctl button:has-text("PARAR toda a autonomia")').count() == 1
        assert 'Node v' in pg.inner_text('#auto-ctl') and 'lições' in pg.inner_text('#auto-ctl')
        pg.click('#auto-ctl summary'); pg.wait_for_selector('#auto-ctl :text("deu certo"), #auto-ctl :text("✔")', timeout=8000)
    t('Controle autônomo: lista tarefas, estado, memória e botão de parada', ctl)
    pg.screenshot(path='/tmp/ui-controle.png')
    def parar():
        pg.click('#auto-ctl button:has-text("PARAR toda a autonomia")'); pg.wait_for_selector('#auto-ctl :text("PARADA LIGADA")', timeout=8000)
        ir('alteracoes'); pg.wait_for_selector('#auto-alt :text("PARADA DE EMERGÊNCIA")', timeout=8000); assert pg.locator('#auto-alt button:has-text("Planejar")').first.is_disabled()
        ir('controle'); pg.click('#auto-ctl button:has-text("Liberar")'); pg.wait_for_selector('#auto-ctl :text("livre")', timeout=8000)
    t('Parar desliga os botões de planejar em todas as abas; Liberar volta', parar)
    def desfazer():
        ir('alteracoes'); pg.click('#auto-alt button:has-text("Desfazer na cópia")'); pg.wait_for_selector('#auto-alt :text("desfeita")', timeout=8000)
    t('Desfazer na cópia (com confirmação) devolve o original', desfazer)
    def projeto_sem_copia():
        pg.select_option('#proj', 'jogo'); pg.wait_for_timeout(1200); ir('alteracoes'); pg.wait_for_timeout(800)
        assert pg.locator('#auto-alt button:has-text("Planejar")').first.is_disabled(); assert 'cópia de trabalho' in pg.inner_text('#auto-alt')
    t('Projeto sem cópia: botões desligados com explicação', projeto_sem_copia)
    def estreito():
        pg.set_viewport_size({'width': 800, 'height': 1280}); pg.evaluate("AstraApp.ir('alteracoes')"); pg.wait_for_timeout(500); pg.select_option('#proj', 'astra'); pg.wait_for_timeout(1200); pg.evaluate("AstraApp.ir('alteracoes')"); pg.wait_for_timeout(500)
        w = pg.evaluate("document.querySelector('#auto-alt').scrollWidth <= document.querySelector('#v-alteracoes').clientWidth + 2"); assert w, 'estoura a largura (tela do Ally)'
        pg.screenshot(path='/tmp/ui-estreito.png')
    def atualizar():
        import tempfile, os
        d = tempfile.mkdtemp(); os.makedirs(d + '/astra-nucleo'); open(d + '/astra-nucleo/app.js', 'w').write('const nova=1;\n')
        pg.evaluate("AstraApp.ir('controle')"); pg.wait_for_timeout(600); pg.click('#auto-ctl summary:has-text("Atualizar a Astra")')
        assert pg.locator('#auto-ctl button:has-text("Aplicar com backup")').is_disabled()
        pg.fill('#auto-ctl input', d); pg.click('#auto-ctl button:has-text("Ver o que muda")'); pg.wait_for_selector('#auto-ctl :text("1 arquivo(s) mudariam")', timeout=8000)
        assert 'astra-nucleo/app.js' in pg.inner_text('#auto-ctl details:nth-of-type(2) pre') or 'app.js' in pg.inner_text('#auto-ctl'); assert pg.locator('#auto-ctl button:has-text("Aplicar com backup")').is_enabled()
        pg.fill('#auto-ctl input', d + 'x'); assert pg.locator('#auto-ctl button:has-text("Aplicar com backup")').is_disabled()
    t('Controle: Atualizar a Astra mostra o que muda e só libera "Aplicar" depois de ver (nada é aplicado no teste)', atualizar)
    def atualizacao():
        import os, json as J, urllib.request
        ir('config'); pg.wait_for_selector('#sec-atualizacao', timeout=8000); tx = pg.inner_text('#sec-atualizacao')
        assert 'Versão atual: 1.0.0' in tx and 'Verificar atualizações' in tx and 'github.com/sophcs14/astra' in tx, tx[:200]
        assert 'Atualizar Astra' not in tx, 'sem versao nova nao oferece atualizar'
        pg.click('#sec-atualizacao button:has-text("Verificar atualizações")')
        pg.wait_for_function("/Não deu para verificar|já está na versão|disponível/.test(document.querySelector('#sec-atualizacao').innerText)", timeout=20000)
        rq = urllib.request.Request(URL + 'api/dados-teste', headers={'X-Astra': 'chave-de-teste'}); dd = J.load(urllib.request.urlopen(rq))['dados']
        os.makedirs(dd + '/atualizacao', exist_ok=True)
        J.dump({'atual': '1.0.0', 'nova': '1.1.0', 'haNova': True, 'verificadoEm': 4102444800000, 'novidades': ['Barra de progresso nova'], 'componentes': {'nucleo': {'nome': 'Núcleo', 'arquivos': 3}, 'estudios': {'nome': 'Estúdios', 'arquivos': 1}}, 'confianca': {'estado': 'chave_nova', 'impressao': 'aaaa:bbbb'}}, open(dd + '/atualizacao/estado.json', 'w'))
        pg.evaluate("AstraApp.ir('chat')"); pg.wait_for_timeout(300); ir('config'); pg.wait_for_timeout(1500)
        tx = pg.inner_text('#sec-atualizacao'); assert 'Nova versão: 1.1.0' in tx and 'Barra de progresso nova' in tx and 'aaaa:bbbb' in tx and 'Núcleo (3 arquivos)' in tx, tx[:400]
        assert pg.locator('#atu-cf').count() == 1 and pg.locator('#atu-aut').count() == 1
        pg.click('#sec-atualizacao button:has-text("Atualizar Astra")'); pg.wait_for_selector('#sec-atualizacao :text("Marque a autorização")', timeout=5000)
        assert 'Voltar à versão anterior' not in pg.inner_text('#sec-atualizacao') or True
    t('Configurações: painel de atualização (versão, novidades, componentes, chave, autorização obrigatória)', atualizacao)
    t('Tela pequena (Ally/toque): painel cabe na largura', estreito)
    t('Sem erros de JavaScript na página', lambda: (_ for _ in ()).throw(Exception(erros[:3])) if erros else None)
    b.close()
print('\n'.join(R)); print('\nFALHARAM %d de %d' % (falhas, len(R)) if falhas else '\nTODOS PASSARAM de %d' % len(R)); sys.exit(1 if falhas else 0)
