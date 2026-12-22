// Eclipse Link - janela do Astral no Ally e dialogos de autorizacao
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Media;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Timer = System.Windows.Forms.Timer;
using System.Collections.Generic;
using System.Threading;

namespace EclipseLink
{
    static class Theme
    {
        public static readonly Color Bg = Color.FromArgb(14, 16, 28), Card = Color.FromArgb(26, 30, 48), Text = Color.FromArgb(232, 236, 255),
            Muted = Color.FromArgb(150, 158, 190), Accent = Color.FromArgb(124, 156, 255), Ok = Color.FromArgb(80, 220, 160), Alert = Color.FromArgb(255, 92, 110);
        public static Button Btn(string t, bool primary)
        {
            Button b = new Button { Text = t, FlatStyle = FlatStyle.Flat, ForeColor = primary ? Color.White : Text, BackColor = primary ? Accent : Card, AutoSize = true, Padding = new Padding(10, 4, 10, 4), Cursor = Cursors.Hand };
            b.FlatAppearance.BorderSize = 0;
            return b;
        }
    }

    /// Selo sempre visivel sobre o jogo enquanto a tela e transmitida. Nao rouba o foco nem aparece na transmissao.
    sealed class LivePill : Form
    {
        [DllImport("user32.dll")] static extern bool SetWindowDisplayAffinity(IntPtr h, uint a);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
        readonly Timer top = new Timer { Interval = 3000 };
        public LivePill()
        {
            FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; BackColor = Theme.Alert; Size = new Size(236, 34); Opacity = 0.92;
            Label l = new Label { Text = "● Tela ao vivo", ForeColor = Color.White, Font = new Font("Segoe UI Semibold", 10f), Bounds = new Rectangle(12, 0, 120, 34), TextAlign = ContentAlignment.MiddleLeft };
            Button b = new Button { Text = "Parar", FlatStyle = FlatStyle.Flat, ForeColor = Color.White, BackColor = Color.FromArgb(150, 24, 44), Font = new Font("Segoe UI Semibold", 10f), Bounds = new Rectangle(146, 3, 86, 28), TabStop = false };
            b.FlatAppearance.BorderSize = 0; b.Click += (s, e) => ScreenModule.StopFromAlly();
            Controls.Add(l); Controls.Add(b);
            top.Tick += (s, e) => SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x13); // continua acima do jogo, sem ativar
        }
        protected override bool ShowWithoutActivation { get { return true; } }
        protected override CreateParams CreateParams { get { CreateParams c = base.CreateParams; c.ExStyle |= 0x08000000 | 0x80 | 0x8; return c; } } // NOACTIVATE, TOOLWINDOW, TOPMOST
        protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); SetWindowDisplayAffinity(Handle, 0x11); }
        public void ShowLive() { Rectangle r = Screen.PrimaryScreen.WorkingArea; Location = new Point(r.Right - Width - 16, r.Top + 16); Show(); top.Start(); }
        protected override void OnVisibleChanged(EventArgs e) { if (!Visible) top.Stop(); base.OnVisibleChanged(e); }
    }

    sealed class ApprovalForm : Form
    {
        static ApprovalForm current;
        public static void Dismiss() { ApprovalForm f = current; if (f != null) { f.DialogResult = DialogResult.No; } }
        protected override void OnShown(EventArgs e) { current = this; base.OnShown(e); }
        protected override void OnFormClosed(FormClosedEventArgs e) { current = null; base.OnFormClosed(e); }
        [DllImport("user32.dll")] static extern bool FlashWindow(IntPtr h, bool invert);
        int remaining;
        readonly Timer timer = new Timer { Interval = 1000 };

        public ApprovalForm(string title, string message, string words, int seconds, string detail)
        {
            Text = "Astral · " + title; TopMost = true; StartPosition = FormStartPosition.CenterScreen; FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false; MinimizeBox = false; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f);
            ClientSize = new Size(460, words == null ? 250 : 320); remaining = seconds;
            Label h = new Label { Text = title, UseMnemonic = false, Font = new Font("Segoe UI Semibold", 15f), AutoSize = false, Bounds = new Rectangle(24, 18, 412, 34) };
            int mh = Math.Max(120, TextRenderer.MeasureText(message, Font, new Size(400, 0), TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix).Height + 12); // o texto inteiro aparece, sem corte
            Label m = new Label { Text = message, UseMnemonic = false, ForeColor = Theme.Muted, AutoSize = false, Bounds = new Rectangle(24, 56, 412, mh) };
            Controls.Add(h); Controls.Add(m);
            int y = 62 + mh; ClientSize = new Size(460, ClientSize.Height + mh - 120);
            if (!string.IsNullOrEmpty(detail))
            {
                ClientSize = new Size(680, 470); h.Width = m.Width = 632; m.Height = 100; m.AutoEllipsis = true;
                Controls.Add(new TextBox { Multiline = true, ReadOnly = true, WordWrap = false, ScrollBars = ScrollBars.Both, TabStop = false, Text = detail.Length > 200000 ? detail.Substring(0, 200000) + "\r\n[... " + (detail.Length - 200000) + " caracteres não mostrados. Na dúvida, recuse.]" : detail, Bounds = new Rectangle(24, 162, 632, 240), BackColor = Theme.Card, ForeColor = Theme.Text, BorderStyle = BorderStyle.None, Font = new Font("Consolas", 9f) });
                y = 418;
            }
            if (words != null)
            {
                Label w = new Label { Text = words, Font = new Font("Segoe UI Semibold", 17f), ForeColor = Theme.Accent, BackColor = Theme.Card, TextAlign = ContentAlignment.MiddleCenter, Bounds = new Rectangle(24, y, 412, 52) };
                Controls.Add(w); y += 70;
            }
            Button yes = Theme.Btn("Permitir", true), no = Theme.Btn("Recusar (" + remaining + ")", false);
            yes.Location = new Point(24, y); no.Location = new Point(140, y);
            yes.Click += (s, e) => { DialogResult = DialogResult.Yes; Close(); };
            no.Click += (s, e) => { DialogResult = DialogResult.No; Close(); };
            Controls.Add(yes); Controls.Add(no);
            CancelButton = no; // Enter nao aprova por acidente
            yes.Enabled = false; Timer guard = new Timer { Interval = 1200 }; guard.Tick += (s, e) => { guard.Dispose(); yes.Enabled = true; }; Shown += (s, e) => guard.Start(); FormClosed += (s, e) => guard.Dispose(); // um toque dado no jogo quando a janela surge nao aprova nada
            timer.Tick += (s, e) => { remaining--; no.Text = "Recusar (" + remaining + ")"; if (remaining <= 0) { DialogResult = DialogResult.No; Close(); } };
            Shown += (s, e) => { timer.Start(); Activate(); FlashWindow(Handle, true); SystemSounds.Exclamation.Play(); no.Focus(); };
            FormClosed += (s, e) => timer.Dispose();
        }
    }

    /// Instala ou remove o mod medidor, so no perfil escolhido pelo usuario.
    sealed class MeterForm : Form
    {
        public MeterForm()
        {
            Text = "Astral · Medidor do Minecraft"; StartPosition = FormStartPosition.CenterParent; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false;
            BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(500, 330);
            Controls.Add(new Label { Text = "O Eclipse Meter é um mod pequeno que conta FPS e TPS reais e os envia só a este computador. Feche o jogo, escolha o perfil (Forge 1.20.1) e instale. Para desfazer, use Remover.", ForeColor = Theme.Muted, Bounds = new Rectangle(20, 16, 460, 66) });
            ListBox list = new ListBox { Bounds = new Rectangle(20, 88, 460, 150), BackColor = Theme.Card, ForeColor = Theme.Text, BorderStyle = BorderStyle.None };
            var dirs = MeterInstaller.Profiles();
            Action refresh = () => { int i = list.SelectedIndex; list.Items.Clear(); foreach (string d in dirs) list.Items.Add(Path.GetFileName(d) + (MeterInstaller.Installed(d) ? "   ✓ instalado" : "")); if (list.Items.Count > 0) list.SelectedIndex = Math.Max(0, i); };
            refresh();
            Label note = new Label { Text = dirs.Count == 0 ? "Nenhum perfil compatível encontrado. Abra o perfil uma vez ou escolha a pasta." : "", ForeColor = Theme.Muted, Bounds = new Rectangle(20, 244, 460, 24) };
            Action<bool> act = install =>
            {
                if (list.SelectedIndex < 0) return;
                string d = dirs[list.SelectedIndex];
                try { if (install) MeterInstaller.Install(d); else MeterInstaller.Remove(d); note.Text = install ? "Instalado. Abra o jogo por este perfil." : "Removido."; refresh(); }
                catch (Exception e) { note.Text = "Não deu certo (feche o jogo e tente de novo): " + e.Message; }
            };
            Button yes = Theme.Btn("Instalar", true), no = Theme.Btn("Remover", false), other = Theme.Btn("Outra pasta…", false);
            yes.Location = new Point(20, 278); no.Location = new Point(130, 278); other.Location = new Point(240, 278);
            yes.Click += (s, e) => act(true); no.Click += (s, e) => act(false);
            other.Click += (s, e) =>
            {
                using (FolderBrowserDialog f = new FolderBrowserDialog { Description = "Pasta do perfil (a que contém a pasta mods)" })
                    if (f.ShowDialog(this) == DialogResult.OK)
                    {
                        if (!MeterInstaller.Compatible(f.SelectedPath)) { note.Text = "Essa pasta não mostra um perfil Forge 1.20.1 já aberto."; return; }
                        if (!dirs.Contains(f.SelectedPath)) dirs.Add(f.SelectedPath);
                        refresh(); list.SelectedIndex = dirs.IndexOf(f.SelectedPath);
                    }
            };
            Controls.AddRange(new Control[] { list, note, yes, no, other });
        }
    }

    /// Configura o provedor de imagens. A chave e digitada aqui, pelo usuario, e nunca sai do Ally exceto para o provedor.
    sealed class ImagesForm : Form
    {
        public ImagesForm(bool chat = false)
        {
            Text = chat ? "Astral · Provedor de conversa" : "Astral · Provedor de imagens"; StartPosition = FormStartPosition.CenterParent; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false;
            BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(500, 372);
            ImageConfig c = (chat ? ChatModule.Load() : ImagesModule.Load()) ?? new ImageConfig { Kind = "openai", Url = "https://api.openai.com/v1" };
            Controls.Add(new Label { Text = chat ? "Se você escolher este provedor no Eclipse, perguntas, métricas, registros e trechos de código vão para ele, que pode cobrar. Imagens da tela não vão. A chave fica criptografada aqui." : "As descrições feitas em Projetos no Eclipse são enviadas a este provedor, que pode cobrar por imagem. A chave fica criptografada neste Ally.", ForeColor = Theme.Muted, Bounds = new Rectangle(20, 14, 460, 62) });
            ComboBox kind = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Bounds = new Rectangle(20, 100, 460, 28) };
            kind.Items.AddRange(new object[] { "API compatível com OpenAI (nuvem ou local)", "Stable Diffusion WebUI / Draw Things (local)" }); if (chat) kind.Items.RemoveAt(1); kind.SelectedIndex = c.Kind == "a1111" ? 1 : 0;
            TextBox url = new TextBox { Text = c.Url, Bounds = new Rectangle(20, 154, 460, 28) }, model = new TextBox { Text = c.Model, Bounds = new Rectangle(20, 208, 460, 28) }, key = new TextBox { UseSystemPasswordChar = true, Bounds = new Rectangle(20, 262, 460, 28) };
            string[] names = { "Tipo", "Endereço", "Modelo (obrigatório no tipo OpenAI)", "Chave da API" + (string.IsNullOrEmpty(c.Key) ? "" : " (já salva; deixe vazio para manter)") };
            for (int i = 0; i < 4; i++) Controls.Add(new Label { Text = names[i], Bounds = new Rectangle(20, 78 + 54 * i, 460, 22) });
            Label note = new Label { ForeColor = Theme.Alert, Bounds = new Rectangle(220, 318, 270, 44) };
            Button save = Theme.Btn("Salvar", true), del = Theme.Btn("Remover", false); save.Location = new Point(20, 314); del.Location = new Point(115, 314);
            save.Click += (s, e) =>
            {
                ImageConfig n = new ImageConfig { Kind = kind.SelectedIndex == 1 ? "a1111" : "openai", Url = url.Text.Trim(), Model = model.Text.Trim() };
                string err = ImagesModule.Check(n);
                if (err != null) { note.Text = err; return; }
                // a chave guardada so vale para o mesmo servidor: nunca e reaproveitada em outro endereco
                bool sameHost = c.Url != null && new Uri(c.Url).Authority == new Uri(n.Url).Authority && new Uri(c.Url).Scheme == new Uri(n.Url).Scheme;
                n.Key = key.Text.Trim().Length > 0 ? key.Text.Trim() : sameHost ? c.Key : null;
                try { if (chat) ChatModule.Save(n); else ImagesModule.Save(n); Close(); } catch (Exception x) { note.Text = x.Message; }
            };
            del.Click += (s, e) => { try { if (chat) ChatModule.Save(null); else ImagesModule.Save(null); Close(); } catch (Exception x) { note.Text = x.Message; } };
            Controls.AddRange(new Control[] { kind, url, model, key, save, del, note });
        }
    }

    sealed class MainForm : Form
    {
        readonly Label status = new Label(), shareLabel = new Label();
        readonly Panel shareBar = new Panel();
        readonly Button stopAll = new Button();
        readonly Label tasks = new Label();
        Button stopTasks;
        readonly LivePill pill = new LivePill();
        bool hotkey;
        readonly ListView devices = new ListView();
        readonly TextBox log = new TextBox();
        readonly CheckBox allowPairing = new CheckBox();
        readonly NotifyIcon tray = new NotifyIcon();
        readonly object askLock = new object();

        public MainForm()
        {
            Text = "Astral " + Core.Version + " · Eclipse Link"; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f);
            ClientSize = new Size(520, 704); MinimumSize = new Size(536, 660); StartPosition = FormStartPosition.CenterScreen;
            Icon = SystemIcons.Application;
            tray.Icon = SystemIcons.Application; tray.Text = "Astral · Eclipse Link"; tray.Visible = true;
            tray.DoubleClick += (s, e) => { Show(); WindowState = FormWindowState.Normal; Activate(); };

            Label title = new Label { Text = "ASTRAL  ·  ECLIPSE LINK", Font = new Font("Segoe UI Semibold", 14f), ForeColor = Theme.Accent, Bounds = new Rectangle(20, 14, 280, 30) };
            Button center = Theme.Btn("Central de segurança", false); center.Location = new Point(330, 8); center.Click += (s, e) => { using (SecurityForm f = new SecurityForm(StopAllNow)) f.ShowDialog(this); };
            status.Bounds = new Rectangle(20, 46, 480, 44); status.ForeColor = Theme.Muted;

            stopAll.Bounds = new Rectangle(20, 92, 480, 42); stopAll.FlatStyle = FlatStyle.Flat; stopAll.FlatAppearance.BorderSize = 0; stopAll.Font = new Font("Segoe UI Semibold", 11f); stopAll.ForeColor = Color.White;
            stopAll.Click += (s, e) => { if (Link.Paused) Link.Resume(); else StopAllNow(); };

            shareBar.Bounds = new Rectangle(20, 140, 480, 40); shareBar.BackColor = Theme.Card;
            shareLabel.Bounds = new Rectangle(12, 0, 340, 40); shareLabel.TextAlign = ContentAlignment.MiddleLeft; shareLabel.ForeColor = Theme.Muted; shareLabel.Text = "Nenhuma tela compartilhada.";
            Button stop = Theme.Btn("Parar tela", false); stop.Location = new Point(368, 5); stop.Visible = false; stop.Click += (s, e) => ScreenModule.StopFromAlly();
            shareBar.Controls.Add(shareLabel); shareBar.Controls.Add(stop);

            Label devTitle = new Label { Text = "Dispositivos confiáveis", Font = new Font("Segoe UI Semibold", 11f), Bounds = new Rectangle(20, 188, 300, 24) };
            devices.Bounds = new Rectangle(20, 214, 480, 110); devices.View = View.Details; devices.FullRowSelect = true; devices.HideSelection = false; devices.MultiSelect = false; devices.BackColor = Theme.Card; devices.ForeColor = Theme.Text; devices.BorderStyle = BorderStyle.None; devices.HeaderStyle = ColumnHeaderStyle.Nonclickable;
            devices.Columns.Add("Nome", 130); devices.Columns.Add("Estado", 110); devices.Columns.Add("Permissões ativas", 130); devices.Columns.Add("Pareado em", 105);
            Button cut = Theme.Btn("Desconectar", false), revoke = Theme.Btn("Revogar permissões", false), remove = Theme.Btn("Remover", false);
            cut.Location = new Point(20, 332); revoke.Location = new Point(190, 332); remove.Location = new Point(400, 332);
            cut.Click += (s, e) => { string id = Selected(); if (id != null) Link.Hold(id, !Link.IsHeld(id)); };
            revoke.Click += (s, e) => { string id = Selected(); if (id != null) Link.Revoke(id); };
            remove.Click += (s, e) =>
            {
                string id = Selected(); if (id == null) return;
                if (MessageBox.Show(this, "Remover este dispositivo? Ele precisará ser pareado de novo.", "Astral", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes) Link.Forget(id);
            };
            devices.SelectedIndexChanged += (s, e) => { string id = devices.SelectedItems.Count == 0 ? null : (string)devices.SelectedItems[0].Tag; cut.Text = id != null && Link.IsHeld(id) ? "Permitir de novo" : "Desconectar"; };

            Button meter = Theme.Btn("Medidor FPS/TPS do Minecraft", false); meter.Location = new Point(20, 372); meter.Click += (s, e) => { using (MeterForm f = new MeterForm()) f.ShowDialog(this); };
            Button images = Theme.Btn("Provedor de imagens", false); images.Location = new Point(290, 372); images.Click += (s, e) => { using (ImagesForm f = new ImagesForm()) f.ShowDialog(this); };
            Button chat = Theme.Btn("Provedor de conversa", false); chat.Location = new Point(290, 412); chat.Click += (s, e) => { using (ImagesForm f = new ImagesForm(true)) f.ShowDialog(this); };
            Button work = Theme.Btn("Pastas e comandos autorizados", true); work.Location = new Point(20, 412); work.Click += (s, e) => { using (WorkForm f = new WorkForm()) f.ShowDialog(this); };
            tasks.Bounds = new Rectangle(20, 492, 340, 30); tasks.TextAlign = ContentAlignment.MiddleLeft; tasks.ForeColor = Theme.Muted; tasks.AutoEllipsis = true; tasks.Text = "Nenhuma tarefa remota.";
            stopTasks = Theme.Btn("Parar tarefas", false); stopTasks.Location = new Point(380, 490); stopTasks.Visible = false; stopTasks.Click += (s, e) => ThreadPool.QueueUserWorkItem(_ => WorkModule.StopJobs(j => true, "interrompida no Ally"));
            Button audit = Theme.Btn("Auditoria", false); audit.Location = new Point(290, 452); audit.Click += (s, e) => { using (AuditForm f = new AuditForm()) f.ShowDialog(this); };
            WorkModule.JobsChanged += () => UiDo(() => { int n = WorkModule.Running; stopTasks.Visible = n > 0; tasks.ForeColor = n > 0 ? Theme.Accent : Theme.Muted; tasks.Text = n > 0 ? "● Em execução: " + WorkModule.RunningNames : "Nenhuma tarefa remota."; });
            Button inbox = Theme.Btn("Arquivos recebidos", false); inbox.Location = new Point(20, 452); inbox.Click += (s, e) => Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + Core.InboxDir + "\"");
            Button logBtn = Theme.Btn("Registro", false); logBtn.Location = new Point(400, 452); logBtn.Click += (s, e) => Process.Start(Path.Combine(Environment.SystemDirectory, "notepad.exe"), "\"" + Path.Combine(Core.DataDir, "astral.log") + "\"");

            allowPairing.Text = "Aceitar novos dispositivos por 10 min (mostra o nome na rede)"; allowPairing.Checked = Link.PairingEnabled; allowPairing.Bounds = new Rectangle(20, 524, 480, 26);
            CheckBox awake = new CheckBox { Text = "Não suspender durante o monitoramento (na tomada)", Checked = ScreenModule.AwakeOnPower, Bounds = new Rectangle(20, 550, 480, 26) };
            awake.CheckedChanged += (s, e) => ScreenModule.AwakeOnPower = awake.Checked;
            allowPairing.CheckedChanged += (s, e) => { Link.PairingEnabled = allowPairing.Checked; Core.Log(allowPairing.Checked ? "Novos pareamentos permitidos." : "Novos pareamentos bloqueados."); Audit.Note("Ally", "aceitar novos dispositivos", allowPairing.Checked ? "ligado" : "desligado", true); };
            log.Bounds = new Rectangle(20, 582, 480, 106); log.Multiline = true; log.ReadOnly = true; log.ScrollBars = ScrollBars.Vertical; log.BackColor = Theme.Card; log.ForeColor = Theme.Muted; log.BorderStyle = BorderStyle.None; log.Font = new Font("Consolas", 9f);
            log.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;

            Controls.AddRange(new Control[] { title, center, status, stopAll, shareBar, devTitle, devices, cut, revoke, remove, inbox, logBtn, work, chat, audit, tasks, stopTasks, meter, images, allowPairing, awake, log });
            if (Core.TestMode) { Text += " · MODO DE TESTE"; foreach (Control b in new Control[] { meter, images, chat, work, inbox, awake }) b.Enabled = false; }

            Core.Logged += line => UiDo(() => { log.AppendText(line + Environment.NewLine); });
            Trust.Changed += () => UiDo(RefreshDevices);
            Link.SessionsChanged += () => UiDo(RefreshDevices);
            Link.Awake += () => UiDo(() => { ApprovalForm.Dismiss(); RefreshStatus(); }); // pedido feito antes de suspender precisa ser repetido
            Link.ControlsChanged += () => UiDo(() => { if (allowPairing.Checked != Link.PairingEnabled) allowPairing.Checked = Link.PairingEnabled; RefreshStatus(); RefreshDevices(); });
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Abrir o Astral", null, (s, e) => { Show(); WindowState = FormWindowState.Normal; Activate(); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Central de segurança", null, (s, e) => { Show(); WindowState = FormWindowState.Normal; Activate(); center.PerformClick(); });
            menu.Items.Add("Parar a tela", null, (s, e) => ScreenModule.StopFromAlly());
            menu.Items.Add("Revogar todas as permissões", null, (s, e) => Link.Revoke(null));
            ToolStripItem all = menu.Items.Add("PARAR TUDO", null, (s, e) => { if (Link.Paused) Link.Resume(); else StopAllNow(); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Sair", null, (s, e) => Close());
            menu.Opening += (s, e) => all.Text = Link.Paused ? "Retomar conexões" : "PARAR TUDO";
            tray.ContextMenuStrip = menu;
            Mdns.IpChanged += ip => UiDo(RefreshStatus);
            ScreenModule.Watching += who => UiDo(() =>
            {
                shareBar.BackColor = who != null ? Theme.Alert : Theme.Card; shareLabel.ForeColor = who != null ? Color.White : Theme.Muted; stop.Visible = who != null;
                shareLabel.Text = who != null ? "● Tela sendo compartilhada com " + who : "Nenhuma tela compartilhada.";
                if (who != null) pill.ShowLive(); else pill.Hide();
                RefreshDevices();
                if (who != null) tray.ShowBalloonTip(4000, "Tela compartilhada", who + " está vendo a tela deste aparelho.", ToolTipIcon.Warning);
            });
            FilesModule.Received += path => UiDo(() => tray.ShowBalloonTip(4000, "Arquivo recebido", Path.GetFileName(path), ToolTipIcon.Info));
            Link.Ask = (a, b, c, d) => AskUser(a, b, c, d, null);
            Link.AskDetail = (a, b, c, d) => AskUser(a, b, null, d, c);
            FormClosing += (s, e) => { tray.Visible = false; };
            Load += (s, e) => { foreach (string l in Core.LogTail(40)) log.AppendText(l + Environment.NewLine); RefreshStatus(); RefreshDevices(); };
        }

        void UiDo(Action a)
        {
            if (IsDisposed) return;
            if (InvokeRequired) { try { BeginInvoke(a); } catch { } } else a();
        }

        [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint key);
        protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); hotkey = RegisterHotKey(Handle, 1, 0x4003, (uint)Keys.P); RefreshStatus(); } // Ctrl+Alt+P
        protected override void WndProc(ref Message m) { if (m.Msg == 0x0312 && !Link.Paused) StopAllNow(); base.WndProc(ref m); }

        /// Funciona mesmo com um pedido aberto: o pedido e recusado junto.
        void StopAllNow()
        {
            ApprovalForm.Dismiss();
            ThreadPool.QueueUserWorkItem(_ => Link.StopAll()); // a rede nunca trava a janela
            tray.ShowBalloonTip(3000, "Tudo parado", "Tela, arquivos e conexões foram interrompidos.", ToolTipIcon.Info);
        }

        string Selected()
        {
            if (devices.SelectedItems.Count == 0 && devices.Items.Count == 1) devices.Items[0].Selected = true;
            if (devices.SelectedItems.Count > 0) return (string)devices.SelectedItems[0].Tag;
            MessageBox.Show(this, devices.Items.Count == 0 ? "Nenhum dispositivo pareado." : "Escolha um dispositivo na lista.", "Astral"); return null;
        }

        void RefreshStatus()
        {
            stopAll.Text = Link.Paused ? "Retomar conexões" : "PARAR TUDO" + (hotkey ? "   (Ctrl+Alt+P)" : ""); stopAll.BackColor = Link.Paused ? Color.FromArgb(40, 120, 90) : Color.FromArgb(196, 40, 62);
            var ip = Mdns.CurrentIp();
            status.Text = (Link.Paused ? "● Pausado" : "● Ativo") + "  ·  " + Link.DeviceName + " (" + Link.DeviceType + ")\n" + (Core.TestMode ? "Teste: só este aparelho  ·  porta " + Core.Port : ip == null ? "Sem rede local" : ip + "  ·  " + Mdns.Name + "  ·  porta " + Core.Port);
            status.ForeColor = ip == null || Link.Paused ? Theme.Alert : Theme.Ok;
        }

        void RefreshDevices()
        {
            var online = Link.Sessions().Select(s => s.Device.Id).ToList();
            string keep = devices.SelectedItems.Count > 0 ? (string)devices.SelectedItems[0].Tag : null;
            devices.Items.Clear();
            foreach (TrustedDevice d in Trust.All())
            {
                string st = Link.IsHeld(d.Id) || Link.Paused ? "bloqueado aqui" : !d.Confirmed ? "aguardando o Mac" : online.Contains(d.Id) ? "● conectado" : "desconectado";
                ListViewItem it = new ListViewItem(new[] { d.Name, st, Perms(d.Id, online.Contains(d.Id)), (d.Since ?? "").Split('T')[0] }) { Tag = d.Id, Selected = d.Id == keep };
                if (online.Contains(d.Id)) it.ForeColor = Theme.Ok;
                devices.Items.Add(it);
            }
        }

        static string Perms(string id, bool on)
        {
            if (!on) return "nenhuma";
            List<string> p = new List<string> { "métricas" };
            if (ScreenModule.ViewedBy(id)) p.Add("tela");
            if (Link.Sessions().Any(s => s.Device.Id == id && s.AiAllowed)) p.Add("IA");
            if (FilesModule.Receiving(id)) p.Add("arquivos");
            return string.Join(", ", p.ToArray());
        }

        /// Chamado de threads de rede: mostra um dialogo por vez e espera a resposta.
        bool AskUser(string title, string message, string words, int seconds, string detail)
        {
            lock (askLock)
            {
                bool result = false;
                if (IsDisposed || Link.Paused) return false;
                Invoke(new Action(() =>
                {
                    tray.ShowBalloonTip(3000, "Astral precisa da sua autorização", title, ToolTipIcon.Info);
                    using (ApprovalForm f = new ApprovalForm(title, message, words, seconds, detail)) result = f.ShowDialog(OwnedForms.FirstOrDefault(x => x.Visible && x.Modal) ?? (Form)this) == DialogResult.Yes;
                }));
                if (Link.Paused) result = false;
                UiDo(RefreshDevices);
                Core.Log(title + " -> " + (result ? "permitido" : "recusado"));
                if (detail == null) Audit.Note("Ally", title, (message ?? "").Split('\n')[0], result); // pedidos com detalhe ja sao registrados por quem pediu
                return result;
            }
        }
    }
}
