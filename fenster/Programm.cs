// Programmfenster für PoE2-Markt: links die App, rechts bei Bedarf die offizielle Handelsseite.
// Die Handelsseite wird nur angezeigt. Das Programm liest dort nichts aus und klickt dort nichts an.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Programm
{
    public static readonly string Wurzel = AppDomain.CurrentDomain.BaseDirectory;
    public static readonly string Port = Environment.GetEnvironmentVariable("POE2_MARKT_PORT") ?? "8820";
#if PROBE
    public static void Merke(string zeile) { File.AppendAllText(Path.Combine(Daten, "probe.log"), zeile + "\r\n"); }
#endif
    public static readonly string Daten = Environment.GetEnvironmentVariable("POE2_MARKT_DATEN") ?? Path.Combine(Wurzel, "daten");
    static readonly string mitspiel = Path.Combine(Daten, "mitspiel.txt");

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr f);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr f, int art);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr f);

    [STAThread]
    static void Main(string[] teile)
    {
        if (teile.Length > 0) { StarteMitSpiel(teile[0]); return; }
        // Die Microsoft-Bausteine liegen im Unterordner "fenster". "Unsafe" heißt hier nur: auch dann laden, wenn Windows sie als heruntergeladen markiert hat.
        AppDomain.CurrentDomain.AssemblyResolve += delegate(object o, ResolveEventArgs e)
        {
            string datei = Path.Combine(Wurzel, "fenster", new AssemblyName(e.Name).Name + ".dll");
            return File.Exists(datei) ? Assembly.UnsafeLoadFrom(datei) : null;
        };
        int spiel = LiesMitspiel();
        bool erster;
        using (var einmal = new Mutex(true, "PoE2-Markt-" + Port, out erster))
        {
            if (!erster) { if (spiel == 0) HoleNachVorn(); return; }
            Starte(spiel);
        }
    }

    /// <summary>
    /// Für die Steam-Startoption "…\PoE2-Markt.exe" %command%: startet zuerst das Spiel, dann die App klein daneben.
    /// Wartet auf das Ende des Spiels, daran erkennt auch die App, dass sie wieder zugehen kann.
    /// </summary>
    static void StarteMitSpiel(string datei)
    {
        Process spiel;
        try { spiel = Process.Start(new ProcessStartInfo(datei, OhneErstes(OhneErstes(Environment.CommandLine))) { UseShellExecute = false }); }
        catch (System.ComponentModel.Win32Exception e) { MessageBox.Show(datei + "\n\n" + e.Message, "PoE2-Markt"); return; }
        try
        {
            Mutex da;
            if (Mutex.TryOpenExisting("PoE2-Markt-" + Port, out da)) da.Dispose();
            else
            {
                Directory.CreateDirectory(Daten);
                File.WriteAllText(mitspiel, Process.GetCurrentProcess().Id.ToString());
                // Über den Explorer, damit die App nicht als Teil des Spiels in Steam läuft.
#if PROBE
                Process.Start(Application.ExecutablePath);
#else
                Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + Application.ExecutablePath + "\"");
#endif
            }
        }
        catch (Exception) { } // Das Spiel läuft, auch wenn die App nicht mitkommt.
        spiel.WaitForExit();
    }

    /// <summary>Schneidet das erste Wort einer Befehlszeile ab und lässt den Rest genau so stehen, wie er ist.</summary>
    static string OhneErstes(string zeile)
    {
        zeile = zeile.TrimStart();
        int ende = zeile.StartsWith("\"", StringComparison.Ordinal) ? zeile.IndexOf('"', 1) + 1 : zeile.IndexOf(' ');
        return ende <= 0 ? "" : zeile.Substring(ende).TrimStart();
    }

    /// <summary>Nummer des Programms, das gerade Spiel und App zusammen startet, sonst 0.</summary>
    static int LiesMitspiel()
    {
        try
        {
            if (!File.Exists(mitspiel)) return 0;
            bool frisch = (DateTime.Now - File.GetLastWriteTime(mitspiel)).TotalSeconds < 60;
            int nr = int.Parse(File.ReadAllText(mitspiel));
            File.Delete(mitspiel);
            return frisch ? nr : 0;
        }
        catch (IOException) { return 0; } catch (FormatException) { return 0; } catch (UnauthorizedAccessException) { return 0; }
    }

    static void HoleNachVorn()
    {
        foreach (var p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName))
        {
            if (p.Id == Process.GetCurrentProcess().Id || p.MainWindowHandle == IntPtr.Zero) continue;
            if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
            SetForegroundWindow(p.MainWindowHandle);
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Starte(int spiel)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Fenster(spiel));
    }
}

/// <summary>Nach einem Ausfall gibt es einen neuen Versuch, aber höchstens einen je Minute. Sonst liefe ein Fehler, der sofort wiederkommt, endlos.</summary>
sealed class Pause
{
#if PROBE
    const int Sekunden = 6;
#else
    const int Sekunden = 60;
#endif
    readonly Stopwatch uhr = new Stopwatch();
    public bool Vorbei()
    {
        if (uhr.IsRunning && uhr.Elapsed.TotalSeconds < Sekunden) return false;
        uhr.Restart();
        return true;
    }
}

