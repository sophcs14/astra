// Eclipse Link - janela do Astral no Ally e dialogos de autorizacao
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Media;
using System.Runtime.InteropServices;
using System.Windows.Forms;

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

    sealed class ApprovalForm : Form
    {
        [DllImport("user32.dll")] static extern bool FlashWindow(IntPtr h, bool invert);
        int remaining;
        readonly Timer timer = new Timer { Interval = 1000 };

        public ApprovalForm(string title, string message, string words, int seconds)
        {
            Text = "Astral · " + title; TopMost = true; StartPosition = FormStartPosition.CenterScreen; FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false; MinimizeBox = false; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f);
            ClientSize = new Size(460, words == null ? 250 : 320); remaining = seconds;
            Label h = new Label { Text = title, Font = new Font("Segoe UI Semibold", 15f), AutoSize = false, Bounds = new Rectangle(24, 18, 412, 34) };
            Label m = new Label { Text = message, ForeColor = Theme.Muted, AutoSize = false, Bounds = new Rectangle(24, 56, 412, 120) };
            Controls.Add(h); Controls.Add(m);
            int y = 182;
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
            timer.Tick += (s, e) => { remaining--; no.Text = "Recusar (" + remaining + ")"; if (remaining <= 0) { DialogResult = DialogResult.No; Close(); } };
            Shown += (s, e) => { timer.Start(); Activate(); FlashWindow(Handle, true); SystemSounds.Exclamation.Play(); no.Focus(); };
            FormClosed += (s, e) => timer.Dispose();
        }
    }

    sealed class MainForm : Form
    {
        readonly Label status = new Label(), shareLabel = new Label();
        readonly Panel shareBar = new Panel();
        readonly ListView devices = new ListView();
        readonly TextBox log = new TextBox();
        readonly CheckBox allowPairing = new CheckBox();
        readonly NotifyIcon tray = new NotifyIcon();
        readonly object askLock = new object();

        public MainForm()
        {
            Text = "Astral " + Core.Version + " · Eclipse Link"; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f);
            ClientSize = new Size(520, 600); MinimumSize = new Size(480, 520); StartPosition = FormStartPosition.CenterScreen;
            Icon = SystemIcons.Application;
            tray.Icon = SystemIcons.Application; tray.Text = "Astral · Eclipse Link"; tray.Visible = true;
            tray.DoubleClick += (s, e) => { Show(); WindowState = FormWindowState.Normal; Activate(); };

            Label title = new Label { Text = "ASTRAL  ·  ECLIPSE LINK", Font = new Font("Segoe UI Semibold", 14f), ForeColor = Theme.Accent, Bounds = new Rectangle(20, 14, 480, 30) };
            status.Bounds = new Rectangle(20, 46, 480, 44); status.ForeColor = Theme.Muted;

            shareBar.Bounds = new Rectangle(20, 94, 480, 44); shareBar.BackColor = Theme.Alert; shareBar.Visible = false;
            shareLabel.Bounds = new Rectangle(12, 0, 330, 44); shareLabel.TextAlign = ContentAlignment.MiddleLeft; shareLabel.ForeColor = Color.White; shareLabel.Font = new Font("Segoe UI Semibold", 10f);
            Button stop = Theme.Btn("Parar agora", false); stop.Location = new Point(360, 7); stop.Click += (s, e) => ScreenModule.StopFromAlly();
            shareBar.Controls.Add(shareLabel); shareBar.Controls.Add(stop);

            Label devTitle = new Label { Text = "Dispositivos confiáveis", Font = new Font("Segoe UI Semibold", 11f), Bounds = new Rectangle(20, 146, 300, 24) };
            devices.Bounds = new Rectangle(20, 172, 480, 140); devices.View = View.Details; devices.FullRowSelect = true; devices.BackColor = Theme.Card; devices.ForeColor = Theme.Text; devices.BorderStyle = BorderStyle.None; devices.HeaderStyle = ColumnHeaderStyle.Nonclickable;
            devices.Columns.Add("Nome", 170); devices.Columns.Add("Estado", 140); devices.Columns.Add("Pareado em", 160);
            Button remove = Theme.Btn("Remover selecionado", false); remove.Location = new Point(20, 320);
            remove.Click += (s, e) =>
            {
                if (devices.SelectedItems.Count == 0) return;
                string id = (string)devices.SelectedItems[0].Tag;
                if (MessageBox.Show(this, "Remover este dispositivo? Ele precisará ser pareado de novo.", "Astral", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes) Link.Forget(id);
            };
            Button inbox = Theme.Btn("Arquivos recebidos", false); inbox.Location = new Point(200, 320); inbox.Click += (s, e) => Process.Start("explorer.exe", "\"" + Core.InboxDir + "\"");
            Button logBtn = Theme.Btn("Registro", false); logBtn.Location = new Point(370, 320); logBtn.Click += (s, e) => Process.Start("notepad.exe", "\"" + Path.Combine(Core.DataDir, "astral.log") + "\"");

            allowPairing.Text = "Aceitar pedidos de novos dispositivos"; allowPairing.Checked = true; allowPairing.Bounds = new Rectangle(20, 362, 480, 26);
            allowPairing.CheckedChanged += (s, e) => { Link.PairingEnabled = allowPairing.Checked; Core.Log(allowPairing.Checked ? "Novos pareamentos permitidos." : "Novos pareamentos bloqueados."); };

            log.Bounds = new Rectangle(20, 396, 480, 186); log.Multiline = true; log.ReadOnly = true; log.ScrollBars = ScrollBars.Vertical; log.BackColor = Theme.Card; log.ForeColor = Theme.Muted; log.BorderStyle = BorderStyle.None; log.Font = new Font("Consolas", 9f);
            log.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;

            Controls.AddRange(new Control[] { title, status, shareBar, devTitle, devices, remove, inbox, logBtn, allowPairing, log });

            Core.Logged += line => UiDo(() => { log.AppendText(line + Environment.NewLine); });
            Trust.Changed += () => UiDo(RefreshDevices);
            Link.SessionsChanged += () => UiDo(RefreshDevices);
            Mdns.IpChanged += ip => UiDo(RefreshStatus);
            ScreenModule.Watching += who => UiDo(() =>
            {
                shareBar.Visible = who != null;
                shareLabel.Text = "● Tela sendo compartilhada com " + who;
                if (who != null) tray.ShowBalloonTip(4000, "Tela compartilhada", who + " está vendo a tela deste aparelho.", ToolTipIcon.Warning);
            });
            FilesModule.Received += path => UiDo(() => tray.ShowBalloonTip(4000, "Arquivo recebido", Path.GetFileName(path), ToolTipIcon.Info));
            Link.Ask = AskUser;
            FormClosing += (s, e) => { tray.Visible = false; };
            Load += (s, e) => { foreach (string l in Core.LogTail(40)) log.AppendText(l + Environment.NewLine); RefreshStatus(); RefreshDevices(); };
        }

        void UiDo(Action a)
        {
            if (IsDisposed) return;
            if (InvokeRequired) { try { BeginInvoke(a); } catch { } } else a();
        }

        void RefreshStatus()
        {
            var ip = Mdns.CurrentIp();
            status.Text = "● Ativo  ·  " + Link.DeviceName + " (" + Link.DeviceType + ")\n" + (ip == null ? "Sem rede local" : ip + "  ·  " + Mdns.Name + "  ·  porta " + Core.Port);
            status.ForeColor = ip == null ? Theme.Alert : Theme.Ok;
        }

        void RefreshDevices()
        {
            var online = Link.Sessions().Select(s => s.Device.Id).ToList();
            devices.Items.Clear();
            foreach (TrustedDevice d in Trust.All())
            {
                string st = !d.Confirmed ? "aguardando o Mac" : online.Contains(d.Id) ? "● conectado" : "desconectado";
                ListViewItem it = new ListViewItem(new[] { d.Name, st, (d.Since ?? "").Replace('T', ' ') }) { Tag = d.Id };
                if (online.Contains(d.Id)) it.ForeColor = Theme.Ok;
                devices.Items.Add(it);
            }
        }

        /// Chamado de threads de rede: mostra um dialogo por vez e espera a resposta.
        bool AskUser(string title, string message, string words, int seconds)
        {
            lock (askLock)
            {
                bool result = false;
                if (IsDisposed) return false;
                Invoke(new Action(() =>
                {
                    tray.ShowBalloonTip(3000, "Astral precisa da sua autorização", title, ToolTipIcon.Info);
                    using (ApprovalForm f = new ApprovalForm(title, message, words, seconds)) result = f.ShowDialog(this) == DialogResult.Yes;
                }));
                Core.Log(title + " -> " + (result ? "permitido" : "recusado"));
                return result;
            }
        }
    }
}
