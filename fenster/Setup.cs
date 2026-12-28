// Installer für PoE2-Markt. Mit eingebettetem Paket richtet dieses Programm die App ein;
// ohne Paket liegt es als "Entfernen.exe" neben der App und entfernt sie wieder. Braucht keine Administratorrechte.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

static class Setup
{
    // Die Umgebungsvariablen sind nur zum Testen da.
    public static readonly string Standardziel = Environment.GetEnvironmentVariable("POE2_SETUP_ZIEL")
        ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "PoE2-Markt");
    static readonly string testlinks = Environment.GetEnvironmentVariable("POE2_SETUP_LINKS");
    static readonly string schluessel = Environment.GetEnvironmentVariable("POE2_SETUP_SCHLUESSEL") ?? @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PoE2-Markt";
    static readonly string port = Environment.GetEnvironmentVariable("POE2_MARKT_PORT") ?? "8820";
    static readonly string[] ordner = { "public", "lib", "lizenzen", "node", "fenster" }, 
        dateien = { "Entfernen.exe", "package.json", "README.md", "LIES-MICH.txt", "start.bat", "PoE2-Markt.exe", "server.mjs" }; // die letzten zwei sind das Erkennungszeichen, so klappt auch ein zweiter Versuch

    [STAThread]
    static void Main(string[] teile)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool einrichten = Assembly.GetExecutingAssembly().GetManifestResourceInfo("paket.lzms") != null;
        string hier = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        if (!einrichten && teile.Length == 0)
        {
            // Ein laufendes Programm kann sich nicht selbst löschen, darum arbeitet eine Kopie weiter.
            string kopie = Path.Combine(Path.GetTempPath(), "PoE2-Markt-Entfernen.exe");
            File.Copy(Application.ExecutablePath, kopie, true);
            Process.Start(new ProcessStartInfo(kopie, "\"" + hier + "\"") { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() });
            return;
        }
        Application.Run(new Dialog(einrichten ? Vorhanden() : teile[0], einrichten));
    }

    // LZMS ist das stärkste Packverfahren, das Windows (ab 8) selbst mitbringt.
    [DllImport("cabinet.dll", SetLastError = true)] static extern bool CreateDecompressor(uint verfahren, IntPtr speicher, out IntPtr griff);
    [DllImport("cabinet.dll", SetLastError = true)] static extern bool Decompress(IntPtr griff, byte[] von, UIntPtr vonLaenge, byte[] nach, UIntPtr nachLaenge, out UIntPtr laenge);
    [DllImport("cabinet.dll")] static extern bool CloseDecompressor(IntPtr griff);

    static Stream Entpacke()
    {
        byte[] klein;
        using (var quelle = Assembly.GetExecutingAssembly().GetManifestResourceStream("paket.lzms")) { klein = new byte[quelle.Length]; int da = 0, n; while ((n = quelle.Read(klein, da, klein.Length - da)) > 0) da += n; }
        IntPtr griff; UIntPtr laenge;
        if (!CreateDecompressor(5, IntPtr.Zero, out griff)) throw new System.ComponentModel.Win32Exception();
        try
        {
            Decompress(griff, klein, (UIntPtr)(uint)klein.Length, null, UIntPtr.Zero, out laenge); // fragt nur nach der Größe
            var gross = new byte[(int)laenge.ToUInt32()];
            if (!Decompress(griff, klein, (UIntPtr)(uint)klein.Length, gross, laenge, out laenge)) throw new System.ComponentModel.Win32Exception();
            return new MemoryStream(gross);
        }
        finally { CloseDecompressor(griff); }
    }

    public static bool AppLaeuft()
    {
        Mutex m;
        if (!Mutex.TryOpenExisting("PoE2-Markt-" + port, out m)) return false;
        m.Dispose(); return true;
    }

    public static bool IstApp(string ziel) { return File.Exists(Path.Combine(ziel, "PoE2-Markt.exe")) && File.Exists(Path.Combine(ziel, "server.mjs")); }

    /// <summary>Wo die App schon liegt. Den Ordner einer früheren Einrichtung kennt Windows, sonst gilt der übliche.</summary>
    public static string Vorhanden()
    {
        using (var k = Registry.CurrentUser.OpenSubKey(schluessel))
        {
            string ort = k == null ? null : k.GetValue("InstallLocation") as string;
            return !string.IsNullOrEmpty(ort) && IstApp(ort) ? ort : Standardziel;
        }
    }

    /// <summary>Die App bekommt im ausgesuchten Ordner immer einen eigenen, damit sich nichts vermischt.</summary>
    public static string Eigener(string gewaehlt)
    {
        return string.Equals(Path.GetFileName(gewaehlt.TrimEnd('\\')), "PoE2-Markt", StringComparison.OrdinalIgnoreCase) ? gewaehlt.TrimEnd('\\') : Path.Combine(gewaehlt, "PoE2-Markt");
    }

    /// <summary>Liegt dort etwas, das nicht zur App gehört? Es würde beim Einrichten oder Entfernen überschrieben oder gelöscht.</summary>
    public static bool Belegt(string ziel)
    {
        if (File.Exists(ziel)) return true;
        if (!Directory.Exists(ziel)) return false;
        var unsere = new HashSet<string>(ordner, StringComparer.OrdinalIgnoreCase) { "daten", "desktop.ini" };
        unsere.UnionWith(dateien);
        foreach (var e in Directory.GetFileSystemEntries(ziel)) if (!unsere.Contains(Path.GetFileName(e))) return true;
        return false;
    }

    /// <summary>Probiert es mit einem leeren Ordner aus: In C:\ darf man ohne Administratorrechte zwar Ordner anlegen, aber keine Dateien.</summary>
    public static bool Beschreibbar(string ziel)
    {
        string da = ziel;
        while (da != null && !Directory.Exists(da)) da = Path.GetDirectoryName(da);
        if (da == null) return false;
        try { string probe = Path.Combine(da, "poe2-probe-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(probe); Directory.Delete(probe); return true; }
        catch (UnauthorizedAccessException) { return false; }
        catch (IOException) { return false; }
    }

    static string[] Links()
    {
        string a = testlinks ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), b = testlinks ?? Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        return new[] { Path.Combine(a, "PoE2-Markt.lnk"), Path.Combine(b, testlinks == null ? "PoE2-Markt.lnk" : "PoE2-Markt Start.lnk") };
    }

    /// <summary>Schreibt alle Programmdateien. Der Ordner "daten" mit Merkliste und Charakteren bleibt bei einer neuen Version unberührt.</summary>
    public static void Einrichten(string ziel, Action<int> fortschritt)
    {
        string version = "";
        long groesse = 0;
        using (var quelle = Entpacke())
        using (var zip = new ZipArchive(quelle))
        {
            long gesamt = 0; foreach (var e in zip.Entries) gesamt += e.Length;
            foreach (var e in zip.Entries)
            {
                string name = e.FullName.Substring(e.FullName.IndexOf('/') + 1); // ohne den Ordner "PoE2-Markt/"
                if (name.Length == 0 || name.EndsWith("/", StringComparison.Ordinal)) continue;
                string datei = Path.Combine(ziel, name.Replace('/', '\\'));
                Directory.CreateDirectory(Path.GetDirectoryName(datei));
                using (var von = e.Open()) using (var nach = File.Create(datei))
                {
                    var puffer = new byte[1 << 20]; int n;
                    while ((n = von.Read(puffer, 0, puffer.Length)) > 0) { nach.Write(puffer, 0, n); groesse += n; fortschritt((int)(groesse * 100 / gesamt)); }
                }
                if (name == "package.json") version = Regex.Match(File.ReadAllText(datei), "\"version\"\\s*:\\s*\"([^\"]+)\"").Groups[1].Value;
            }
        }
        string exe = Path.Combine(ziel, "PoE2-Markt.exe");
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        foreach (var l in Links()) { dynamic v = shell.CreateShortcut(l); v.TargetPath = exe; v.WorkingDirectory = ziel; v.Save(); }
        using (var k = Registry.CurrentUser.CreateSubKey(schluessel))
        {
            k.SetValue("DisplayName", "PoE2-Markt"); k.SetValue("DisplayVersion", version); k.SetValue("DisplayIcon", exe); k.SetValue("InstallLocation", ziel);
            k.SetValue("UninstallString", "\"" + Path.Combine(ziel, "Entfernen.exe") + "\""); k.SetValue("EstimatedSize", (int)(groesse / 1024)); k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1);
        }
    }

    /// <summary>Löscht nur, was der Installer angelegt hat, und "daten" nur auf Wunsch.</summary>
    public static void Entfernen(string ziel, bool auchDaten)
    {
        if (!IstApp(ziel)) throw new IOException(ziel);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        foreach (var l in Links())
            if (File.Exists(l) && string.Equals((string)shell.CreateShortcut(l).TargetPath, Path.Combine(ziel, "PoE2-Markt.exe"), StringComparison.OrdinalIgnoreCase)) File.Delete(l);
        var weg = new List<string>(ordner);
        if (auchDaten) weg.Add("daten");
        foreach (var o in weg) if (Directory.Exists(Path.Combine(ziel, o))) Directory.Delete(Path.Combine(ziel, o), true);
        foreach (var d in dateien) File.Delete(Path.Combine(ziel, d));
        if (Directory.GetFileSystemEntries(ziel).Length == 0) Directory.Delete(ziel);
        Registry.CurrentUser.DeleteSubKey(schluessel, false);
    }
}