/// <summary>Startet den App-Server unsichtbar und beendet ihn zusammen mit dem Fenster, auch nach einem Absturz.</summary>
sealed class Server : IDisposable
{
    [StructLayout(LayoutKind.Sequential)]
    struct Grenzen
    {
        public long ProzessZeit, JobZeit; public uint Schalter; public UIntPtr MinSatz, MaxSatz; public uint Prozesse; public UIntPtr Kerne; public uint Klasse, Planung;
        public ulong E1, E2, E3, E4, E5, E6; public UIntPtr ProzessSpeicher, JobSpeicher, SpitzeProzess, SpitzeJob;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int art, ref Grenzen g, int laenge);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr prozess);

    readonly IntPtr job = CreateJobObject(IntPtr.Zero, null);
    readonly Pause pause = new Pause();
    Process prozess;
    string fehler = "";
    volatile bool laeuft, zu;
    public string Fehler { get { return fehler; } }
    public bool Beendet { get { return prozess != null && prozess.HasExited; } }
    /// <summary>Ab jetzt antwortet der Dienst; geht er später aus, startet er von selbst wieder.</summary>
    public void Laeuft() { laeuft = true; }

    /// <summary>true, wenn auf dem Port schon PoE2-Markt antwortet.</summary>
    public static bool Antwortet()
    {
        try
        {
            var a = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Programm.Port + "/api/status");
            a.Timeout = 2000; a.Proxy = null;
            using (var r = a.GetResponse()) using (var l = new StreamReader(r.GetResponseStream())) return l.ReadToEnd().Contains("\"geladen\"");
        }
        catch (WebException) { return false; }
        catch (IOException) { return false; }
    }

    public void Starte()
    {
        string eigenes = Path.Combine(Programm.Wurzel, "node", "node.exe");
        var s = new ProcessStartInfo(File.Exists(eigenes) ? eigenes : "node", "server.mjs")
        {
            WorkingDirectory = Programm.Wurzel, UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true, RedirectStandardOutput = true,
            StandardErrorEncoding = System.Text.Encoding.UTF8,
        };
        s.EnvironmentVariables["POE2_MARKT_DOKUMENTE"] = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments); // dort liegt der Filterordner des Spiels
        prozess = new Process { StartInfo = s };
        prozess.ErrorDataReceived += delegate(object o, DataReceivedEventArgs e)
        {
            if (e.Data == null) return;
            if (fehler.Length < 4000) fehler += e.Data + "\n";
        };
        prozess.OutputDataReceived += delegate { };
        prozess.EnableRaisingEvents = true;
        prozess.Exited += delegate
        {
            if (!laeuft || zu || !pause.Vorbei()) return;
            try { fehler = ""; Starte(); } catch (System.ComponentModel.Win32Exception) { } // Die Seite sagt dann, dass nichts antwortet.
        };
        prozess.Start();
        var g = new Grenzen { Schalter = 0x2000 }; // mit dem Fenster beenden
        SetInformationJobObject(job, 9, ref g, Marshal.SizeOf(typeof(Grenzen)));
        AssignProcessToJobObject(job, prozess.Handle);
        prozess.BeginErrorReadLine();
        prozess.BeginOutputReadLine();
    }

    public void Dispose()
    {
        zu = true;
        try { if (prozess != null && !prozess.HasExited) prozess.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { }
    }
}

sealed class Fenster : Form
{
    static readonly string[] HANDEL = { "https://de.pathofexile.com/trade2/", "https://www.pathofexile.com/trade2/" };
    static readonly Color Grund = Color.FromArgb(17, 16, 14), Leiste = Color.FromArgb(30, 27, 23), Gold = Color.FromArgb(230, 200, 130), Leise = Color.FromArgb(165, 155, 138);

