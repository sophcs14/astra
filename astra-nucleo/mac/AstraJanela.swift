// Janela nativa da Astra para Mac (WebKit do sistema, sem navegador). So abre http://localhost:<porta>/.
// Compilar no Mac: swiftc -O AstraJanela.swift -o AstraJanela -framework Cocoa -framework WebKit  (o montar-mac.sh faz isso)
import Cocoa
import WebKit

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    var janela: NSWindow!
    var web: WKWebView!
    let porta = ProcessInfo.processInfo.environment["ASTRA_PORTA"] ?? "8737"

    func applicationDidFinishLaunching(_ n: Notification) {
        menu()
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .default() // salvamento automatico do Estudio 2D (IndexedDB) fica guardado
        web = WKWebView(frame: .zero, configuration: c)
        web.uiDelegate = self; web.navigationDelegate = self
        janela = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        janela.title = "Astra"; janela.contentView = web; janela.delegate = self; janela.minSize = NSSize(width: 900, height: 600)
        janela.center(); janela.setFrameAutosaveName("AstraJanela"); janela.makeKeyAndOrderFront(nil)
        web.load(URLRequest(url: URL(string: "http://localhost:\(porta)/")!))
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }

    // So a propria Astra navega na janela; qualquer outro endereco abre fora (no navegador padrao), nunca dentro do app.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler h: @escaping (WKNavigationActionPolicy) -> Void) {
        if a.shouldPerformDownload { h(.download); return }
        if let u = a.request.url, let host = u.host, host != "localhost" && host != "127.0.0.1", u.scheme == "http" || u.scheme == "https" {
            NSWorkspace.shared.open(u); h(.cancel); return
        }
        h(.allow)
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse, decisionHandler h: @escaping (WKNavigationResponsePolicy) -> Void) {
        h(r.canShowMIMEType ? .allow : .download)
    }
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
    // Salvar e Exportar video: pergunta onde guardar (comeca em Downloads)
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String, completionHandler c: @escaping (URL?) -> Void) {
        let s = NSSavePanel(); s.nameFieldStringValue = n
        s.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        s.beginSheetModal(for: janela) { x in c(x == .OK ? s.url : nil) }
    }

    // alert, confirm, prompt e escolher arquivo (importar imagem, audio, projeto)
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = m; a.runModal(); c()
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancelar"); c(a.runModal() == .alertFirstButtonReturn)
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt p: String, defaultText d: String?, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping (String?) -> Void) {
        let a = NSAlert(); a.messageText = p; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancelar")
        let t = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24)); t.stringValue = d ?? ""; a.accessoryView = t
        c(a.runModal() == .alertFirstButtonReturn ? t.stringValue : nil)
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel(); o.allowsMultipleSelection = p.allowsMultipleSelection; o.canChooseDirectories = false
        o.beginSheetModal(for: janela) { r in c(r == .OK ? o.urls : nil) }
    }

    // Menus com os atalhos de sempre (Cmd+C, Cmd+V, Cmd+Z, Cmd+Q)
    func menu() {
        let m = NSMenu()
        let a = NSMenuItem(); m.addItem(a); let am = NSMenu(); a.submenu = am
        am.addItem(withTitle: "Sair da Astra", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let e = NSMenuItem(); m.addItem(e); let em = NSMenu(title: "Editar"); e.submenu = em
        em.addItem(withTitle: "Desfazer", action: Selector(("undo:")), keyEquivalent: "z")
        em.addItem(withTitle: "Refazer", action: Selector(("redo:")), keyEquivalent: "Z")
        em.addItem(.separator())
        em.addItem(withTitle: "Recortar", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        em.addItem(withTitle: "Copiar", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        em.addItem(withTitle: "Colar", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        em.addItem(withTitle: "Selecionar tudo", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let j = NSMenuItem(); m.addItem(j); let jm = NSMenu(title: "Janela"); j.submenu = jm
        jm.addItem(withTitle: "Minimizar", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        jm.addItem(withTitle: "Fechar", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        jm.addItem(withTitle: "Recarregar", action: #selector(App.recarregar), keyEquivalent: "r")
        jm.addItem(withTitle: "Rede e aparelhos (iPhone, iPad)…", action: #selector(App.rede), keyEquivalent: "R")
        jm.addItem(withTitle: "Voltar à Astra", action: #selector(App.inicio), keyEquivalent: "H")
        NSApp.mainMenu = m
    }
    @objc func recarregar() { web.reload() }
    @objc func rede() { web.load(URLRequest(url: URL(string: "http://localhost:\(porta)/rede.html")!)) }
    @objc func inicio() { web.load(URLRequest(url: URL(string: "http://localhost:\(porta)/")!)) }
}

let app = NSApplication.shared
let delegado = App()
app.delegate = delegado
app.setActivationPolicy(.regular)
app.run()
