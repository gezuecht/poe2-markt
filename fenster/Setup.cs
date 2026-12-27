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
        Application.Run(new Dialog(einrichten ? Standardziel : teile[0], einrichten));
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
    readonly Button los = new Button(), abbrechen = new Button();
    readonly CheckBox daten = new CheckBox();
    readonly string ziel;
    readonly bool einrichten;
    readonly float mass; // 1,5 bei einer auf 150 % vergrößerten Anzeige
    bool fertig, beschaeftigt;

    static string T(string de, string en) { return deutsch ? de : en; }

    public Dialog(string ziel, bool einrichten)
    {
        this.ziel = ziel; this.einrichten = einrichten;
        bool neu = !Setup.IstApp(ziel);
        AutoScaleMode = AutoScaleMode.None; using (var g = Graphics.FromHwnd(IntPtr.Zero)) mass = g.DpiX / 96;
        Text = "PoE2-Markt"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize = P(0, 0, 520, 290).Size; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(25, 23, 20); ForeColor = Color.FromArgb(238, 232, 220); Font = new Font("Segoe UI", 10);
        var titel = new Label { Text = "PoE2-Markt", Font = new Font("Georgia", 22, FontStyle.Bold), ForeColor = Color.FromArgb(232, 200, 131), AutoSize = true, Location = P(24, 20, 0, 0).Location };
        text.Bounds = P(28, 78, 464, 92);
        text.Text = !einrichten ? T("PoE2-Markt von diesem PC entfernen?", "Remove PoE2-Markt from this PC?")
            : neu ? T("Richtet die Markt-App für Path of Exile 2 ein und legt ein Symbol auf den Desktop. Du brauchst dafür keine Administratorrechte.", "Installs the market app for Path of Exile 2 and puts an icon on your desktop. No administrator rights needed.")
            : T("PoE2-Markt ist schon da und wird auf die neue Version gebracht. Merkliste, Charaktere und deine Anmeldung bleiben erhalten.", "PoE2-Markt is already installed and will be updated. Your watchlist, characters and sign-in are kept.");
        daten.Bounds = P(28, 128, 464, 44); daten.Visible = !einrichten; daten.Text = T("Auch meine Merkliste, Charaktere und die Anmeldung bei der Handelsseite löschen", "Also delete my watchlist, characters and trade site sign-in");
        balken.Bounds = P(28, 182, 464, 14); balken.Visible = false;
        Knopf(los, einrichten ? (neu ? T("Installieren", "Install") : T("Aktualisieren", "Update")) : T("Entfernen", "Remove"), 296, Gold, Color.FromArgb(27, 21, 10));
        Knopf(abbrechen, T("Abbrechen", "Cancel"), 28, Color.FromArgb(47, 43, 36), ForeColor);
        los.Click += async delegate { await Tu(); };
        abbrechen.Click += delegate { Close(); };
        FormClosing += (o, e) => { if (beschaeftigt) e.Cancel = true; };
        Controls.AddRange(new Control[] { titel, daten, text, balken, abbrechen, los });
        AcceptButton = los; CancelButton = abbrechen;
    }

    Rectangle P(int x, int y, int breite, int hoehe) { return new Rectangle((int)(x * mass), (int)(y * mass), (int)(breite * mass), (int)(hoehe * mass)); }

    void Knopf(Button b, string text, int x, Color grund, Color schrift)
    {
        b.Text = text; b.Bounds = P(x, 222, 196, 42); b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderSize = 0; b.BackColor = grund; b.ForeColor = schrift; b.Cursor = Cursors.Hand;
    }

    async Task Tu()
    {
        if (fertig) { if (einrichten) Process.Start(new ProcessStartInfo(Path.Combine(ziel, "PoE2-Markt.exe")) { UseShellExecute = false, WorkingDirectory = ziel }); Close(); return; }
        if (Setup.AppLaeuft()) { text.Text = T("PoE2-Markt ist gerade offen. Schließ die App und klick dann noch einmal.", "PoE2-Markt is open. Close the app, then click again."); return; }
        beschaeftigt = true; los.Enabled = abbrechen.Enabled = daten.Enabled = false; balken.Visible = einrichten;
        try
        {
            bool auch = daten.Checked;
            var melde = new Progress<int>(n => balken.Value = Math.Min(100, n));
            await Task.Run(() => { if (einrichten) Setup.Einrichten(ziel, ((IProgress<int>)melde).Report); else Setup.Entfernen(ziel, auch); });
            fertig = true; daten.Visible = abbrechen.Visible = balken.Visible = false;
            text.Text = !einrichten ? T("PoE2-Markt ist entfernt.", "PoE2-Markt has been removed.")
                : T("Fertig. Du findest PoE2-Markt auf dem Desktop und im Startmenü. Beim ersten Start lädt die App Spieldaten, das kann kurz dauern.", "Done. You will find PoE2-Markt on your desktop and in the start menu. The first start loads game data and can take a moment.");
            los.Text = einrichten ? T("PoE2-Markt starten", "Start PoE2-Markt") : T("Schließen", "Close");
        }
        catch (Exception e) { text.Text = T("Das hat nicht geklappt: ", "That did not work: ") + e.Message; daten.Visible = false; abbrechen.Enabled = true; }
        beschaeftigt = false; los.Enabled = true;
    }
}