    readonly SplitContainer teiler = new SplitContainer();
    readonly WebView2 app = new WebView2(), handel = new WebView2();
    readonly Label warte = new Label(), ort = new Label();
    readonly Server server = new Server();
    readonly string adresse = "http://localhost:" + Programm.Port;
    readonly string merkdatei = Path.Combine(Programm.Daten, "fenster.txt"), sprachdatei = Path.Combine(Programm.Daten, "sprache.txt"), tastendatei = Path.Combine(Programm.Daten, "taste.txt"), paddatei = Path.Combine(Programm.Daten, "gamepad.txt");
    bool englisch; // richtet sich nach der App, die Datei merkt es sich für den nächsten Start
    Button zurueck, neuLaden, imBrowser, schliessen;
    Keys taste = Keys.F4; // blendet die App über dem Spiel ein und wieder aus; None = aus
    bool tasteFrei = true;
    IntPtr davor; // Fenster, das vor dem Einblenden vorn war, also das Spiel
    CoreWebView2Environment umgebung;
    double anteil = 0.45;
    bool handelBereit, voll; // voll: zuletzt maximiert

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr f, int art, ref int wert, int laenge);
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr f, int id, uint zusatz, uint taste);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr f, int id);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr f);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr f);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr f);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr f, int art);
    [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
    uint ablage = GetClipboardSequenceNumber(); // was beim Start schon kopiert war, zählt nicht

    public Fenster(int spiel)
    {
        Text = "PoE2-Markt";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = Grund;
        MinimumSize = new Size(700, 500);
        var schirm = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1700, schirm.Width * 9 / 10), Math.Min(1100, schirm.Height * 9 / 10));
        StartPosition = FormStartPosition.CenterScreen;
        LadeLage();
        try { englisch = File.ReadAllText(sprachdatei).Trim() == "en"; } catch (IOException) { } catch (UnauthorizedAccessException) { }
        try { taste = LiesTaste(File.ReadAllText(tastendatei)) ?? taste; } catch (IOException) { } catch (UnauthorizedAccessException) { }
        try { kombi = LiesKombi(File.ReadAllText(paddatei)); } catch (IOException) { } catch (UnauthorizedAccessException) { }

        teiler.Dock = DockStyle.Fill; teiler.SplitterWidth = 6; teiler.BackColor = Color.FromArgb(58, 50, 38);
        teiler.Panel1.BackColor = teiler.Panel2.BackColor = Grund;
        teiler.Panel2Collapsed = true;
        teiler.SplitterMoved += delegate { if (!teiler.Panel2Collapsed && teiler.Width > 0 && teiler.ContainsFocus) anteil = (double)teiler.SplitterDistance / teiler.Width; };
        app.Dock = handel.Dock = DockStyle.Fill;
        app.DefaultBackgroundColor = handel.DefaultBackgroundColor = Grund;
        app.Visible = false;
        warte.Dock = DockStyle.Fill; warte.TextAlign = ContentAlignment.MiddleCenter; warte.ForeColor = Gold; warte.Font = new Font("Segoe UI", 13); warte.Text = T("PoE2-Markt startet …", "PoE2-Markt is starting …");
        teiler.Panel1.Controls.Add(app); teiler.Panel1.Controls.Add(warte);
        teiler.Panel2.Controls.Add(handel); teiler.Panel2.Controls.Add(BaueLeiste()); Beschrifte();
        Controls.Add(teiler);
        Shown += async delegate { await Beginne(); };
        if (spiel != 0) WindowState = FormWindowState.Minimized;
        Resize += delegate { if (WindowState != FormWindowState.Minimized) voll = WindowState == FormWindowState.Maximized; };
        Shown += delegate { padUhr.Interval = 15; padUhr.Tick += delegate { LiesPad(); }; padUhr.Start(); if (spiel != 0) FolgeSpiel(spiel); };
        Deactivate += delegate { TopMost = false; }; // wer ins Spiel klickt, hat das Spiel wieder vorn
        FormClosing += delegate { SpeichereLage(); };
        FormClosed += delegate { server.Dispose(); };
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int an = 1; DwmSetWindowAttribute(Handle, 20, ref an, 4); // dunkle Titelleiste
        rufFrei = RegisterHotKey(Handle, 2, 0x4000, RUF); // nur einmal: ein zweites Mal lehnt Windows ab
        MeldeTasteAn();
    }

    static Keys? LiesTaste(string text)
    {
        text = text.Trim();
        if (text == "aus") return Keys.None;
        int nr;
        return text.StartsWith("F", StringComparison.Ordinal) && int.TryParse(text.Substring(1), out nr) && nr >= 2 && nr <= 11 ? Keys.F1 + (nr - 1) : (Keys?)null;
    }

    void MeldeTasteAn()
    {
        UnregisterHotKey(Handle, 1);
        tasteFrei = taste == Keys.None || RegisterHotKey(Handle, 1, 0x4000 /* nicht wiederholen */, (uint)taste);
    }

    void SetzeTaste(string text)
    {
        var neu = LiesTaste(text);
        if (neu != null && neu.Value != taste)
        {
            taste = neu.Value; MeldeTasteAn();
            try { File.WriteAllText(tastendatei, text); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        app.CoreWebView2.PostWebMessageAsString("taste:" + (taste == Keys.None ? "aus" : taste.ToString()) + (tasteFrei ? "" : ":belegt"));
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x0312) BlendeUm(); // die eingestellte Taste
        base.WndProc(ref m);
    }

    /// <summary>Mit dem Spiel gestartet: geht nach dem Spiel wieder zu, außer man benutzt die App gerade.</summary>
    async void FolgeSpiel(int nr)
    {
        try { using (var p = Process.GetProcessById(nr)) await Task.Run(() => p.WaitForExit()); }
        catch (ArgumentException) { return; }
        if (!IsDisposed && WindowState == FormWindowState.Minimized) Close();
    }

    /// <summary>Holt die App vor das Spiel oder gibt dem Spiel den Platz zurück.</summary>
    void BlendeUm()
    {
        var vorn = GetForegroundWindow();
        if (vorn == Handle)
        {
            TopMost = false;
            bool spielDa = davor != IntPtr.Zero && IsWindow(davor);
            // Liegt die App auf einem anderen Bildschirm als das Spiel, darf sie dort stehen bleiben.
            if (!spielDa || Screen.FromHandle(davor).DeviceName == Screen.FromHandle(Handle).DeviceName) WindowState = FormWindowState.Minimized;
            if (spielDa) SetForegroundWindow(davor);
            return;
        }
        davor = vorn;
        if (WindowState == FormWindowState.Minimized) WindowState = voll ? FormWindowState.Maximized : FormWindowState.Normal;
        TopMost = true;
        SetForegroundWindow(Handle); Activate();
        if (app.Visible) { app.Focus(); BringeItem(); } // damit Tippen und Strg+V gleich ankommen
    }

    /// <summary>Hat man im Spiel mit Strg+C ein Item kopiert, zeigt die App es sofort. Alles andere in der Zwischenablage bleibt unbeachtet.</summary>
    void BringeItem()
    {
        uint nr = GetClipboardSequenceNumber();
        if (nr == ablage) return;
        try
        {
            string text = Clipboard.GetText();
            ablage = nr;
            if (text.Length < 20000 && Regex.IsMatch(text, @"^\s*(Item Class|Gegenstandsklasse|Rarity|Seltenheit): ")) Sende("item:" + text);
        }
        catch (ExternalException) { } // gerade benutzt sie ein anderes Programm, beim nächsten Mal klappt es
    }

    string T(string deutsch, string englischerText) { return englisch ? englischerText : deutsch; }

    void Beschrifte()
    {
        zurueck.Text = T("Zurück", "Back"); neuLaden.Text = T("Neu laden", "Reload"); imBrowser.Text = T("Im Browser öffnen", "Open in browser"); schliessen.Text = T("Schließen", "Close");
    }

    void SetzeSprache(bool neu)
    {
        if (neu == englisch) return;
        englisch = neu; Beschrifte();
        try { File.WriteAllText(sprachdatei, englisch ? "en" : "de"); } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }

    Control BaueLeiste()
    {
        var l = new TableLayoutPanel { Dock = DockStyle.Top, AutoSize = true, BackColor = Leiste, ColumnCount = 5, RowCount = 1, Padding = new Padding(4) };
        l.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize)); l.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        l.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); l.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize)); l.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        ort.Dock = DockStyle.Fill; ort.AutoEllipsis = true; ort.TextAlign = ContentAlignment.MiddleLeft; ort.ForeColor = Leise; ort.Font = new Font("Segoe UI", 9);
        l.Controls.Add(zurueck = Knopf(delegate { if (handelBereit && handel.CanGoBack) handel.GoBack(); }), 0, 0);
        l.Controls.Add(neuLaden = Knopf(delegate { if (handelBereit) handel.Reload(); }), 1, 0);
        l.Controls.Add(ort, 2, 0);
        l.Controls.Add(imBrowser = Knopf(delegate { if (handelBereit) ImBrowser(handel.Source.AbsoluteUri); }), 3, 0);
        l.Controls.Add(schliessen = Knopf(delegate { teiler.Panel2Collapsed = true; }), 4, 0);
        return l;
    }

    static Button Knopf(EventHandler tu)
    {
        var b = new Button { AutoSize = true, FlatStyle = FlatStyle.Flat, ForeColor = Gold, BackColor = Leiste, Font = new Font("Segoe UI", 9), Cursor = Cursors.Hand, Margin = new Padding(2) };
        b.FlatAppearance.BorderSize = 0;
        b.Click += tu;
        return b;
    }

    static void ImBrowser(string ziel)
    {
        Uri u;
        if (Uri.TryCreate(ziel, UriKind.Absolute, out u) && (u.Scheme == "https" || u.Scheme == "http")) Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
    }

    async Task Beginne()
    {
        try
        {
            if (!await Task.Run(() => Server.Antwortet()))
            {
                server.Starte();
                var uhr = Stopwatch.StartNew();
                while (!await Task.Run(() => Server.Antwortet()))
                {
                    if (server.Beendet) { await Task.Delay(200); throw new Exception(server.Fehler.Length > 0 ? server.Fehler : T("Der App-Teil im Hintergrund ist gleich wieder ausgegangen.", "The background part of the app stopped right away.")); }
                    if (uhr.Elapsed.TotalSeconds > 90) throw new Exception(T("Der App-Teil im Hintergrund antwortet nicht.", "The background part of the app is not responding."));
                    await Task.Delay(200);
                }
                server.Laeuft();
            }
            CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(Programm.Wurzel, "fenster"));
            // Anmeldung und Cookies der Handelsseite bleiben hier auf dem PC.
            umgebung = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Programm.Daten, "browser"), new CoreWebView2EnvironmentOptions { Language = englisch ? "en-US" : "de-DE" });
            await app.EnsureCoreWebView2Async(umgebung);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            warte.Text = T("Auf diesem PC fehlt „Microsoft Edge WebView2“.\nStarte stattdessen start.bat in diesem Ordner, dann läuft die App im Browser:\n", "This PC is missing “Microsoft Edge WebView2”.\nRun start.bat in this folder instead, then the app opens in your browser:\n") + Programm.Wurzel;
            return;
        }
        catch (Exception e) { warte.Text = T("Die App konnte nicht starten.", "The app could not start.") + "\n\n" + e.Message; return; }

        var k = app.CoreWebView2;
        k.Settings.IsStatusBarEnabled = false;
        k.Settings.AreDevToolsEnabled = false;
        k.NavigationStarting += (o, e) => { if (!e.Uri.StartsWith(adresse + "/", StringComparison.Ordinal)) { e.Cancel = true; ImBrowser(e.Uri); } };
        k.NewWindowRequested += (o, e) => { e.Handled = true; ImBrowser(e.Uri); };
        k.PermissionRequested += (o, e) => { if (e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead && e.Uri.StartsWith(adresse, StringComparison.Ordinal)) e.State = CoreWebView2PermissionState.Allow; };
        k.WebMessageReceived += async (o, e) =>
        {
            string text;
            try { text = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
            if (!e.Source.StartsWith(adresse + "/", StringComparison.Ordinal)) return;
            if (text == "sprache:de" || text == "sprache:en") { SetzeSprache(text == "sprache:en"); return; }
            if (text.StartsWith("taste:", StringComparison.Ordinal)) { SetzeTaste(text.Substring(6)); return; }
            if (text.StartsWith("gamepad:", StringComparison.Ordinal)) { SetzeKombi(text.Substring(8)); return; }
            if (text.StartsWith("zeiger:", StringComparison.Ordinal)) { SpringeZu(text.Substring(7)); return; }
            if (text == "pob:oeffnen") { OeffnePob(); return; }
            if (text == "pob:da" || text == "pob:hin") { KommNachPob(text == "pob:da"); return; }
            if (text == "pad:leer") { teiler.Panel2Collapsed = true; return; }
            if (Array.Exists(HANDEL, s => text.StartsWith("angebote:" + s, StringComparison.Ordinal))) await ZeigeAngebote(text.Substring(9));
        };
        k.NavigationCompleted += (o, e) => { app.Visible = true; warte.Visible = false; };
        var pause = new Pause();
        k.ProcessFailed += (o, e) =>
        {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && pause.Vorbei()) { k.Reload(); return; }
            if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited && e.ProcessFailedKind != CoreWebView2ProcessFailedKind.BrowserProcessExited) return; // den Rest behebt WebView2 selbst
            app.Visible = handelBereit = false; teiler.Panel2Collapsed = true;
            warte.Text = T("Die Anzeige ist ausgefallen. Bitte schließ die App und öffne sie neu.", "The display has crashed. Please close the app and open it again."); warte.Visible = true;
        };
        k.Navigate(adresse + "/");
    }

    /// <summary>
    /// Kommt man aus der App oder dem Spiel zurück, holt sich das Suchfeld der Handelsseite den Fokus und die Seite springt nach oben.
    /// Der Klick auf „Zum Versteck reisen“ trifft dann etwas anderes. Darum lässt das Feld los, solange man woanders ist. Mehr macht das Skript nicht.
    /// </summary>
    const string RUHE = "if(top===self&&location.pathname.startsWith('/trade')){const los=()=>{const a=document.activeElement;if(!document.hasFocus()&&a&&a!==document.body)a.blur()};addEventListener('blur',los);addEventListener('mousemove',los,{capture:true,passive:true})}";

    async Task ZeigeAngebote(string ziel)
    {
        if (teiler.Panel2Collapsed) { teiler.Panel2Collapsed = false; Teile(); }
        try
        {
            if (!handelBereit)
            {
                await handel.EnsureCoreWebView2Async(umgebung);
                var k = handel.CoreWebView2;
                k.Settings.IsWebMessageEnabled = false;
                k.Settings.AreHostObjectsAllowed = false;
                k.SourceChanged += (o, e) => ZeigeOrt();
                await k.AddScriptToExecuteOnDocumentCreatedAsync(RUHE);
                var pause = new Pause();
                k.ProcessFailed += (o, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && pause.Vorbei()) k.Reload(); };
                handelBereit = true;
            }
            handel.CoreWebView2.Navigate(ziel);
        }
        catch (Exception) { teiler.Panel2Collapsed = true; ImBrowser(ziel); } // lässt sich die Seite hier nicht zeigen, dann eben im Browser
    }

    /// <summary>Zeigt, auf welcher Seite man gerade ist; wichtig beim Anmelden.</summary>
    void ZeigeOrt()
    {
        Uri u;
        if (Uri.TryCreate(handel.CoreWebView2.Source, UriKind.Absolute, out u)) ort.Text = (u.Scheme == "https" ? "" : T("Nicht verschlüsselt: ", "Not encrypted: ")) + u.Host;
    }

    // ---------- Path of Building ----------
    // Das Programm nur öffnen, nach vorn holen und wieder schließen. Den gespeicherten Build liest der Dienst aus der Datei.
    const string POB = "Path of Building-PoE2";
    bool pobVonUns; // nur was die App geöffnet hat, schließt sie auch

    /// <summary>Wo das Installationsprogramm Path of Building hingelegt hat, sonst null.</summary>
    static string PobDatei()
    {
#if PROBE
        string probe = Path.Combine(Programm.Daten, POB + ".exe"); return File.Exists(probe) ? probe : null;
#else
        foreach (var wurzel in new[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
            foreach (var sicht in new[] { RegistryView.Registry64, RegistryView.Registry32 })
                try
                {
                    using (var basis = RegistryKey.OpenBaseKey(wurzel, sicht)) using (var alle = basis.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                        foreach (string name in alle == null ? new string[0] : alle.GetSubKeyNames())
                        {
                            if (!name.StartsWith("Path of Building", StringComparison.OrdinalIgnoreCase)) continue;
                            using (var k = alle.OpenSubKey(name))
                            {
                                string ordner = k == null ? null : k.GetValue("InstallLocation") as string;
                                if (string.IsNullOrEmpty(ordner)) continue;
                                string datei = Path.Combine(ordner.Trim('"', ' '), POB + ".exe");
                                if (File.Exists(datei)) return datei;
                            }
                        }
                }
                catch (System.Security.SecurityException) { } catch (UnauthorizedAccessException) { } catch (IOException) { } catch (ArgumentException) { }
        return null;
#endif
    }

    void OeffnePob()
    {
        foreach (var p in Process.GetProcessesByName(POB)) using (p)
        {
            if (p.MainWindowHandle == IntPtr.Zero) continue;
            if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
            SetForegroundWindow(p.MainWindowHandle);
            return;
        }
        string datei = PobDatei();
        if (datei == null) { Sende("pob:fehlt"); return; }
        try { using (Process.Start(new ProcessStartInfo(datei) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(datei) })) pobVonUns = true; }
        catch (System.ComponentModel.Win32Exception) { Sende("pob:fehlt"); }
    }

    /// <summary>Der Build ist gespeichert: Die App kommt nach vorn, aber nur wenn man gerade in Path of Building ist, nie über das Spiel.</summary>
    void KommNachPob(bool fertig)
    {
        if (VornIst(POB))
        {
            ablage = GetClipboardSequenceNumber(); // hier geht es um den Build, nicht um ein kopiertes Item
            RufeApp();
        }
        if (!fertig || !pobVonUns) return;
        pobVonUns = false;
        foreach (var p in Process.GetProcessesByName(POB)) using (p) p.CloseMainWindow(); // wie ein Klick auf das X: Ungespeichertes fragt es vorher ab
    }

    // ---------- Gamepad ----------
    // Vorn: linker Stick = Zeiger, A = Klick, rechter Stick = Scrollen; Steuerkreuz, B, LB und RB erledigt die Seite (gamepad.js).
    // Im Hintergrund zählt nur die Kombination, die die App vor das Spiel holt.
    [StructLayout(LayoutKind.Sequential)] struct PadLage { public uint Nummer; public ushort Knoepfe; public byte LT, RT; public short LX, LY, RX, RY; }
#if PROBE
    static void keybd_event(byte t, byte scan, uint art, UIntPtr e) { Programm.Merke("Taste " + t + " " + art); }
    static bool SpielVorn { get { return File.Exists(Path.Combine(Programm.Daten, "spielvorn.txt")); } }
    static bool VornIst(string name) { return File.Exists(Path.Combine(Programm.Daten, "pobvorn.txt")); }
    static int XInputGetState(int nr, out PadLage l)
    {
        l = new PadLage();
        try { var t = File.ReadAllText(Path.Combine(Programm.Daten, "pad.txt")).Split(';'); l.Knoepfe = ushort.Parse(t[0]); l.LX = short.Parse(t[1]); l.LY = short.Parse(t[2]); l.RY = short.Parse(t[3]); return nr; }
        catch (Exception) { return 1167; }
    }
    static Point probeOrt = new Point(-5000, 0);
    static void mouse_event(uint art, int x, int y, int wert, UIntPtr e) { Programm.Merke("Maus " + art + " " + wert); }
    static Point Zeiger { get { return probeOrt; } set { probeOrt = value; Programm.Merke("Zeiger " + value.X + "," + value.Y); } }
    bool IstVorn { get { return TopMost && WindowState != FormWindowState.Minimized; } }
#else
    [DllImport("user32.dll")] static extern void keybd_event(byte t, byte scan, uint art, UIntPtr e);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr f, out int nr);
    static bool SpielVorn { get { return VornIst("PathOfExile"); } }
    static bool VornIst(string name)
    {
        int nr;
        GetWindowThreadProcessId(GetForegroundWindow(), out nr);
        try { using (var p = Process.GetProcessById(nr)) return p.ProcessName.StartsWith(name, StringComparison.OrdinalIgnoreCase); }
        catch (ArgumentException) { return false; } catch (InvalidOperationException) { return false; }
    }
    [DllImport("xinput1_4.dll")] static extern int XInputGetState(int nr, out PadLage l);
    [DllImport("user32.dll")] static extern void mouse_event(uint art, int x, int y, int wert, UIntPtr e);
    static Point Zeiger { get { return Cursor.Position; } set { Cursor.Position = value; } }
    bool IstVorn { get { return GetForegroundWindow() == Handle; } }
#endif
    const int HOCH = 1, RUNTER = 2, LINKS = 4, RECHTS = 8, START = 0x10, SELECT = 0x20, L3 = 0x40, R3 = 0x80, LB = 0x100, RB = 0x200, KNOPF_A = 0x1000, KNOPF_B = 0x2000;
    const uint RUF = 0x87; // F24, gibt es auf kaum einer Tastatur
    const byte STRG = 0x11, TASTE_C = 0x43;

    readonly System.Windows.Forms.Timer padUhr = new System.Windows.Forms.Timer();
    readonly Stopwatch padZeit = Stopwatch.StartNew();
    int pad = -1, padVorher, kombi = L3 | R3;
    double padGelesen, padGesucht = -9, wiederholen, restX, restY, restRad;
    bool rufFrei, padAn, padSperre, haelt;
    Point padOrt;

    void LiesPad()
    {
        double jetzt = padZeit.Elapsed.TotalSeconds, dt = Math.Min(0.05, jetzt - padGelesen);
        bool vorn = IstVorn;
        if (kombi == 0 || (!vorn && jetzt - padGelesen < 0.05)) return;
        padGelesen = jetzt;
        PadLage l;
        if (pad < 0)
        {
            if (jetzt - padGesucht < 2) return; // leere Anschlüsse abzufragen ist langsam
            padGesucht = jetzt;
            for (int i = 0; i < 4 && pad < 0; i++) if (XInputGetState(i, out l) == 0) pad = i;
            if (pad < 0) return;
        }
        if (XInputGetState(pad, out l) != 0) { pad = -1; padVorher = 0; LassLos(); return; }
        int k = l.Knoepfe, neu = k & ~padVorher;
        bool ruf = (k & kombi) == kombi && (padVorher & kombi) != kombi;
        padVorher = k;
        if (ruf)
        {
            LassLos(); padSperre = true; padAn = false;
            if (vorn) BlendeUm(); else RufeMitItem();
            return;
        }
        if (padSperre) { if (k != 0) return; padSperre = false; } // erst alles loslassen
        if (!vorn) { LassLos(); return; }
        Bediene(l, k, neu, jetzt, dt);
    }

    /// <summary>
    /// Das Gamepad hat kein Strg+C. Darum drückt die App es einmal, bevor sie nach vorn kommt, und zeigt dann das ausgewählte Item.
    /// Nur wenn das Spiel vorn ist: in anderen Programmen könnte Strg+C etwas anrichten.
    /// </summary>
    async void RufeMitItem()
    {
        if (SpielVorn)
        {
            uint vorher = GetClipboardSequenceNumber();
            keybd_event(STRG, 0x1D, 0, UIntPtr.Zero);
            keybd_event(TASTE_C, 0x2E, 0, UIntPtr.Zero); keybd_event(TASTE_C, 0x2E, 2, UIntPtr.Zero);
            await Task.Delay(15); // lässt man Strg sofort los, bekommt das Spiel das nicht immer mit
            keybd_event(STRG, 0x1D, 2, UIntPtr.Zero);
            for (int i = 0; i < 20 && GetClipboardSequenceNumber() == vorher; i++) await Task.Delay(15); // kein Item ausgewählt: nach 0,3 Sekunden geht es ohne weiter
        }
        RufeApp();
    }

    /// <summary>Windows lässt nur Programme nach vorn, die gerade eine Taste bekommen haben. Darum ruft sich die App selbst.</summary>
    void RufeApp()
    {
        if (!rufFrei) BlendeUm(); else { keybd_event((byte)RUF, 0, 0, UIntPtr.Zero); keybd_event((byte)RUF, 0, 2, UIntPtr.Zero); }
    }

    void Bediene(PadLage l, int k, int neu, double jetzt, double dt)
    {
        double x = Ausschlag(l.LX), y = -Ausschlag(l.LY), rad = Ausschlag(l.RY);
        if (x == 0 && y == 0 && rad == 0 && k == 0 && !haelt)
        {
            if (padAn && Zeiger != padOrt) { padAn = false; Sende("pad:aus"); } // jemand hat die Maus genommen
            return;
        }
        var feld = RectangleToScreen(ClientRectangle);
        if (!padAn)
        {
            padAn = true; Sende("pad:an");
            var mitte = app.RectangleToScreen(app.ClientRectangle);
            if (!feld.Contains(Zeiger)) Zeiger = new Point(mitte.Left + mitte.Width / 2, mitte.Top + mitte.Height / 3);
        }
        if (x != 0 || y != 0)
        {
            double tempo = feld.Height * 1.1 * dt;
            restX += x * tempo; restY += y * tempo;
            int dx = (int)restX, dy = (int)restY; restX -= dx; restY -= dy;
            var o = Zeiger;
            Zeiger = new Point(Math.Max(feld.Left, Math.Min(feld.Right - 1, o.X + dx)), Math.Max(feld.Top, Math.Min(feld.Bottom - 1, o.Y + dy)));
        }
        if (rad != 0) { restRad += rad * 1900 * dt; int n = (int)restRad; restRad -= n; if (n != 0) mouse_event(0x0800, 0, 0, n, UIntPtr.Zero); }
        bool rechts = !teiler.Panel2Collapsed && teiler.Panel2.RectangleToScreen(teiler.Panel2.ClientRectangle).Contains(Zeiger);
        if ((neu & KNOPF_A) != 0) { haelt = true; mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); }
        else if ((k & KNOPF_A) == 0) LassLos();
        if ((neu & KNOPF_B) != 0) { if (!rechts) Sende("pad:b"); else if (handelBereit && handel.CanGoBack) handel.GoBack(); else teiler.Panel2Collapsed = true; }
        if ((neu & LB) != 0) Sende("pad:lb");
        if ((neu & RB) != 0) Sende("pad:rb");
        int kreuz = k & (HOCH | RUNTER | LINKS | RECHTS);
        if (kreuz != 0 && ((neu & kreuz) != 0 || jetzt >= wiederholen))
        {
            wiederholen = jetzt + ((neu & kreuz) != 0 ? 0.38 : 0.13);
            string wohin = (kreuz & HOCH) != 0 ? "hoch" : (kreuz & RUNTER) != 0 ? "runter" : (kreuz & LINKS) != 0 ? "links" : "rechts";
            if (!rechts) Sende("pad:" + wohin);
            else if (wohin == "hoch" || wohin == "runter") mouse_event(0x0800, 0, 0, wohin == "hoch" ? 240 : -240, UIntPtr.Zero); // auf der Handelsseite nur scrollen
            else if (wohin == "links") Zeiger = Mitte(app);
        }
        padOrt = Zeiger;
    }

    static Point Mitte(Control c) { var r = c.RectangleToScreen(c.ClientRectangle); return new Point(r.Left + r.Width / 2, r.Top + r.Height / 2); }
    void LassLos() { if (haelt) { haelt = false; mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero); } }
    /// <summary>Ruhezone in der Mitte, kleine Ausschläge für genaues Zielen.</summary>
    static double Ausschlag(short wert) { double v = (Math.Abs((double)wert) - 8000) / 24767; return v <= 0 ? 0 : Math.Sign(wert) * Math.Min(1, v) * Math.Min(1, v); }

    void Sende(string text)
    {
#if PROBE
        Programm.Merke("an Seite " + text);
#endif
        if (app.Visible && app.CoreWebView2 != null) app.CoreWebView2.PostWebMessageAsString(text);
    }

    /// <summary>Die Seite sagt, welcher Knopf in Richtung des Steuerkreuzes liegt; "raus" heißt: rechts weiter zur Handelsseite.</summary>
    void SpringeZu(string ziel)
    {
        if (!padAn) return;
        int x, y; var t = ziel.Split(',');
        if (ziel == "raus") { if (!teiler.Panel2Collapsed) Zeiger = Mitte(handel); }
        else if (t.Length == 2 && int.TryParse(t[0], out x) && int.TryParse(t[1], out y)) Zeiger = app.PointToScreen(new Point(x, y));
        padOrt = Zeiger;
    }

    void SetzeKombi(string text)
    {
        if (text == "sticks" || text == "start" || text == "aus")
        {
            kombi = LiesKombi(text);
            try { File.WriteAllText(paddatei, text); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Sende("gamepad:" + (kombi == 0 ? "aus" : kombi == (L3 | R3) ? "sticks" : "start"));
        Sende("mitspiel:\"" + Application.ExecutablePath + "\" %command%");
    }

    static int LiesKombi(string text) { text = text.Trim(); return text == "aus" ? 0 : text == "start" ? SELECT | START : L3 | R3; }

    void Teile() { if (teiler.Width > 100) teiler.SplitterDistance = Math.Max(teiler.Panel1MinSize, Math.Min(teiler.Width - 100, (int)(teiler.Width * anteil))); }

    void LadeLage()
    {
        try
        {
            var t = File.ReadAllText(merkdatei).Split(';');
            var r = new Rectangle(int.Parse(t[0]), int.Parse(t[1]), int.Parse(t[2]), int.Parse(t[3]));
            double a = double.Parse(t[5], CultureInfo.InvariantCulture);
            if (a > 0.15 && a < 0.85) anteil = a;
            foreach (var s in Screen.AllScreens)
            {
                var sichtbar = Rectangle.Intersect(s.WorkingArea, r);
                if (sichtbar.Width < 200 || sichtbar.Height < 200) continue;
                StartPosition = FormStartPosition.Manual; Bounds = r;
                if (t[4] == "1") { voll = true; WindowState = FormWindowState.Maximized; }
                return;
            }
        }
        catch (IOException) { } catch (FormatException) { } catch (IndexOutOfRangeException) { } catch (OverflowException) { } catch (UnauthorizedAccessException) { }
    }

    void SpeichereLage()
    {
        var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        try { Directory.CreateDirectory(Programm.Daten); File.WriteAllText(merkdatei, string.Join(";", new[] { r.X.ToString(), r.Y.ToString(), r.Width.ToString(), r.Height.ToString(), voll ? "1" : "0", anteil.ToString("0.###", CultureInfo.InvariantCulture) })); }
        catch (IOException) { } catch (UnauthorizedAccessException) { }
    }
}
