# PoE2-Markt: Technisches

Lokale Markt-App für Path of Exile 2. Start per Doppelklick auf `PoE2-Markt.exe`: eigenes Fenster, links die
App, rechts bei „Angebote“ die offizielle Handelsseite. Fenster schließen beendet alles. Oben rechts schaltet DE | EN
die ganze App samt Handelsseite zwischen Deutsch und Englisch um.

**Über dem Spiel:** Solange die App offen ist, holt F4 sie vor das Spiel, nochmal F4 geht zurück ins Spiel. Dafür muss das
Spiel im Fenster-Vollbild laufen. Die Taste lässt sich in den Einstellungen (⚙) ändern oder abschalten. An das Spiel wird
dabei nichts geschickt.

**Gamepad (Xbox-Belegung):** Beide Sticks drücken (L3 + R3) holt die App vor das Spiel und wieder weg. Darin: linker Stick
bewegt den Zeiger, Steuerkreuz springt von Knopf zu Knopf, A klickt, B geht zurück, LB/RB wechseln den Bereich, der rechte
Stick scrollt. Bei Textfeldern erscheint eine Tastatur. Auf der Handelsseite gehen Zeiger, A, B und Scrollen.
Liegt das Spiel vorn, drückt die App bei der Kombination vorher einmal Strg+C und zeigt das ausgewählte Item im Item-Prüfer
(`RufeMitItem` in `fenster/Programm.cs`). In Truhe und Läden springt das Spiel dabei ins Suchfeld und kopiert nichts
(Stand Dezember 2026, siehe Kvan7/Exiled-Exchange-2, Meldung 1112).

**Zusammen mit dem Spiel starten:** ⚙ → „Mit dem Spiel starten …“ kopiert eine Zeile für die Startoptionen in Steam
(`"…\PoE2-Markt.exe" %command%`). Die App startet dann klein mit und geht mit dem Spiel wieder zu, wenn sie klein ist.

Ersatzweise startet `start.bat` die App im Browser unter http://localhost:8820 (das schwarze Fenster dabei offen lassen).

- **Suche:** eigenes Level, Höchstpreis (beliebige oder eine bestimmte Währung), Name, Art, Seltenheit, Eigenschaften (deutsch oder englisch). Passende Uniques
  listet die App selbst mit üblichem Preis auf und siebt sie auch nach DPS, Rüstung usw. (Spannen der angebotenen Exemplare laut poe.ninja). Einzelne Angebote öffnen sich auf der Handelsseite rechts
  neben der App: Sofortkauf (Standard), persönliches Treffen oder beides. Uniques ohne bekannten deutschen Namen werden dort über Grundgegenstand und Seltenheit gesucht.
  Suchen lassen sich speichern.
- **Meine Klasse:** Build nachbauen: Skills aus der Galerie in die Fassungen klicken, dazu Unterstützungsgemmen nach
  Gemmenstufe. Ausrüstung passend zu allen Skills im Build, auch einzeln nach Helm, Handschuhen usw. (Vergleich nach Schlagwörtern, keine Schadensrechnung),
  beste Grundgegenstände, Levelplan und Aufstiegsklassen.
- **Planer:** Charaktere mit Ausrüstung je Platz, Fertigkeiten und Notiz; zeigt, was die fehlenden Uniques zusammen
  kosten, und schlägt für ein Budget Uniques für leere Plätze vor. „Aus Path of Building holen“ liest einen Build-Code (oder
  einen Link von pobb.in) ein: Klasse, Level, Skills mit Unterstützungsgemmen, Ausrüstung und die dort berechneten Werte
  (Schaden pro Sekunde, Leben, Widerstände). Eigene Teile gelten als vorhanden und dienen beim Item-Prüfen als Vergleich, „Besseres suchen“ sucht
  mit ihren Werten als Untergrenze. Beim Nachbauen kommen sie mit 80 % der Werte auf den Einkaufszettel. Selbst rechnet die App keinen Schaden aus.
- **Item prüfen:** im Spiel Strg+C auf ein Item, dann F4 (oder in der App Strg+V). Zeigt bei Uniques, Währung, Runen und
  Gemmen den üblichen Preis, bei anderen, wie gut die Werte im möglichen Bereich liegen, und sucht ähnliche Angebote. Das
  Programmfenster sieht beim Druck auf F4 nach, ob seit dem letzten Mal ein Item kopiert wurde; anderes bleibt unbeachtet.
