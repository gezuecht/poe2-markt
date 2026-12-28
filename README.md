# PoE2-Markt

Eine Windows-App für Path of Exile 2: Ausrüstung finden, Build planen, wertvolle Beute erkennen.
Deutsch und Englisch, mit Maus oder Gamepad. **[English below](#english)**

### [⬇ Neueste Version herunterladen](../../releases/latest/download/PoE2-Markt-Installer.exe)

Windows 10 oder 11 (64 Bit), ohne Administratorrechte. Den Ordner kannst du im Installer aussuchen.

**Neue Version:** Die App sagt Bescheid, wenn es eine gibt. Herunterladen, die App schließen und den Installer starten.
Merkliste, Charaktere und Anmeldung bleiben erhalten. Welche Version du hast, steht unten in der App. Was neu ist, steht bei den [Versionen](../../releases).

![Suche](docs/bilder/de-suche.png)

- **Suche:** Sag, was du brauchst (Level, Budget, Art, Seltenheit, Eigenschaften). Passende Uniques erscheinen sofort mit üblichem Preis, alles andere öffnet sich auf der offiziellen Handelsseite.
- **Meine Klasse:** Fertigkeiten und Unterstützungsgemmen wählen, dazu passende Uniques, die besten Grundgegenstände und ein Levelplan.
- **Lootfilter:** Klasse und Menge wählen. Wertvolles sticht heraus, Schrott verschwindet. Grundlage ist der bewährte Filter von [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2), dazu kommen deine Klasse, dein Einkaufszettel und die Preise deiner Liga. Auf Wunsch einzeln einstellbar: Gemmen, Währung, Juwelen, Waffen, Größe, Töne und eigene Regeln.
- **Planer, Item-Prüfer, Merkliste, Tauschrechner** und ein Bereich zum Nachschlagen von Fertigkeiten, Runen und Begriffen.
- **Path of Building:** in Path of Building speichern oder einen Code oder Link von pobb.in einfügen, und dein Charakter steht mit Ausrüstung, Skills, Schaden pro Sekunde und Widerständen im Planer. Funde vergleicht die App dann mit dem, was du trägst.
- **Vor dem Spiel:** F4 oder beide Gamepad-Sticks holen die App nach vorn und wieder weg.
- **Preis-Check:** im Spiel Strg+C auf ein Item, dann F4, und die App zeigt, was es wert ist. Mit dem Gamepad reichen beide Sticks.

![Meine Klasse](docs/bilder/de-klasse.png)
![Lootfilter](docs/bilder/de-loot.png)

### Installieren

Windows warnt vielleicht, dass es das Programm nicht kennt, weil es nicht signiert ist. Hast du es von dieser Seite, klick auf
„Weitere Informationen“ und dann auf „Trotzdem ausführen“. Die „Intelligente App-Steuerung“ blockiert unsignierte Programme
ganz, dann läuft die App auf diesem PC nicht.

### Was die App tut und was nicht

- Sie läuft getrennt vom Spiel und ändert keine Spieldateien. Ans Spiel geht nur eine einzige Taste: Drückst du am Gamepad beide Sticks, drückt die App einmal Strg+C, damit das Spiel das ausgewählte Item kopiert. Der Lootfilter wird nur auf deinen Klick in deinen Dokumente-Ordner von Path of Exile 2 geschrieben.
- Die Handelsseite wird nur angezeigt. Die App liest dort nichts aus und klickt nichts an. Du meldest dich dort selbst an; die Anmeldung speichert der Browser-Baustein auf deinem PC im Ordner `daten`. Gib diesen Ordner nie weiter.
- Kein Konto, keine Nachverfolgung, keine Werbung. Merkliste, Suchen und Charaktere bleiben auf deinem PC.
- Sie lädt die Preise von dieser Projektseite (regelmäßig von poe.ninja geholt; sind sie älter als eine Stunde, direkt von dort), aber nur, während du sie benutzt, Bilder von poe.ninja, Börsenhistorie und Bilder von Grinding Gear Games und Spieldaten von RePoE. Fügst du einen Link von pobb.in ein, holt sie den Build von dort. Außerdem fragt sie GitHub, ob es eine neue Version der App oder des Filters von NeverSink gibt.

---

## English

A Windows app for Path of Exile 2 that helps you find gear, plan a build and spot valuable drops.
English and German, with mouse or gamepad.

### [⬇ Download the latest version](../../releases/latest/download/PoE2-Markt-Installer.exe)

Windows 10 or 11 (64-bit), no administrator rights needed. You can choose the folder in the installer. The app starts in German, click "EN" at the top right for English.

**Updating:** the app tells you when there is a new version. Download it, close the app and run the installer. Your watchlist, characters and sign-in are kept.

![Search](docs/bilder/en-suche.png)

- **Search:** say what you need (level, budget, type, rarity, properties). Matching uniques appear right away with their usual price, everything else opens on the official trade site.
- **My class:** pick skills and support gems for your class and get matching uniques, the best base items and a level plan.
- **Loot filter:** choose your class and how much you want to see. Valuable drops stand out, junk disappears. It builds on the proven filter by [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) and adds your class, your shopping list and the prices of your league. If you like, set gems, currency, jewels, weapons, size, sounds and your own rules one by one.
- **Planner, item check, watchlist, exchange calculator** and a place to look up skills, runes and terms.
- **Path of Building:** save in Path of Building, or paste a code or a pobb.in link, and your character appears in the planner with gear, skills, damage per second and resistances. The app then compares your finds with what you are wearing.
- **In front of the game:** F4 or both gamepad sticks bring the app up and hide it again.
- **Price check:** press Ctrl+C on an item in the game, then F4, and the app shows what it is worth. With a gamepad, pressing both sticks is enough.

![My class](docs/bilder/en-klasse.png)
![Loot filter](docs/bilder/en-loot.png)

### Installing

Windows may warn that it does not know the program, because it is not signed. If you downloaded it from this page, click "More
info", then "Run anyway". "Smart App Control" blocks unsigned programs completely; the app will then not run on that PC.

### What the app does and does not do

- It runs separately from the game and changes no game files. It sends the game a single key press only: when you press both sticks on the gamepad, the app presses Ctrl+C once so the game copies the selected item. The loot filter is only written to your Path of Exile 2 documents folder when you click the button.
- The trade site is only displayed. The app reads nothing there and clicks nothing. You sign in to the site yourself; that sign-in is stored by the browser component on your PC, in the `daten` folder. Never share that folder.
- No account, no tracking, no ads. Watchlist, searches and characters stay on your PC.
- It downloads prices from this project page (fetched regularly from poe.ninja; directly from there if older than an hour), but only while you are using it, images from poe.ninja, exchange history and images from Grinding Gear Games and game data from RePoE. If you paste a pobb.in link, it fetches the build from there. It also asks GitHub whether there is a new version of the app or of the filter by NeverSink.

---

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

Preise / Prices: [poe.ninja](https://poe.ninja) · Spieldaten / Game data: [RePoE](https://github.com/repoe-fork/repoe) · Lootfilter / Loot filter: based on [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) (MIT) · Börsenhistorie / Exchange history: Grinding Gear Games.
Path of Exile, its names and images belong to Grinding Gear Games. The code is under the [MIT license](LICENSE), third-party licenses are in [`lizenzen`](lizenzen) and [`fenster`](fenster).
Technisches / Technical notes (German): [docs/TECHNIK.md](docs/TECHNIK.md)