sealed class Dialog : Form
{
    static readonly bool deutsch = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de";
    static readonly Color Gold = Color.FromArgb(208, 169, 95);
    readonly Label text = new Label();
    readonly ProgressBar balken = new ProgressBar();
    readonly Button los = new Button(), abbrechen = new Button(), aendern = new Button();
    readonly Label ort = new Label();
    readonly CheckBox daten = new CheckBox();
    string ziel;
    readonly bool einrichten;
    readonly float mass; // 1,5 bei einer auf 150 % vergrößerten Anzeige
    bool fertig, beschaeftigt;

    static string T(string de, string en) { return deutsch ? de : en; }

    public Dialog(string ziel, bool einrichten)
    {
        this.ziel = ziel; this.einrichten = einrichten;
        bool aussuchen = einrichten && !Setup.IstApp(ziel); // eine vorhandene App wird dort erneuert, wo sie liegt
        int mehr = aussuchen ? 44 : 0;
        AutoScaleMode = AutoScaleMode.None; using (var g = Graphics.FromHwnd(IntPtr.Zero)) mass = g.DpiX / 96;
        Text = "PoE2-Markt"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize = P(0, 0, 520, 290 + mehr).Size; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(25, 23, 20); ForeColor = Color.FromArgb(238, 232, 220); Font = new Font("Segoe UI", 10);
        var titel = new Label { Text = "PoE2-Markt", Font = new Font("Georgia", 22, FontStyle.Bold), ForeColor = Color.FromArgb(232, 200, 131), AutoSize = true, Location = P(24, 20, 0, 0).Location };
        text.Bounds = P(28, 78, 464, 92);
        ort.Bounds = P(28, 172, 340, 34); ort.TextAlign = ContentAlignment.MiddleLeft; ort.AutoEllipsis = true; ort.UseMnemonic = false; ort.BackColor = Color.FromArgb(38, 35, 30); ort.Visible = aendern.Visible = aussuchen;
        daten.Bounds = P(28, 128, 464, 44); daten.Visible = !einrichten; daten.Text = T("Auch meine Merkliste, Charaktere und die Anmeldung bei der Handelsseite löschen", "Also delete my watchlist, characters and trade site sign-in");
        balken.Bounds = P(28, 182 + mehr, 464, 14); balken.Visible = false;
        Knopf(los, "", P(296, 222 + mehr, 196, 42), Gold, Color.FromArgb(27, 21, 10));
        Knopf(abbrechen, T("Abbrechen", "Cancel"), P(28, 222 + mehr, 196, 42), Color.FromArgb(47, 43, 36), ForeColor);
        Knopf(aendern, T("Ändern", "Change"), P(376, 172, 116, 34), Color.FromArgb(47, 43, 36), ForeColor);
        Zeige();
        aendern.Click += delegate
        {
            using (var d = new FolderBrowserDialog { Description = T("In welchen Ordner soll PoE2-Markt? Die App legt darin einen eigenen Ordner „PoE2-Markt“ an.", "Where should PoE2-Markt go? The app creates its own \"PoE2-Markt\" folder there.") })
                if (d.ShowDialog(this) == DialogResult.OK) Waehle(d.SelectedPath);
        };
        los.Click += async delegate { await Tu(); };
        abbrechen.Click += delegate { Close(); };
        FormClosing += (o, e) => { if (beschaeftigt) e.Cancel = true; };
        Controls.AddRange(new Control[] { titel, daten, text, ort, aendern, balken, abbrechen, los });
        AcceptButton = los; CancelButton = abbrechen;
    }

