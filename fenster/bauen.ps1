# Baut PoE2-Markt.exe mit dem C#-Compiler, den Windows mitbringt.
param([string]$Exe) # ohne Angabe: die eigene App
$hier = $PSScriptRoot; $wurzel = Split-Path $hier
$eigene = -not $Exe; if ($eigene) { $Exe = "$wurzel\PoE2-Markt.exe" }
Add-Type -AssemblyName System.Drawing
# Symbol: goldene Münze auf dunklem Grund
$b = New-Object Drawing.Bitmap 256, 256; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAlias'
$g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(122, 88, 34))), 6, 6, 244, 244)
$g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(222, 184, 104))), 18, 18, 220, 220)
$g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(34, 28, 20))), 36, 36, 184, 184)
$f = New-Object Drawing.StringFormat; $f.Alignment = 'Center'; $f.LineAlignment = 'Center'
$g.DrawString('P2', (New-Object Drawing.Font 'Georgia', 84, 'Bold', 'Pixel'), (New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(236, 206, 138))), (New-Object Drawing.RectangleF 0, 4, 256, 256), $f)
$m = New-Object IO.MemoryStream; $b.Save($m, 'Png'); $png = $m.ToArray(); $g.Dispose(); $b.Dispose()
$ico = New-Object IO.BinaryWriter ([IO.File]::Create("$hier\symbol.ico"))
$ico.Write([uint16]0); $ico.Write([uint16]1); $ico.Write([uint16]1); $ico.Write([byte[]](0, 0, 0, 0)); $ico.Write([uint16]1); $ico.Write([uint16]32); $ico.Write([uint32]$png.Length); $ico.Write([uint32]22); $ico.Write($png); $ico.Close()

# Läuft die App gerade, ist ihre Datei gesperrt: beiseitelegen, beim nächsten Bauen verschwindet sie.
Remove-Item "$hier\alt.exe" -ErrorAction SilentlyContinue
if ($eigene -and (Test-Path $Exe)) { Move-Item "$wurzel\PoE2-Markt.exe" "$hier\alt.exe" -Force }

& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ "/out:$Exe" "/win32icon:$hier\symbol.ico" "/win32manifest:$hier\Programm.manifest" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$hier\Microsoft.Web.WebView2.Core.dll" "/r:$hier\Microsoft.Web.WebView2.WinForms.dll" "$hier\Programm.cs"
exit $LASTEXITCODE
