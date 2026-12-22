// Janela propria da Astra com o WebView2 da Microsoft (componente do Windows), sem abrir o Edge.
// Fica numa classe separada: se o WebView2 faltar, o Astra.exe usa a janela do Edge como reserva.
// So mostra a propria Astra (localhost). Links de fora abrem no navegador padrao; camera, microfone e localizacao sao negados.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class JanelaAstra
{
    /// Abre a janela e so volta quando ela fecha. false = WebView2 indisponivel (usar a reserva).
    public static bool Rodar(string url, string dados, Action vigiar, bool maximizada)
    {
        try { CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { return false; }
        Application.EnableVisualStyles();
        var fundo = Color.FromArgb(0x16, 0x10, 0x26);
        var f = new Form { Text = "Astra", BackColor = fundo, Width = 1360, Height = 860, StartPosition = FormStartPosition.CenterScreen, MinimumSize = new Size(900, 600) };
        try { f.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        if (maximizada) f.WindowState = FormWindowState.Maximized;
        var w = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = fundo };
        w.CreationProperties = new CoreWebView2CreationProperties { UserDataFolder = dados };
        f.Controls.Add(w);
        bool falhou = false;
        f.Load += async (s, e) =>
        {
            try
            {
                await w.EnsureCoreWebView2Async(null);
                var c = w.CoreWebView2;
                c.Settings.AreDevToolsEnabled = false; c.Settings.IsStatusBarEnabled = false;
                c.Settings.IsGeneralAutofillEnabled = false; c.Settings.IsPasswordAutosaveEnabled = false;
                c.DocumentTitleChanged += (a, b) => { f.Text = string.IsNullOrEmpty(c.DocumentTitle) ? "Astra" : c.DocumentTitle; };
                c.NewWindowRequested += (a, b) => { b.Handled = true; if (Local(b.Uri)) c.Navigate(b.Uri); else Fora(b.Uri); };
                c.NavigationStarting += (a, b) => { if (!Local(b.Uri) && !b.Uri.StartsWith("about:") && !b.Uri.StartsWith("data:")) { b.Cancel = true; Fora(b.Uri); } };
                c.PermissionRequested += (a, b) =>
                {
                    if (b.PermissionKind == CoreWebView2PermissionKind.Camera || b.PermissionKind == CoreWebView2PermissionKind.Microphone || b.PermissionKind == CoreWebView2PermissionKind.Geolocation)
                        b.State = CoreWebView2PermissionState.Deny;
                };
                c.Navigate(url);
            }
            catch (Exception x) { falhou = true; MessageBox.Show("A janela da Astra não abriu: " + x.Message + "\nVou usar a janela do Edge.", "Astra"); f.Close(); }
        };
        var t = new Timer { Interval = 1500 }; t.Tick += (s, e) => vigiar(); t.Start();
        Application.Run(f);
        t.Stop();
        return !falhou;
    }

    static bool Local(string u)
    {
        Uri x; return Uri.TryCreate(u, UriKind.Absolute, out x) && (x.Scheme == "http" || x.Scheme == "https") && (x.Host == "localhost" || x.Host == "127.0.0.1");
    }

    static void Fora(string u)
    {
        Uri x; if (Uri.TryCreate(u, UriKind.Absolute, out x) && (x.Scheme == "http" || x.Scheme == "https"))
            try { Process.Start(new ProcessStartInfo(x.AbsoluteUri) { UseShellExecute = true }); } catch { }
    }

    /// Leva o salvamento automatico e as configuracoes da janela antiga (Edge, dados\janela) para a nova, uma vez.
    public static void Migrar(string antigo, string novo)
    {
        string de = Path.Combine(antigo, "Default"), para = Path.Combine(novo, "EBWebView", "Default");
        if (!Directory.Exists(de) || Directory.Exists(para)) return;
        foreach (var d in new[] { "IndexedDB", "Local Storage" })
            if (Directory.Exists(Path.Combine(de, d))) Copiar(Path.Combine(de, d), Path.Combine(para, d));
    }

    static void Copiar(string de, string para)
    {
        Directory.CreateDirectory(para);
        foreach (var a in Directory.GetFiles(de)) { var n = Path.GetFileName(a); if (n != "LOCK") File.Copy(a, Path.Combine(para, n), true); }
        foreach (var d in Directory.GetDirectories(de)) Copiar(d, Path.Combine(para, Path.GetFileName(d)));
    }
}