    Rectangle P(int x, int y, int breite, int hoehe) { return new Rectangle((int)(x * mass), (int)(y * mass), (int)(breite * mass), (int)(hoehe * mass)); }

    void Zeige()
    {
        bool neu = !Setup.IstApp(ziel);
        ort.Text = ziel;
        los.Text = !einrichten ? T("Entfernen", "Remove") : neu ? T("Installieren", "Install") : T("Aktualisieren", "Update");
        text.Text = !einrichten ? T("PoE2-Markt von diesem PC entfernen?", "Remove PoE2-Markt from this PC?")
            : neu ? T("Richtet die Markt-App für Path of Exile 2 ein und legt ein Symbol auf den Desktop. Du brauchst dafür keine Administratorrechte.", "Installs the market app for Path of Exile 2 and puts an icon on your desktop. No administrator rights needed.")
            : T("PoE2-Markt ist schon da und wird auf die neue Version gebracht. Merkliste, Charaktere und deine Anmeldung bleiben erhalten.", "PoE2-Markt is already installed and will be updated. Your watchlist, characters and sign-in are kept.");
    }

    /// <summary>Übernimmt den ausgesuchten Ordner, oder sagt, warum er nicht geht, und bleibt beim bisherigen.</summary>
    void Waehle(string gewaehlt)
    {
        string neues = Setup.Eigener(gewaehlt);
        if (Setup.Belegt(neues)) text.Text = T("Dort gibt es schon einen Ordner „PoE2-Markt“ mit anderen Dateien darin. Nimm bitte einen anderen Ordner.", "There is already a \"PoE2-Markt\" folder with other files in it. Please choose another folder.");
        else if (!Setup.Beschreibbar(neues)) text.Text = T("In diesen Ordner darf die App nichts schreiben. Nimm bitte einen anderen, zum Beispiel einen eigenen Ordner auf einem Laufwerk.", "The app is not allowed to write to this folder. Please choose another one, for example a folder of your own on one of your drives.");
        else { ziel = neues; Zeige(); }
    }

