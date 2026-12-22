// Eclipse Link - central de seguranca: o que esta aberto agora, o que merece atencao e os controles de privacidade.
// So le o estado do proprio Astral. Nao consulta nem altera o Defender, o firewall ou outras protecoes do Windows.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;

namespace EclipseLink
{
    public sealed class SecItem
    {
        public int Level; public string Title, Detail; // 0 = certo, 1 = atencao, 2 = agir
        public SecItem(int level, string title, string detail) { Level = level; Title = title; Detail = detail; }
    }

    /// O que sai do Ally sem nova pergunta para um Mac ja pareado. Desligado ate o usuario ligar.
    public static class Privacy
    {
        static string FilePath { get { return Path.Combine(Core.DataDir, "privacidade.json"); } }
        static bool Get(string k) { try { return File.Exists(FilePath) && Core.Str(Core.FromJson(File.ReadAllText(FilePath)), k) == "True"; } catch (Exception) { return false; } }
        static void Set(string k, bool on)
        {
            Dictionary<string, object> d = Core.D("log", ShareLog, "title", ShareTitle); d[k] = on;
            Audit.Add("Ally", "privacidade: " + (k == "log" ? "enviar registro" : "enviar título do jogo"), on ? "ligado" : "desligado", true); // sem registro, nao muda
            Core.WriteAtomic(FilePath, LinkCrypto.Utf8(Core.ToJson(d)));
        }
        public static bool ShareLog { get { return Get("log"); } set { Set("log", value); } }
        public static bool ShareTitle { get { return Get("title"); } set { Set("title", value); } }
    }

    public static class Security
    {
        public static List<SecItem> Check()
        {
            List<SecItem> l = new List<SecItem>(); List<TrustedDevice> dev = Trust.All(); List<Session> on = Link.Sessions();
            l.Add(Link.Paused ? new SecItem(1, "Conexões interrompidas", "Nada entra até você tocar em Retomar conexões, mesmo depois de reiniciar.") :
                new SecItem(0, "Conexões", on.Count == 0 ? "Nenhum aparelho conectado agora." : "Conectado: " + string.Join(", ", on.Select(s => s.Device.Name + " (" + s.From + ")").ToArray()) + "."));
            l.Add(new SecItem(0, "Alcance", Core.TestMode ? "Modo de teste: só este aparelho alcança o Astral." : "Só este aparelho e a rede local. Endereços da internet são recusados pelo Astral."));
            int left = Link.PairingMinutes;
            l.Add(left > 0 ? new SecItem(1, "Novos dispositivos: aceitando", "Fecha sozinho em até " + left + " min. Até lá, o nome deste aparelho aparece na rede.") : new SecItem(0, "Novos dispositivos: bloqueados", "Nome, modelo e versão não aparecem para desconhecidos."));
            l.Add(Trust.Damaged ? new SecItem(2, "Lista de confiáveis danificada", "Nenhum aparelho foi aceito a partir dela. O arquivo foi guardado; pareie de novo.") : new SecItem(0, "Dispositivos confiáveis: " + dev.Count, dev.Count == 0 ? "Nenhum." : string.Join(", ", dev.Select(d => d.Name + (Link.IsHeld(d.Id) ? " (bloqueado aqui)" : "")).ToArray()) + "."));
            if (Identity.Replaced) l.Add(new SecItem(2, "Identidade trocada", "A chave anterior não pôde ser lida. Os aparelhos precisam ser pareados de novo."));
            List<string> open = new List<string>(); if (ScreenModule.Active) open.Add("tela"); if (on.Any(s => s.AiAllowed)) open.Add("análise de imagem"); if (on.Any(s => FilesModule.Receiving(s.Device.Id))) open.Add("arquivos"); if (WorkModule.Running > 0) open.Add("comando em execução");
            l.Add(new SecItem(open.Count > 0 ? 1 : 0, "Em uso agora", open.Count == 0 ? "Nenhuma tela, arquivo ou comando em andamento." : string.Join(", ", open.ToArray()) + "."));
            List<Workspace> ws = WorkStore.All(); string[] free = ws.Where(w => w.Mode == WorkStore.Auto || w.Mode == WorkStore.Lab).Select(w => w.Name).ToArray();
            l.Add(new SecItem(free.Length > 0 ? 1 : 0, "Pastas liberadas: " + ws.Count, ws.Count == 0 ? "Nenhuma. Comandos remotos não têm onde rodar." : free.Length == 0 ? "Todas só leem ou perguntam antes de cada ação." : "Sem perguntar a cada vez: " + string.Join(", ", free) + "."));
            List<string> ext = new List<string>(); foreach (ImageConfig c in new[] { ChatModule.Load(), ImagesModule.Load() }) if (c != null) { Uri u; if (Uri.TryCreate(c.Url, UriKind.Absolute, out u) && !ext.Contains(u.Host)) ext.Add(u.Host); }
            l.Add(new SecItem(ext.Count > 0 ? 1 : 0, "Envio para provedores", ext.Count == 0 ? "Nenhum provedor configurado." : "Pode enviar textos ou imagens pedidos pelo Mac para: " + string.Join(", ", ext.ToArray()) + "."));
            int? bad = Audit.Verify();
            l.Add(bad == null ? new SecItem(0, "Auditoria íntegra", "Nenhuma linha alterada, removida ou cortada.") : new SecItem(2, "Auditoria alterada", "O registro não confere a partir da linha " + bad + "."));
            l.Add(new SecItem(Link.RefusedCount > 0 ? 1 : 0, "Tentativas recusadas: " + Link.RefusedCount, Link.RefusedCount == 0 ? "Nenhuma desde que o Astral abriu." : "Última: " + Link.RefusedLast + "."));
            if (CommandGuard.Elevated) l.Add(new SecItem(2, "Aberto como administrador", "Feche e abra normalmente. Comandos remotos ficam recusados."));
            return l;
        }
    }