- **Lootfilter:** Übersicht in vier Fächern (fällt auf, normal, klein, versteckt) oder Beispielbild am Boden, dann Klasse und Menge wählen. Hinter
  „Mehr einstellen“ stehen elf Arten von Beute (jede automatisch, ganz oder nur das Gute), Waffen, Größe, Strahlen, Töne, Wertgrenze und eigene Regeln. „Ins Spiel übernehmen“ schreibt `PoE2-Markt.filter` nach `Dokumente\My Games\Path of Exile 2`, bewertet
  nach den aktuellen Preisen der Liga; Uniques vom Einkaufszettel und die Merkliste fallen violett auf. Danach im Spiel
  den Filter einmal in den Optionen wählen und nach Änderungen dort neu laden (der Chat-Befehl `/itemfilter PoE2-Markt` lud ihn im Spiel nicht).
- **Nachschlagen:** Fertigkeiten, Gemmen, Uniques, Runen, Währung, Begriffe, Grundgegenstände und welche Eigenschaften
  auf einem Gegenstand möglich sind.
- **Preise:** übliche Preise für Währung, Material und Uniques.
- **Merkliste:** Wunschpreise; erreichte werden grün markiert, solange die App offen ist.
- **Tauschrechner:** direkter Tausch gegen Umweg über Divine, Chaos oder Exalted.

Geht der Dienst im Hintergrund aus, startet ihn das Fenster neu, höchstens einmal je Minute; die Seite wartet so lange. Stürzt die Anzeige ab,
lädt sie einmal neu, danach steht im Fenster, dass man die App neu öffnen soll.

## Datenquellen

| Quelle | Wofür | Auffrischung |
|---|---|---|
| poe.ninja (`/docs/api`), siehe „Preise und Versionshinweis“ | Preise, Uniques mit Level und Eigenschaften | bei Benutzung höchstens alle 20 Minuten geprüft, dort etwa stündlich neu |
| GGG Currency Exchange (`/developer/docs/reference`) | Kurse für den Tauschrechner | jede abgeschlossene Stunde einmal |
| RePoE | deutsche Namen und Texte, Eigenschaften, Klassen, Fertigkeiten, Runen, Begriffe, Grundgegenstände und Bilder | wöchentlich |

Deutsche Eigenschaften entstehen aus den Satzvorlagen des Spiels (`lib/stats.mjs`, `lib/texte.mjs`), samt eigener Vorlagen für Tafeln und Relikte
und der Namensliste für Sätze wie „zur Stufe aller … Fertigkeiten“. Was dort nicht belegt ist, bleibt englisch.
Feste Zahlen im Satz („pro 10 Geschick“) müssen genau stimmen; nennt der deutsche Satz der Spieldaten eine andere Zahl als der
englische, ist er veraltet und der Text bleibt ebenfalls englisch.

