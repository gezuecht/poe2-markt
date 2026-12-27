# Baut den Installer und die ZIP für andere PCs. "daten" (Merkliste, Anmeldung) kommt nie hinein.
$ErrorActionPreference = 'Stop'
$hier = $PSScriptRoot; $wurzel = Split-Path $hier; $fenster = "$wurzel\fenster"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$bau = Join-Path ([IO.Path]::GetTempPath()) ('poe2-paket-' + [guid]::NewGuid().ToString('N')); $app = "$bau\PoE2-Markt"
New-Item -ItemType Directory "$app\node", "$app\fenster" | Out-Null

& "$fenster\bauen.ps1" -Exe "$app\PoE2-Markt.exe"; if ($LASTEXITCODE) { throw 'PoE2-Markt.exe nicht gebaut' }
$setup = '/nologo', '/codepage:65001', '/target:winexe', '/platform:x64', '/optimize+', "/win32icon:$fenster\symbol.ico", "/win32manifest:$fenster\Programm.manifest", '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.IO.Compression.dll', '/r:System.Core.dll', '/r:Microsoft.CSharp.dll'
& $csc @setup "/out:$app\Entfernen.exe" "$fenster\Setup.cs"; if ($LASTEXITCODE) { throw 'Entfernen.exe nicht gebaut' }
Copy-Item "$wurzel\public", "$wurzel\lib", "$wurzel\lizenzen" $app -Recurse; Copy-Item "$wurzel\LICENSE" "$app\lizenzen\PoE2-Markt.txt"
Copy-Item "$wurzel\server.mjs", "$wurzel\package.json", "$wurzel\start.bat" $app
Copy-Item "$fenster\*" "$app\fenster" -Exclude '*.exe'
$node = (Get-Command node).Source; $lizenz = "$wurzel\lizenzen\Node.js-$(& $node --version).txt"
if (-not (Test-Path $lizenz)) { throw "Der Lizenztext zu dieser Node-Version fehlt. https://raw.githubusercontent.com/nodejs/node/$(& $node --version)/LICENSE speichern als $lizenz und die alte Fassung dort löschen." }
Copy-Item $node "$app\node\node.exe"
[IO.File]::WriteAllText("$app\LIES-MICH.txt", ([IO.File]::ReadAllText("$hier\LIES-MICH.txt") -replace "`r?`n", "`r`n").Replace('{NODE}', (& $node --version)), (New-Object Text.UTF8Encoding $true))

# Zweimal dieselben Dateien: fertig gepackt als ZIP, ungepackt für den Installer. Den packt LZMS als Ganzes deutlich kleiner.
$dateien = Get-ChildItem $app -Recurse -File
foreach ($art in 'Optimal', 'NoCompression') {
$zip = [IO.Compression.ZipFile]::Open("$bau\$art.zip", 'Create')
$dateien | ForEach-Object { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $_.FullName.Substring($bau.Length + 1).Replace('\', '/'), $art) }
$zip.Dispose()
}
Add-Type -Namespace Win -Name Packer -MemberDefinition @'
[DllImport("cabinet.dll", SetLastError = true)] static extern bool CreateCompressor(uint verfahren, IntPtr speicher, out IntPtr griff);
[DllImport("cabinet.dll", SetLastError = true)] static extern bool SetCompressorInformation(IntPtr griff, int art, ref uint wert, UIntPtr laenge);
[DllImport("cabinet.dll", SetLastError = true)] static extern bool Compress(IntPtr griff, byte[] von, UIntPtr vonLaenge, byte[] nach, UIntPtr nachLaenge, out UIntPtr laenge);
[DllImport("cabinet.dll")] static extern bool CloseCompressor(IntPtr griff);
public static byte[] Packe(byte[] von)
{
    IntPtr griff; UIntPtr laenge; uint block = 64 << 20; var nach = new byte[von.Length + (1 << 20)];
    if (!CreateCompressor(5, IntPtr.Zero, out griff)) throw new System.ComponentModel.Win32Exception();
    SetCompressorInformation(griff, 1, ref block, (UIntPtr)4u);
    bool ok = Compress(griff, von, (UIntPtr)(uint)von.Length, nach, (UIntPtr)(uint)nach.Length, out laenge);
    int fehler = Marshal.GetLastWin32Error(); CloseCompressor(griff);
    if (!ok) throw new System.ComponentModel.Win32Exception(fehler);
    Array.Resize(ref nach, (int)laenge.ToUInt32()); return nach;
}
'@
[IO.File]::WriteAllBytes("$bau\paket.lzms", [Win.Packer]::Packe([IO.File]::ReadAllBytes("$bau\NoCompression.zip")))
& $csc @setup "/out:$hier\PoE2-Markt-Installer.exe" "/resource:$bau\paket.lzms,paket.lzms" "$fenster\Setup.cs"; if ($LASTEXITCODE) { throw 'Installer nicht gebaut' }
Copy-Item "$bau\Optimal.zip" "$hier\PoE2-Markt.zip" -Force
Remove-Item $bau -Recurse -Force
Get-ChildItem "$hier\PoE2-Markt-Installer.exe", "$hier\PoE2-Markt.zip" | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }, @{ n = 'SHA256'; e = { (Get-FileHash $_.FullName).Hash } } | Format-List