    void Knopf(Button b, string text, Rectangle platz, Color grund, Color schrift)
    {
        b.Text = text; b.Bounds = platz; b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderSize = 0; b.BackColor = grund; b.ForeColor = schrift; b.Cursor = Cursors.Hand;
    }

    async Task Tu()
    {
        if (fertig) { if (einrichten) Process.Start(new ProcessStartInfo(Path.Combine(ziel, "PoE2-Markt.exe")) { UseShellExecute = false, WorkingDirectory = ziel }); Close(); return; }
        if (Setup.AppLaeuft()) { text.Text = T("PoE2-Markt ist gerade offen. Schließ die App und klick dann noch einmal.", "PoE2-Markt is open. Close the app, then click again."); return; }
        beschaeftigt = true; los.Enabled = abbrechen.Enabled = aendern.Enabled = daten.Enabled = false; balken.Visible = einrichten;
        try
        {
            bool auch = daten.Checked;
            var melde = new Progress<int>(n => balken.Value = Math.Min(100, n));
            await Task.Run(() => { if (einrichten) Setup.Einrichten(ziel, ((IProgress<int>)melde).Report); else Setup.Entfernen(ziel, auch); });
            fertig = true; daten.Visible = abbrechen.Visible = ort.Visible = aendern.Visible = balken.Visible = false;
            text.Text = !einrichten ? T("PoE2-Markt ist entfernt.", "PoE2-Markt has been removed.")
                : T("Fertig. Du findest PoE2-Markt auf dem Desktop und im Startmenü. Beim ersten Start lädt die App Spieldaten, das kann kurz dauern.", "Done. You will find PoE2-Markt on your desktop and in the start menu. The first start loads game data and can take a moment.");
            los.Text = einrichten ? T("PoE2-Markt starten", "Start PoE2-Markt") : T("Schließen", "Close");
        }
        catch (Exception e) { text.Text = T("Das hat nicht geklappt: ", "That did not work: ") + e.Message; daten.Visible = false; abbrechen.Enabled = aendern.Enabled = true; }
        beschaeftigt = false; los.Enabled = true;
    }
}
