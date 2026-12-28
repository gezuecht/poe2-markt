# Probiert den fertigen Installer aus: einrichten, starten, Preise von poe.ninja holen, Lootfilter schreiben. Läuft auf GitHub (.github/workflows/installer.yml).
$ErrorActionPreference = 'Stop'
$wurzel = Split-Path $PSScriptRoot
$ort = Join-Path ([IO.Path]::GetTempPath()) ('poe2-probe-' + [guid]::NewGuid().ToString('N')); $ziel = "$ort\app"
New-Item -ItemType Directory "$ort\links", "$ort\spiel" | Out-Null
$env:POE2_SETUP_ZIEL = $ziel; $env:POE2_SETUP_LINKS = "$ort\links"; $env:POE2_SETUP_SCHLUESSEL = 'Software\PoE2-Markt-Probe'
$env:POE2_MARKT_PORT = '8821'; $env:POE2_MARKT_DATEN = "$ort\daten"; $env:POE2_MARKT_SPIELORDNER = "$ort\spiel"
$seite = 'http://localhost:8821'
$version = (Get-Content "$wurzel\package.json" -Raw | ConvertFrom-Json).version
Add-Type -Namespace Win -Name Fenster -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr eltern, IntPtr nach, string klasse, string titel);
[DllImport("user32.dll")] public static extern IntPtr PostMessage(IntPtr f, uint was, IntPtr a, IntPtr b);
'@
function Warte([scriptblock]$bis, [string]$worauf, [int]$sekunden = 60) {
    for ($i = 0; $i -lt $sekunden * 2; $i++) { try { $r = & $bis; if ($r) { return $r } } catch { }; Start-Sleep -Milliseconds 500 }
    throw "Nicht geklappt: $worauf"
}
function Hole([string]$pfad) { Invoke-RestMethod "$seite$pfad" -TimeoutSec 60 }

# [NullString]: Ein einfaches $null käme als leerer Text an.
$p = Start-Process "$PSScriptRoot\PoE2-Markt-Installer.exe" -PassThru
$knopf = Warte { $p.Refresh(); if ($p.MainWindowHandle -ne 0) { $k = [Win.Fenster]::FindWindowEx($p.MainWindowHandle, [IntPtr]::Zero, [NullString]::Value, 'Install'); if ($k -ne [IntPtr]::Zero) { $k } } } 'Installer zeigt den Knopf "Install"'
[void][Win.Fenster]::PostMessage($knopf, 0xF5, [IntPtr]::Zero, [IntPtr]::Zero)
[void](Warte { [Win.Fenster]::FindWindowEx($p.MainWindowHandle, [IntPtr]::Zero, [NullString]::Value, 'Start PoE2-Markt') -ne [IntPtr]::Zero } 'Installer wird fertig')
Stop-Process $p
if ((Get-Content "$ziel\package.json" -Raw | ConvertFrom-Json).version -ne $version) { throw 'Falsche Version eingerichtet' }
"Installer: Version $version eingerichtet"

$app = Start-Process "$ziel\PoE2-Markt.exe" -PassThru -WorkingDirectory $ziel
[void](Warte { (Hole '/api/version').version -eq $version } 'Programm startet den Server')
Start-Sleep 3; $app.Refresh(); if ($app.HasExited) { throw 'Das Programmfenster ist gleich wieder zu' }
"Programm: laeuft, Fenster '$($app.MainWindowTitle)'"
[void]$app.CloseMainWindow(); if (-not $app.WaitForExit(15000)) { Stop-Process $app }
[void](Warte { try { [void](Hole '/api/version'); $false } catch { $true } } 'Server geht mit dem Fenster aus')

# Ohne Sammelstand muss die App die Preise selbst holen.
$env:POE2_MARKT_PREISE = 'http://127.0.0.1:9/preise'
$s = Start-Process "$ziel\node\node.exe" 'server.mjs' -PassThru -WorkingDirectory $ziel -WindowStyle Hidden
try {
    $liga = (Warte { Hole '/api/start' } 'Ligen von poe.ninja').ligen[0].id
    $k = Hole "/api/katalog?liga=$([uri]::EscapeDataString($liga))"
    if ($k.items.Count -lt 300 -or $k.fehler.Count) { throw "Preise unvollständig: $($k.items.Count), Fehler: $($k.fehler | ConvertTo-Json -Compress)" }
    "Preise: $($k.items.Count) direkt von poe.ninja, Liga $liga"
    $e = (Hole '/api/lootfilter').einstellungen; $e.strenge = 'aufgeraeumt'
    [void](Invoke-RestMethod "$seite/api/lootfilter" -Method Post -ContentType 'application/json' -Body (@{ liga = $liga; einstellungen = $e } | ConvertTo-Json -Depth 5) -TimeoutSec 60)
    $filter = Get-Item "$ort\spiel\PoE2-Markt.filter"
    "Lootfilter: $([math]::Round($filter.Length / 1KB)) KB geschrieben"
} finally { Stop-Process $s -ErrorAction SilentlyContinue }
Remove-Item 'HKCU:\Software\PoE2-Markt-Probe' -Recurse -ErrorAction SilentlyContinue