Die interne Handels-API von GGG wird bewusst nicht benutzt, sie ist für andere Apps nicht freigegeben.
Einzelangebote öffnet die App per Link auf der offiziellen Handelsseite. Auch die Build-Daten von poe.ninja sind für
andere Apps gesperrt, deshalb nur ein Link dorthin.
Builds liest die App aus dem Code, den Path of Building ausgibt (`public/pob.js`: zlib, dann XML). Selbst laden darf sie nur von pobb.in, dort ist der
Abruf für andere Programme [ausdrücklich vorgesehen](https://github.com/Dav1dde/pasteofexile#public-api); poe.ninja und Maxroll erlauben das nicht.
Die Charakter-Schnittstelle von GGG liefert keinen Schaden und nimmt derzeit keine neuen Programme an. Der Aufbau kopierter Items (deutsch und englisch) ist nach der
Vorlage von Exiled Exchange 2 (MIT-Lizenz) umgesetzt.

## Neue Version herausgeben

1. `version` in `package.json` erhöhen, Tests laufen lassen (`npm test`).
2. Auf den Hauptzweig hochladen. GitHub baut dann den Installer auf einem Windows-Rechner, probiert ihn aus (`weitergabe/probe.ps1`)
   und legt unter Releases einen Entwurf mit Prüfsumme an (`.github/workflows/installer.yml`).
3. Im Entwurf aufschreiben, was neu ist, und ihn veröffentlichen. Erst dann sehen die Apps die neue Version.

Auf dem eigenen PC geht es auch: `weitergabe/packen.ps1` ausführen und den Installer selbst an das Release hängen.

Der Dateiname muss gleich bleiben, daran hängt der Download-Link der Projektseite.

## Preise und Versionshinweis

`homepage` in `package.json` ist die Adresse der Projektseite, daraus leitet `lib/projekt.mjs` alles Weitere ab:

- **Preise:** poe.ninja möchte, dass verbreitete Programme sie nicht von jedem PC einzeln abrufen. Deshalb holt `werkzeug/preise.mjs` sie
  stündlich auf GitHub (`.github/workflows/preise.yml`), und die Apps laden eine Datei je Liga von `https://<konto>.github.io/<projekt>/preise`.
  Was dort fehlt oder älter als eine Stunde ist, fragt die App bei poe.ninja selbst nach, höchstens 24 Anfragen je Liga.
  Neue Preise holt sie nur bei Benutzung (`beiBenutzung` in `public/dom.js`), nicht wenn sie bloß offen ist.
- **Neue Version:** Die App fragt höchstens alle 6 Stunden `/releases/latest`, ob es eine höhere Versionsnummer gibt.

Ist `homepage` leer, holt die App die Preise immer direkt und sucht nicht nach neuen Versionen. GitHub schaltet den stündlichen Ablauf ab, wenn
im Projekt 60 Tage nichts passiert; unter Actions lässt er sich wieder einschalten.

## Aufbau

Das Programmfenster liegt als `fenster/Programm.cs` bei und wird mit `fenster/bauen.ps1` gebaut (Compiler von Windows,
Anzeige über Microsoft WebView2). Es zeigt die Handelsseite nur an, liest dort nichts aus und klickt nichts an. Ein kleines Skript (`RUHE` in
`fenster/Programm.cs`) nimmt ihrem Suchfeld den Fokus, solange man woanders ist, sonst springt die Seite beim nächsten Klick nach oben.

**`daten/` nie weitergeben:** In `daten/browser` liegt die Anmeldung bei der Handelsseite.

Neue Texte der Oberfläche stehen im Code auf Deutsch in `T('…')`, die englische Fassung in `public/sprache.js`; ein Test
meldet fehlende Übersetzungen.

Grundlage des Lootfilters ist NeverSinks Filter für Path of Exile 2 (MIT). Mitgeliefert wird er als `lib/neversink.json`, neu erzeugt mit
`node werkzeug/neversink.mjs`; die App sieht höchstens einmal am Tag auf GitHub nach einer neueren Fassung und nimmt sie nur, wenn der
Aufbau stimmt (`lib/neversink.mjs`). Unsere vier Strengen entsprechen dort 0, 1, 3 und 4. Davor stehen Gold (nie ausblendbar), eigene Regeln,
Einkaufszettel und Preise; die Klasse färbt NeverSinks Regeln grün und räumt Fremdes weg. Preise heben nur hervor, sie verstecken nichts.

Die Filterregeln stehen in `public/lootregeln.js` (Aufbau nach https://www.pathofexile.com/item-filter/about). Unbekannte
Namen lehnt das Spiel mitsamt dem ganzen Filter ab, deshalb kommen nur Namen hinein, die in den Spieldaten stehen. Zum
Testen den Spielordner mit `POE2_MARKT_SPIELORDNER` umleiten. Einen fremden Filter gleichen Namens überschreibt die App nicht.

`daten/` enthält außerdem Zwischenspeicher, `merkliste.json`, `suchen.json`, `charaktere.json` und `lootfilter.json`. Tests: `npm test`.

**Weitergeben:** `weitergabe/packen.ps1` baut `PoE2-Markt-Installer.exe` (Quelle `fenster/Setup.cs`) und dieselbe App als
`PoE2-Markt.zip`. Der Installer schlägt `%LOCALAPPDATA%\Programs\PoE2-Markt` vor, über „Ändern“ geht jeder andere beschreibbare
Ordner. Den gewählten merkt sich Windows (`InstallLocation`), dort aktualisiert der nächste Installer die vorhandene Fassung. Der Ordner `daten` (Merkliste, Charaktere, Anmeldung) kommt nie ins Paket.
