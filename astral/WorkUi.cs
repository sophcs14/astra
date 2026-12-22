// Eclipse Link - janela onde o usuario do Ally escolhe pastas, modos e comandos. Nada aqui pode ser mudado pelo Mac.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;

namespace EclipseLink
{
    sealed class WorkForm : Form
    {
        static readonly string[] Modes = { WorkStore.Observe, WorkStore.Assist, WorkStore.Lab, WorkStore.Auto };
        static readonly string[] Names = { "Observação: só ler", "Assistido: perguntar antes de cada ação", "Experimental: usar uma cópia e os comandos da lista sem perguntar", "Autônomo: editar e usar os comandos da lista sem perguntar" };
        readonly ListBox spaces = new ListBox(), cmds = new ListBox(); readonly ComboBox mode = new ComboBox(); readonly Label path = new Label(); bool loading;

        static Label L(string t, int y, int h = 22) { return new Label { Text = t, ForeColor = Theme.Muted, Bounds = new Rectangle(20, y, 520, h) }; }

        public WorkForm()
        {
            Text = "Astral · Pastas e comandos"; StartPosition = FormStartPosition.CenterParent; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false;
            BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(560, 566);
            Controls.Add(L("A Astra só acessa as pastas desta lista. Toda alteração tem backup e pode ser desfeita. Comandos nunca rodam como administrador.", 14, 44));
            foreach (ListBox b in new[] { spaces, cmds }) { b.BackColor = Theme.Card; b.ForeColor = Theme.Text; b.BorderStyle = BorderStyle.None; }
            spaces.Bounds = new Rectangle(20, 62, 520, 104); path.Bounds = new Rectangle(20, 210, 520, 22); path.ForeColor = Theme.Muted; path.AutoEllipsis = true;
            Button add = Theme.Btn("Adicionar pasta…", true), del = Theme.Btn("Remover pasta", false); add.Location = new Point(20, 172); del.Location = new Point(170, 172);
            mode.DropDownStyle = ComboBoxStyle.DropDownList; mode.Items.AddRange(Names); mode.Bounds = new Rectangle(20, 262, 520, 28);
            cmds.Bounds = new Rectangle(20, 330, 520, 104);
            Button cadd = Theme.Btn("Adicionar comando…", false), cdel = Theme.Btn("Remover comando", false); cadd.Location = new Point(20, 440); cdel.Location = new Point(190, 440);
            Controls.AddRange(new Control[] { spaces, path, add, del, L("Modo máximo desta pasta", 238), mode, L("Comandos autorizados nesta pasta", 306), cmds, cadd, cdel,
                L("No modo autônomo, um comando da lista pode executar o código que a Astra editou na pasta. Scripts e arquivos de build sempre pedem aprovação para mudar. A cópia experimental separa os arquivos, mas não é uma barreira de segurança contra o programa executado.", 486, 72) });
            Shown += (s, e) => Reload(null);
            spaces.SelectedIndexChanged += (s, e) => ShowSpace();
            mode.SelectedIndexChanged += (s, e) =>
            {
                Workspace w = Cur; if (loading || w == null || mode.SelectedIndex < 0) return;
                if (mode.SelectedIndex == 2 && MessageBox.Show(this, "No modo experimental, a Astra edita uma cópia da pasta e executa os comandos desta lista nela sem perguntar a cada vez. A cópia separa os arquivos, mas um programa executado ainda tem as permissões da sua conta. Ativar em \"" + w.Name + "\"?", "Astral", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) { ShowSpace(); return; }
                if (mode.SelectedIndex == 3 && MessageBox.Show(this, "No modo autônomo, a Astra edita arquivos e usa os comandos desta lista sem perguntar a cada vez. Tudo fica registrado, com backup. Ativar em \"" + w.Name + "\"?", "Astral", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) { ShowSpace(); return; }
                w.Mode = Modes[mode.SelectedIndex]; Store(w);
            };
            add.Click += (s, e) =>
            {
                using (FolderBrowserDialog f = new FolderBrowserDialog { Description = "Pasta do projeto que a Astra poderá acessar" })
                    if (f.ShowDialog(this) == DialogResult.OK)
                    {
                        if (WorkStore.All().Any(x => x.Path.TrimEnd('\\').Equals(f.SelectedPath.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase))) return;
                        Store(new Workspace { Id = LinkCrypto.Hex(LinkCrypto.Random(6)), Name = Path.GetFileName(f.SelectedPath.TrimEnd('\\')), Path = f.SelectedPath, Mode = WorkStore.Observe });
                    }
            };
            del.Click += (s, e) => { Workspace w = Cur; if (w != null) { WorkStore.Remove(w.Id); Reload(null); } };
            cadd.Click += (s, e) => { Workspace w = Cur; if (w == null) return; using (CommandForm f = new CommandForm()) if (f.ShowDialog(this) == DialogResult.OK) { w.Commands.Add(f.Value); Store(w); } };
            cdel.Click += (s, e) => { Workspace w = Cur; WorkCommand c = cmds.SelectedItem as WorkCommand; if (w == null || c == null) return; w.Commands.RemoveAll(x => x.Id == c.Id); Store(w); };
        }

        Workspace Cur { get { Workspace w = spaces.SelectedItem as Workspace; return w == null ? null : Copy(w); } }
        static Workspace Copy(Workspace w) { return Core.NewJson().Deserialize<Workspace>(Core.ToJson(w)); }
        void Store(Workspace w) { try { WorkStore.Put(w); } catch (Exception e) { MessageBox.Show(this, e.Message, "Astral"); } Reload(w.Id); }
        void Reload(string id) { spaces.Items.Clear(); foreach (Workspace w in WorkStore.All()) spaces.Items.Add(w); if (spaces.Items.Count > 0) { int i = id == null ? 0 : WorkStore.All().FindIndex(x => x.Id == id); spaces.SelectedIndex = Math.Max(0, i); } else ShowSpace(); }
        void ShowSpace()
        {
            loading = true; Workspace w = Cur; path.Text = w == null ? "Nenhuma pasta autorizada." : w.Path; mode.Enabled = cmds.Enabled = w != null; mode.SelectedIndex = w == null ? -1 : Array.IndexOf(Modes, w.Mode);
            cmds.Items.Clear(); if (w != null) foreach (WorkCommand c in w.Commands) cmds.Items.Add(c); loading = false;
        }
    }

    sealed class CommandForm : Form
    {
        public WorkCommand Value;
        public CommandForm()
        {
            Text = "Astral · Comando autorizado"; StartPosition = FormStartPosition.CenterParent; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(500, 266);
            string[] t = { "Nome (ex.: Compilar o mod)", "Programa (ex.: gradlew.bat ou git)", "Argumentos fixos (ex.: build --no-daemon)" }; TextBox[] b = new TextBox[3];
            for (int i = 0; i < 3; i++) { Controls.Add(new Label { Text = t[i], ForeColor = Theme.Muted, Bounds = new Rectangle(20, 14 + 58 * i, 460, 22) }); Controls.Add(b[i] = new TextBox { Bounds = new Rectangle(20, 38 + 58 * i, 460, 28) }); }
            Label note = new Label { ForeColor = Theme.Alert, Bounds = new Rectangle(130, 204, 350, 50) }; Button ok = Theme.Btn("Salvar", true); ok.Location = new Point(20, 204);
            ok.Click += (s, e) => { string err = b[0].Text.Trim().Length == 0 ? "Dê um nome ao comando." : CommandGuard.Check(b[1].Text.Trim(), b[2].Text.Trim()); if (err != null) { note.Text = err; return; } Value = new WorkCommand { Id = LinkCrypto.Hex(LinkCrypto.Random(6)), Name = b[0].Text.Trim(), Exe = b[1].Text.Trim(), Args = b[2].Text.Trim() }; DialogResult = DialogResult.OK; };
            Controls.Add(ok); Controls.Add(note);
        }
    }

    sealed class AuditForm : Form
    {
        public AuditForm()
        {
            Text = "Astral · Auditoria"; StartPosition = FormStartPosition.CenterParent; BackColor = Theme.Bg; ForeColor = Theme.Text; Font = new Font("Segoe UI", 10f); ClientSize = new Size(760, 460);
            int? bad = Audit.Verify();
            Label h = new Label { Text = bad == null ? "Registro íntegro: nenhuma linha foi alterada ou removida do meio." : "Atenção: o registro foi alterado a partir da linha " + bad + ".", ForeColor = bad == null ? Theme.Ok : Theme.Alert, Dock = DockStyle.Top, Height = 34, TextAlign = ContentAlignment.MiddleLeft };
            TextBox b = new TextBox { Multiline = true, ReadOnly = true, WordWrap = false, ScrollBars = ScrollBars.Both, Dock = DockStyle.Fill, BackColor = Theme.Card, ForeColor = Theme.Text, BorderStyle = BorderStyle.None, Font = new Font("Consolas", 9f) };
            b.Text = string.Join("\r\n", Audit.Tail(400).Select(x => { try { Dictionary<string, object> d = Core.FromJson(x); return Core.Str(d, "t").Replace('T', ' ') + "  " + (Core.Str(d, "ok") == "True" ? "ok    " : "NEGADO") + "  " + Core.Str(d, "who") + "  " + Core.Str(d, "act") + "  " + (Core.Str(d, "d") ?? "").Replace("\n", " "); } catch { return x; } }).Reverse().ToArray());
            Controls.Add(b); Controls.Add(h);
        }
    }
}