    sealed class SecurityForm : Form
    {
        readonly Panel list = new Panel(); readonly Label head = new Label(); readonly Button stop;
        public SecurityForm(Action stopAll)
        {
            Text = "Astral · Central de segurança"; StartPosition = FormStartPosition.CenterParent; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(600, 660);
            head.Font = new Font("Segoe UI Semibold", 14f); head.Bounds = new Rectangle(20, 14, 560, 30);
            list.Bounds = new Rectangle(20, 52, 560, 468); list.AutoScroll = true;
            CheckBox log = new CheckBox { Text = "Enviar o registro do Astral quando o Mac pedir diagnóstico", Checked = Privacy.ShareLog, Bounds = new Rectangle(20, 528, 560, 24) };
            CheckBox title = new CheckBox { Text = "Enviar o título da janela do jogo ao Mac", Checked = Privacy.ShareTitle, Bounds = new Rectangle(20, 554, 560, 24) };
            log.Click += (s, e) => Keep(() => Privacy.ShareLog = log.Checked, () => log.Checked = Privacy.ShareLog);
            title.Click += (s, e) => Keep(() => Privacy.ShareTitle = title.Checked, () => title.Checked = Privacy.ShareTitle);
            stop = Theme.Btn("PARAR TUDO", true); stop.BackColor = Theme.Alert; stop.Location = new Point(20, 602); stop.Click += (s, e) => stopAll();
            Button revoke = Theme.Btn("Revogar permissões", false), audit = Theme.Btn("Auditoria", false), again = Theme.Btn("Atualizar", false);
            revoke.Location = new Point(180, 602); audit.Location = new Point(360, 602); again.Location = new Point(470, 602);
            revoke.Click += (s, e) => { Link.Revoke(null); Fill(); }; audit.Click += (s, e) => { using (AuditForm f = new AuditForm()) f.ShowDialog(this); }; again.Click += (s, e) => Fill();
            Controls.AddRange(new Control[] { head, list, log, title, stop, revoke, audit, again });
            Action changed = () => { if (!IsDisposed && IsHandleCreated) try { BeginInvoke(new Action(Fill)); } catch (InvalidOperationException) { } };
            Link.ControlsChanged += changed; Link.SessionsChanged += changed; FormClosed += (s, e) => { Link.ControlsChanged -= changed; Link.SessionsChanged -= changed; };
            Fill();
        }

        void Keep(Action save, Action back) { try { save(); } catch (Exception e) { back(); MessageBox.Show(this, "Não foi possível salvar: " + e.Message, "Astral"); } }

        void Fill()
        {
            List<SecItem> l = Security.Check(); int worst = l.Max(i => i.Level), y = 0;
            head.Text = worst == 2 ? "Precisa da sua atenção" : worst == 1 ? "Funcionando, com itens para conferir" : "Tudo certo"; head.ForeColor = Tone(worst);
            stop.Text = Link.Paused ? "Parado" : "PARAR TUDO"; stop.Enabled = !Link.Paused;
            list.SuspendLayout(); foreach (Control c in list.Controls.Cast<Control>().ToArray()) c.Dispose(); list.AutoScrollPosition = Point.Empty;
            using (Font bold = new Font("Segoe UI Semibold", 10f))
            foreach (SecItem i in l.OrderByDescending(x => x.Level))
            {
                int h = TextRenderer.MeasureText(i.Detail, Font, new Size(500, 0), TextFormatFlags.WordBreak).Height;
                list.Controls.Add(new Label { Text = "●", ForeColor = Tone(i.Level), Bounds = new Rectangle(0, y, 20, 22) });
                list.Controls.Add(new Label { Text = i.Title, UseMnemonic = false, Font = new Font(bold, FontStyle.Regular), Bounds = new Rectangle(22, y, 510, 22) });
                list.Controls.Add(new Label { Text = i.Detail, UseMnemonic = false, ForeColor = Theme.Muted, Bounds = new Rectangle(22, y + 21, 510, h + 2) });
                y += h + 30;
            }
            list.ResumeLayout();
        }
        static Color Tone(int level) { return level == 2 ? Theme.Alert : level == 1 ? Color.FromArgb(255, 196, 92) : Theme.Ok; }
    }
}
