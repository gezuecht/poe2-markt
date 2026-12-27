// Lootfilter als reine Daten: Einstellungen, Regeln, Text für das Spiel. Dieselben Regeln färben die Vorschau in der App.
// Bedingungen und Aktionen: https://www.pathofexile.com/item-filter/about
import { T } from './sprache.js';

export const DATEINAME = 'PoE2-Markt.filter';
export const MARKE = '# PoE2-Markt Lootfilter';

/** Klasse in den Spieldaten -> Name im Filter. Ein Name, den das Spiel nicht kennt, macht den ganzen Filter ungültig, deshalb nur geprüfte. */
export const KLASSE = {
  'Body Armour': 'Body Armours', Boots: 'Boots', Gloves: 'Gloves', Helmet: 'Helmets',
  Buckler: 'Bucklers', CrestShield: 'Crest Shields', Targe: 'Targes', TowerShield: 'Tower Shields', Focus: 'Foci', Quiver: 'Quivers',
  Bow: 'Bows', Crossbow: 'Crossbows', Spear: 'Spears', Warstaff: 'Quarterstaves', Staff: 'Staves', Wand: 'Wands', Sceptre: 'Sceptres', Talisman: 'Talismans',
  'One Hand Mace': 'One Hand Maces', 'Two Hand Mace': 'Two Hand Maces', 'One Hand Sword': 'One Hand Swords', 'Two Hand Sword': 'Two Hand Swords', Dagger: 'Daggers', TrapTool: 'Traps',
  Ring: 'Rings', Amulet: 'Amulets', Belt: 'Belts',
};
export const KOERPER = ['Body Armours', 'Boots', 'Gloves', 'Helmets'];
const SCHMUCK = ['Rings', 'Amulets', 'Belts'];
/** Was man in den Händen trägt: Waffen, Schilde, Fokus, Köcher. */
export const HAENDE = Object.values(KLASSE).filter((k) => !KOERPER.includes(k) && !SCHMUCK.includes(k));
export const AUSRUESTUNG = Object.values(KLASSE);
const ZWEIHAND = ['Bows', 'Crossbows', 'Quarterstaves', 'Staves', 'Talismans', 'Two Hand Maces', 'Two Hand Swords', 'Traps', 'Body Armours'];
const REST = ['Stackable Currency', 'Augment', 'Omen', 'Skill Gems', 'Support Gems', 'Map Fragments', 'Pinnacle Keys', 'Vault Keys', 'Tablet', 'Incubators', 'Wombgifts'];
const SCHUTZ = { str: 'BaseArmour', dex: 'BaseEvasion', int: 'BaseEnergyShield' };
const NUR_AUFGEWERTET = /^Rune(forged|mastered) /; // solche Grundgegenstände entstehen erst durch Aufwerten
/** Fläschchen: Name im Spiel und das Gebietslevel, ab dem sie fallen. */
const FLAESCHCHEN = [['Lesser', 1], ['Medium', 4], ['Greater', 10], ['Grand', 16], ['Giant', 23], ['Colossal', 30], ['Gargantuan', 40], ['Transcendent', 50], ['Ultimate', 60]];

export const STRENGEN = [
  ['alles', T('Alles'), T('Nichts verschwindet, Gutes sticht heraus.')],
  ['entspannt', T('Entspannt'), T('Der gröbste Kram ist weg. Gut für die Kampagne.')],
  ['aufgeraeumt', T('Aufgeräumt'), T('Fremde Ausrüstung wird klein oder verschwindet.')],
  ['streng', T('Streng'), T('Nur noch, was sich wirklich lohnt. Für Karten.')],
];
/** Jede Art von Beute lässt sich einzeln umstellen: automatisch nach der Strenge oder eine dieser beiden Möglichkeiten. */
export const ARTEN = [
  ['waehrung', T('Währung'), ['alles', 'gutes']], ['gemme', T('Gemmen'), ['alles', 'gutes']], ['rune', T('Runen und Kerne'), ['alles', 'gutes']], ['omen', T('Omen'), ['alles', 'gutes']],
  ['unique', T('Einzigartiges'), ['alles', 'gutes']], ['juwel', T('Juwelen'), ['alles', 'gutes']], ['wegstein', T('Wegsteine und Tafeln'), ['alles', 'gutes']], ['phiole', T('Fläschchen und Phiolen'), ['alles', 'nichts']],
  ['selten', T('Seltene Ausrüstung'), ['alles', 'passend']], ['magisch', T('Magische Ausrüstung'), ['alles', 'nichts']], ['einfach', T('Einfache Ausrüstung'), ['alles', 'nichts']], ['gold', T('Gold'), ['alles', 'nichts']],
];
export const WAHL = { auto: T('Automatisch'), alles: T('Alles zeigen'), gutes: T('Nur Gutes'), passend: T('Nur Passendes'), nichts: T('Nichts zeigen') };
const GERING = ['normal', 'klein']; // fällt bei "Nur Gutes" weg
export const TOENE = [['aus', T('Aus'), 0], ['leise', T('Leise'), 80], ['normal', T('Normal'), 160], ['laut', T('Laut'), 300]];
export const GROESSEN = [['klein', T('Klein'), 0.85], ['normal', T('Normal'), 1], ['gross', T('Groß'), 1.2]];

/** So sieht ein Schild am Boden aus. "text: null" nimmt die Farbe der Art. "karte" ist Größe (0 groß), Farbe, Form. */
export const STILE = {
  jackpot: { name: T('Sehr wertvoll'), groesse: 45, text: [140, 15, 0], rand: [235, 45, 15], grund: [255, 238, 200, 255], strahl: 'Red', karte: [0, 'Red', 'Star'], ton: 6 },
  liste: { name: T('Von deiner Liste'), groesse: 45, text: [250, 225, 255], rand: [225, 120, 255], grund: [88, 18, 118, 255], strahl: 'Purple', karte: [0, 'Purple', 'Star'], ton: 3 },
  wertvoll: { name: T('Wertvoll'), groesse: 42, text: [255, 255, 255], rand: [255, 205, 95], grund: [165, 85, 10, 255], strahl: 'Orange', karte: [0, 'Orange', 'Diamond'], ton: 1 },
  gut: { name: T('Gut'), groesse: 38, text: null, rand: null, grund: [52, 38, 14, 250], strahl: 'Yellow Temp', karte: [1, 'Yellow', 'Circle'], ton: 2 },
  fuerdich: { name: T('Passt zu dir'), groesse: 36, text: null, rand: [95, 205, 120], grund: [16, 48, 24, 245] },
  quest: { name: T('Quest'), groesse: 40, text: [120, 240, 105], rand: [120, 240, 105], grund: [12, 40, 10, 250], strahl: 'Green', karte: [0, 'Green', 'Pentagon'], ton: 2 },
  normal: { name: T('Normal'), groesse: 32, text: null, rand: [84, 75, 60], grund: [20, 18, 15, 225] },
  klein: { name: T('Klein'), groesse: 23, text: null, rand: [50, 45, 37], grund: [20, 18, 15, 150], blass: 190 },
  weg: { name: T('Versteckt') },
};
/** Diese Aussehen stehen für eigene Regeln zur Wahl. */
export const WAHLSTILE = ['jackpot', 'wertvoll', 'gut', 'normal', 'klein', 'weg'];

/** Textfarbe nach Art des Gegenstands. */
export const FARBEN = {
  waehrung: [255, 214, 130], rune: [150, 222, 205], omen: [205, 165, 255], gemme: [70, 225, 235], gold: [240, 205, 90], wegstein: [235, 232, 220], phiole: [240, 150, 150],
  Normal: [214, 211, 204], Magic: [150, 150, 255], Rare: [245, 230, 110], Unique: [235, 150, 80], quest: [120, 240, 105],
};
const FARBE_AUS = { Runes: 'rune', SoulCores: 'rune', Idols: 'rune', Abyss: 'rune', Ritual: 'omen', LineageSupportGems: 'gemme', PrecursorTablets: 'wegstein', Fragments: 'wegstein' };

/** Ab welchem Preis (in Göttlichen Sphären) welches Aussehen? Gerechnet wird in Göttlichen, weil deren Wert im Lauf einer Liga am stabilsten bleibt. */
export const AB = { frueh: 0.03, normal: 0.1, spaet: 0.3 }; // ab hier "Wertvoll", ab dem Zehnfachen "Sehr wertvoll"
export const grenzen = (ab = 'normal') => [['jackpot', AB[ab] * 10], ['wertvoll', AB[ab]], ['gut', 0.015], ['normal', 0.002], ['klein', 0]];
const STUFEN = grenzen().map(([stil]) => stil);
const WEG_UNTER = { alles: 0, entspannt: 0, aufgeraeumt: 0.0005, streng: 0.002 };
export const wegUnter = (strenge) => WEG_UNTER[strenge];
export const stilFuer = (preis, strenge, ab) => (preis < WEG_UNTER[strenge] ? 'weg' : grenzen(ab).find(([, von]) => preis >= von)[0]);

export const leereEinstellungen = () => ({ strenge: 'entspannt', klasse: null, haende: [], schutz: [], arten: {}, ab: 'normal', groesse: 'normal', strahlen: true, karte: true, ton: 'normal', eigene: {} });

const SCHLUESSEL = /^(|Normal|Magic|Rare|Unique):[^"\r\n\t]{1,100}$/;
/** Prüft die Einstellungen und gibt eine saubere Kopie zurück. */
export function pruefeEinstellungen(e) {
  const eines = (v, erlaubt) => { if (!erlaubt.includes(v)) throw new Error(T('Ungültige Einstellung im Lootfilter')); return v; };
  const liste = (l, erlaubt) => { if (!Array.isArray(l)) throw new Error(T('Ungültige Einstellung im Lootfilter')); return [...new Set(l.map((x) => eines(x, erlaubt)))]; };
  if (!e || typeof e !== 'object') throw new Error(T('Ungültige Einstellung im Lootfilter'));
  e = { ...leereEinstellungen(), ...e }; // ältere Fassungen kannten noch nicht alles
  const eigene = Object.entries(e.eigene ?? {});
  if (eigene.length > 300) throw new Error(T('Höchstens 300 eigene Regeln sind möglich.'));
  return {
    strenge: eines(e.strenge, STRENGEN.map(([id]) => id)), klasse: typeof e.klasse === 'string' && /^\w{1,30}$/.test(e.klasse) ? e.klasse : null,
    haende: liste(e.haende, HAENDE), schutz: liste(e.schutz, Object.keys(SCHUTZ)),
    arten: Object.fromEntries(Object.entries(e.arten ?? {}).map(([art, w]) => [art, eines(w, ARTEN.find(([id]) => id === art)?.[2] ?? [])])),
    ab: eines(e.ab, Object.keys(AB)), groesse: eines(e.groesse, GROESSEN.map(([id]) => id)), strahlen: eines(e.strahlen, [true, false]), karte: eines(e.karte, [true, false]), ton: eines(e.ton, TOENE.map(([id]) => id)),
    eigene: Object.fromEntries(eigene.map(([k, stil]) => { if (!SCHLUESSEL.test(k)) throw new Error(T('Ungültige Einstellung im Lootfilter')); return [k, eines(stil, WAHLSTILE)]; })),
  };
}

/** Fehlende Uniques aus dem Planer und Gemerktes dieser Liga: [{ name, unique }]. */
export function wunschliste(charaktere, merkliste, liga, items) {
  const l = [];
  for (const c of charaktere) for (const p of Object.values(c.plaetze)) if (!p.da && p.maske.gegenstand?.name) l.push({ name: p.maske.gegenstand.typ, unique: true });
  for (const m of merkliste) {
    const i = m.liga === liga && items.find((x) => x.key === m.key);
    if (i) l.push({ name: i.basis ?? i.name, unique: Boolean(i.basis) });
  }
  return l.map((w) => ({ ...w, name: w.name.replace(NUR_AUFGEWERTET, '') }));
}

/** Bedingungen für einen einzelnen Gegenstand. Schlüssel: "Rare:Bone Raiment", bei stapelbaren Sachen ohne Seltenheit ":Exalted Orb". */
export function einzelnes(schluessel) {
  const [, seltenheit, name] = /^(\w*):(.*)$/.exec(schluessel);
  const gemme = /^(Uncut (?:Skill|Spirit) Gem) \(Level (\d+)\)$/.exec(name);
  if (gemme) return [['BaseType', '', [gemme[1]]], ['GemLevel', '=', Number(gemme[2])]];
  const stein = /^Waystone \(Tier (\d+)\)$/.exec(name);
  if (stein) return [['Class', '==', ['Waystones']], ['WaystoneTier', '=', Number(stein[1])]];
  return [['BaseType', '==', [name]], ...(seltenheit ? [['Rarity', '', [seltenheit]]] : [])];
}
const basisAus = (schluessel) => einzelnes(schluessel).find(([k]) => k === 'BaseType')?.[2][0];

/** Preise je Gemmenstufe zu Bereichen mit gleichem Aussehen zusammenfassen: [[von, bis, stil]]. Billige werden klein, verschwinden aber nie von selbst. */
export function gemmenbereiche(items, art, strenge, ab) {
  const stilZu = (preis) => { const s = stilFuer(preis, strenge, ab); return s === 'weg' ? 'klein' : s; };
  const stufen = items.flatMap((i) => { const m = /^Uncut (\w+) Gem \(Level (\d+)\)$/.exec(i.name); return m?.[1] === art ? [[Number(m[2]), stilZu(i.preis)]] : []; }).sort((a, b) => a[0] - b[0]);
  const l = [];
  for (const [n, stil] of stufen) { const letzte = l.at(-1); if (letzte && letzte[2] === stil && letzte[1] === n - 1) letzte[1] = n; else l.push([n, n, stil]); }
  return l;
}

/** Welches Aussehen bekommt ein Unique? Das Spiel verrät nur den Grundgegenstand; teilen sich mehrere Uniques einen, zählt das teuerste mit Abschlag. */
export function uniqueStile(items, strenge, ab) {
  const jeBasis = new Map();
  for (const i of items) {
    if (!i.basis || NUR_AUFGEWERTET.test(i.basis)) continue;
    const m = jeBasis.get(i.basis) ?? new Map();
    const da = m.get(i.name);
    if (!da || (da.verderbt && !i.verderbt) || (da.verderbt === i.verderbt && i.preis > da.preis)) m.set(i.name, i); // unverdorben zählt vor verderbt
    jeBasis.set(i.basis, m);
  }
  return new Map([...jeBasis].map(([basis, m]) => {
    const nr = [...m.values()].map((i) => STUFEN.indexOf(stilFuer(i.preis, 'alles', ab)));
    const beste = Math.min(...nr);
    const stil = STUFEN[Math.max(...nr) > beste ? Math.min(beste + 1, 3) : beste];
    return [basis, stil === 'klein' ? { alles: 'normal', entspannt: 'normal', aufgeraeumt: 'klein', streng: 'weg' }[strenge] : stil];
  }));
}

const FRUEH = ['AreaLevel', '<=', 12];
const KAMPAGNE = ['AreaLevel', '<=', 64];
const KARTEN = ['AreaLevel', '>=', 65];
const HOCHWERTIG = ['ItemLevel', '>=', 82];

/** Baut die Regeln, die erste passende gilt. "kennt" sagt, ob das Spiel einen Gegenstandsnamen kennt. */
export function baueRegeln({ einstellungen: e, items, wuensche = [], kennt = () => true }) {
  const regeln = [];
  const nr = STRENGEN.findIndex(([id]) => id === e.strenge);
  const wahl = (art) => e.arten[art] ?? 'auto';
  const strengeFuer = (art) => (wahl(art) === 'auto' ? e.strenge : 'alles');
  /** Aussehen fest oder je Strenge; was für die Art gewählt ist, geht vor. Ohne Aussehen gibt es keine Regel. */
  const waehle = (art, stil) => {
    const je = Array.isArray(stil) ? stil : Array(4).fill(stil);
    switch (wahl(art)) {
      case 'alles': return je[0] === 'klein' ? 'normal' : je[0];
      case 'gutes': return GERING.includes(je[0]) ? 'weg' : je[0];
      case 'passend': return je[0];
      case 'nichts': return je[nr] && 'weg';
      default: return je[nr];
    }
  };
  const regel = (art, stil, farbe, grund, ...bed) => {
    const s = waehle(art, stil);
    if (s) regeln.push({ stil: s, art, farbe, grund: s === 'weg' && wahl(art) !== 'auto' ? T('Hast du ausgeblendet') : grund, bed });
  };
  const gut = (n) => !/["\r\n]/.test(n) && kennt(n);
  const namen = (art, stil, farbe, grund, l, ...bed) => { // sehr lange Namenslisten auf mehrere Regeln verteilen
    const sauber = [...new Set(l)].filter(gut).sort();
    for (let i = 0; i < sauber.length; i += 60) regel(art, stil, farbe, grund, ['BaseType', '==', sauber.slice(i, i + 60)], ...bed);
  };

  // Geht allem vor, auch der Auswahl je Art
  regel(null, 'quest', 'quest', T('Gehört zu einer Quest'), ['Class', '==', ['Quest Items', 'Instance Local Items']]);
  for (const [k, stil] of Object.entries(e.eigene)) if (!basisAus(k) || gut(basisAus(k))) regel(null, stil, k.split(':')[0] || 'waehrung', T('Deine eigene Regel'), ...einzelnes(k));
  const LISTE = T('Steht auf deinem Einkaufszettel oder deiner Merkliste');
  namen(null, 'liste', 'Unique', LISTE, wuensche.filter((w) => w.unique).map((w) => w.name), ['Rarity', '', ['Unique']]);
  namen(null, 'liste', 'waehrung', LISTE, wuensche.filter((w) => !w.unique).map((w) => w.name));

  regel('gold', 'normal', 'gold', T('Viel Gold'), ['BaseType', '==', ['Gold']], ['StackSize', '>=', 1000]);
  regel('gold', ['klein', 'klein', 'klein', 'weg'], 'gold', T('Gold sammelst du im Vorbeilaufen ein'), ['BaseType', '==', ['Gold']]);

  // Uniques
  const UNIQUE = { jackpot: T('Einzigartig und sehr wertvoll'), wertvoll: T('Einzigartig und wertvoll'), gut: T('Einzigartig, bringt etwas ein'), normal: T('Einzigartig, meist günstig'), klein: T('Einzigartig, aber fast nichts wert') };
  const uniques = uniqueStile(items, strengeFuer('unique'), e.ab);
  for (const s of [...STUFEN, 'weg']) {
    const l = [...uniques].filter(([, x]) => x === s).map(([n]) => n);
    if (s === 'weg') namen('unique', 'klein', 'Unique', UNIQUE.klein, l, ['Rarity', '', ['Unique']], KAMPAGNE);
    namen('unique', s, 'Unique', UNIQUE[s] ?? UNIQUE.klein, l, ['Rarity', '', ['Unique']]);
  }
  regel('unique', 'gut', 'Unique', T('Einzigartig, Preis unbekannt'), ['Rarity', '', ['Unique']]);

  // Währung und Material nach Preis; Tafeln stehen je Seltenheit in der Liste, da zählt die günstigste
  const preise = new Map();
  for (const i of items) {
    if (i.basis || i.kategorie === 'UncutGems' || (i.art !== 'boerse' && i.kategorie !== 'PrecursorTablets')) continue;
    const da = preise.get(i.name);
    if (!da || i.preis < da.preis) preise.set(i.name, i);
  }
  const GRUND = { jackpot: T('Sehr wertvoll'), wertvoll: T('Wertvoll'), gut: T('Bringt etwas ein'), normal: T('Kleiner Wert, Mitnehmen lohnt'), klein: T('Fast nichts wert'), weg: T('Fast nichts wert') };
  const artVon = (i) => FARBE_AUS[i.kategorie] ?? 'waehrung';
  const stilVon = (i) => { const s = stilFuer(i.preis, strengeFuer(artVon(i)), e.ab); return s === 'weg' && artVon(i) === 'gemme' ? 'klein' : s; };
  for (const stil of [...STUFEN, 'weg']) {
    const jeArt = Map.groupBy([...preise.values()].filter((i) => stilVon(i) === stil), artVon);
    for (const [art, l] of jeArt) {
      const n = l.map((i) => i.name);
      if (stil === 'weg') namen(art, 'klein', art, GRUND.klein, n, KAMPAGNE); // in der Kampagne zählt jeder Splitter
      namen(art, stil, art, GRUND[stil], n);
    }
  }

  // Ungeschnittene Gemmen
  const LERNEN = T('Neue Fertigkeiten kann man in der Kampagne immer brauchen');
  for (const g of ['Skill', 'Spirit']) {
    const basis = ['BaseType', '', [`Uncut ${g} Gem`]];
    regel('gemme', 'gut', 'gemme', LERNEN, basis, KAMPAGNE);
    for (const [von, bis, stil] of gemmenbereiche(items, g, strengeFuer('gemme'), e.ab)) regel('gemme', stil, 'gemme', GRUND[stil], basis, ...(von === bis ? [['GemLevel', '=', von]] : [['GemLevel', '>=', von], ['GemLevel', '<=', bis]]));
  }
  regel(null, 'normal', 'gemme', LERNEN, ['BaseType', '', ['Uncut Support Gem']], KAMPAGNE);
  regel('gemme', 'normal', 'gemme', T('Ungeschnittene Gemme'), ['BaseType', '', ['Uncut Skill Gem', 'Uncut Spirit Gem', 'Uncut Support Gem']]);

  // Wegsteine: Stufe t öffnet ein Gebiet mit Level 64 + t
  const steine = ['Class', '==', ['Waystones']];
  for (let t = 16; t >= 1; t--) regel('wegstein', 'gut', 'wegstein', T('Wegstein, so hoch wie dein Gebiet oder höher'), steine, ['WaystoneTier', '>=', t], ['AreaLevel', '<=', 64 + t]);
  for (let t = 16; t >= 5; t--) regel('wegstein', 'normal', 'wegstein', T('Wegstein, etwas niedriger als dein Gebiet'), steine, ['WaystoneTier', '>=', t - 3], ['AreaLevel', '<=', 64 + t]);
  regel('wegstein', ['klein', 'klein', 'weg', 'weg'], 'wegstein', T('Wegstein, viel zu niedrig für dein Gebiet'), steine);

  regel(null, 'normal', 'waehrung', T('Kein Preis bekannt, bleibt deshalb sichtbar'), ['Class', '==', REST]);

  // Juwelen, Fläschchen, Phiolen
  const juwelen = ['Class', '==', ['Jewels']];
  regel('juwel', ['gut', 'gut', 'gut', 'normal'], 'Rare', T('Seltenes Juwel'), juwelen, ['Rarity', '', ['Rare']]);
  regel('juwel', 'normal', 'Normal', T('Juwel'), juwelen, ['Rarity', '', ['Normal']]);
  regel('juwel', ['normal', 'normal', 'klein', 'klein'], 'Magic', T('Magisches Juwel'), juwelen, KAMPAGNE);
  regel('juwel', ['normal', 'normal', 'klein', 'weg'], 'Magic', T('Magisches Juwel'), juwelen);
  FLAESCHCHEN.forEach(([name], i) => { const naechste = FLAESCHCHEN[i + 1]?.[1]; regel('phiole', 'normal', 'phiole', T('Das beste Fläschchen für dieses Gebiet'), ['BaseType', '==', [`${name} Life Flask`, `${name} Mana Flask`]], naechste ? ['AreaLevel', '<=', naechste + 3] : KAMPAGNE); });
  regel('phiole', ['klein', 'klein', 'weg', 'weg'], 'phiole', T('Fläschchen in Kartengebieten'), ['BaseType', '==', ['Ultimate Life Flask', 'Ultimate Mana Flask']]);
  regel('phiole', ['klein', 'weg', 'weg', 'weg'], 'phiole', T('Für dieses Gebiet gibt es schon bessere Fläschchen'), ['Class', '==', ['Life Flasks', 'Mana Flasks']]);
  regel('phiole', 'normal', 'phiole', T('Phiole'), ['Class', '==', ['Charms']], KAMPAGNE);
  regel('phiole', ['klein', 'klein', 'weg', 'weg'], 'phiole', T('Phiole'), ['Class', '==', ['Charms']]);

  // Ausrüstung
  const alle = ['Class', '==', AUSRUESTUNG];
  const besonders = T('Außergewöhnlich: mehr Fassungen oder Qualität als üblich');
  regel(null, 'gut', 'Rare', besonders, ['Class', '==', AUSRUESTUNG.filter((k) => ZWEIHAND.includes(k))], ['Sockets', '>=', 3]);
  regel(null, 'gut', 'Rare', besonders, ['Class', '==', AUSRUESTUNG.filter((k) => !ZWEIHAND.includes(k) && !SCHMUCK.includes(k) && k !== 'Quivers')], ['Sockets', '>=', 2]);
  regel(null, 'gut', 'Rare', besonders, alle, ['Quality', '>=', 21]);
  if (wahl('selten') !== 'passend') regel('selten', 'gut', 'Rare', T('Selten mit hoher Stufe, lohnt das Aufheben'), alle, ['Rarity', '', ['Rare']], ['UnidentifiedItemTier', '>=', 4], KARTEN);

  // Je Klasse: was man in der Hand trägt, passende Rüstung, Schmuck. Ohne Angaben passt alles.
  const schutz = e.schutz.length ? Object.keys(SCHUTZ).filter((a) => !e.schutz.includes(a)).map((a) => [SCHUTZ[a], '=', 0]) : [];
  const passend = [[['Class', '==', e.haende.length ? AUSRUESTUNG.filter((k) => e.haende.includes(k)) : HAENDE]], [['Class', '==', KOERPER], ...schutz], [['Class', '==', SCHMUCK]]];
  const ART = { Rare: 'selten', Magic: 'magisch', Normal: 'einfach' };
  const teile = [ // Seltenheit, Gebiet, passt zu dir?, Grund, Aussehen je Strenge, weitere Bedingung
    ['Rare', null, true, T('Selten und passt zu dir'), ['fuerdich', 'fuerdich', 'fuerdich', null]],
    ['Rare', KAMPAGNE, true, T('Selten und passt zu dir'), [null, null, null, 'fuerdich']],
    ['Rare', KARTEN, true, T('Selten und passt zu dir'), [null, null, null, 'fuerdich'], ['UnidentifiedItemTier', '>=', 3]],
    ['Rare', null, false, T('Selten, aber nichts für dich'), wahl('selten') === 'passend' ? 'weg' : ['normal', 'normal', 'klein', 'weg']],
    ['Magic', KAMPAGNE, true, T('Magisch und passt zu dir'), ['normal', 'normal', 'klein', null]],
    ['Magic', FRUEH, true, T('Magisch und passt zu dir'), [null, null, null, 'klein']],
    ['Magic', KARTEN, true, T('Gute Grundlage zum Verbessern'), ['klein', 'klein', 'klein', null], HOCHWERTIG],
    ['Magic', KAMPAGNE, false, T('Magisch, aber nichts für dich'), ['klein', 'klein', 'weg', 'weg']],
    ['Magic', null, false, T('Magisch, in Kartengebieten kaum etwas wert'), ['klein', 'weg', 'weg', 'weg']],
    ['Normal', FRUEH, true, T('Am Anfang hilft jedes Teil'), ['normal', 'normal', 'normal', 'klein']],
    ['Normal', KAMPAGNE, true, T('Einfach, passt aber zu dir'), ['klein', 'klein', null, null]],
    ['Normal', KARTEN, true, T('Gute Grundlage zum Verbessern'), ['klein', 'klein', 'klein', null], HOCHWERTIG],
    ['Normal', KAMPAGNE, false, T('Lässt sich zu Material zerlegen'), [null, 'klein', null, null], ['Sockets', '>=', 1]],
    ['Normal', KAMPAGNE, false, T('Lässt sich zu Material zerlegen'), [null, 'klein', null, null], ['Quality', '>=', 1]],
    ['Normal', null, false, T('Einfacher Gegenstand'), ['klein', 'weg', 'weg', 'weg']],
  ];
  for (const [seltenheit, gebiet, dich, grund, stile, mehr] of teile) {
    const bed = [['Rarity', '', [seltenheit]], ...(gebiet ? [gebiet] : []), ...(mehr ? [mehr] : [])];
    for (const wer of dich ? passend : [[alle]]) regel(ART[seltenheit], stile, seltenheit, grund, ...wer, ...bed);
  }
  return regeln;
}

const FELD = { AreaLevel: 'gebiet', ItemLevel: 'stufe', StackSize: 'stapel', GemLevel: 'gemme', WaystoneTier: 'wegstein', Sockets: 'fassungen', Quality: 'qualitaet', UnidentifiedItemTier: 'fund', BaseArmour: 'ruestung', BaseEvasion: 'ausweichen', BaseEnergyShield: 'energieschild' };
/** Gilt eine Bedingung für einen Gegenstand { klasse, name, seltenheit, gebiet, ... }? So rechnet auch das Spiel. */
function gilt([was, wie, wert], ding) {
  if (was === 'Class') return wert.includes(ding.klasse);
  if (was === 'Rarity') return wert.includes(ding.seltenheit);
  if (was === 'BaseType') return wie === '==' ? wert.includes(ding.name) : wert.some((n) => ding.name.includes(n));
  const ist = ding[FELD[was]] ?? 0;
  return wie === '>=' ? ist >= wert : wie === '<=' ? ist <= wert : ist === wert;
}
/** Die erste passende Regel oder null; ohne Regel zeigt das Spiel den Gegenstand wie ohne Filter. */
export const werte = (regeln, ding) => regeln.find((r) => r.bed.every((b) => gilt(b, ding))) ?? null;

/** Farben und Zeichen einer Regel, für Vorschau und Datei gleich. */
export function aussehen({ stil, farbe }, { groesse = 'normal', strahlen = true, karte = true } = {}) {
  const s = STILE[stil];
  if (stil === 'weg') return null;
  const eigen = FARBEN[farbe] ?? FARBEN.Normal;
  const mal = GROESSEN.find(([id]) => id === groesse)[2];
  return { ...s, groesse: Math.max(18, Math.min(45, Math.round(s.groesse * mal))), strahl: strahlen ? s.strahl : undefined, karte: karte ? s.karte : undefined, text: [...(s.text ?? eigen), s.blass ?? 255], rand: [...(s.rand ?? eigen), 255] };
}

const zeile = ([was, wie, wert]) => `\t${was} ${wie && wie !== '=' ? `${wie} ` : ''}${Array.isArray(wert) ? wert.map((w) => (was === 'Rarity' ? w : `"${w}"`)).join(' ') : wert}`;

/** Der fertige Filter als Text, "e" sind die Einstellungen. "kopf" sind Zeilen für den Anfang der Datei. */
export function alsText(regeln, { kopf = [], ton = 'normal', ...e } = {}) {
  const laut = TOENE.find(([id]) => id === ton)[2];
  const bloecke = regeln.map((r) => {
    const a = aussehen(r, e);
    const tun = a ? [
      `SetFontSize ${a.groesse}`, `SetTextColor ${a.text.join(' ')}`, `SetBorderColor ${a.rand.join(' ')}`, `SetBackgroundColor ${a.grund.join(' ')}`,
      ...(a.ton && laut ? [`PlayAlertSound ${a.ton} ${laut}`] : []), ...(a.strahl ? [`PlayEffect ${a.strahl}`] : []), ...(a.karte ? [`MinimapIcon ${a.karte.join(' ')}`] : []),
    ] : ['SetFontSize 18', 'SetBorderColor 0 0 0 0', 'SetBackgroundColor 20 20 0 0'];
    return [`# ${r.grund}`, a ? 'Show' : 'Hide', ...r.bed.map(zeile), ...tun.map((x) => `\t${x}`)].join('\r\n');
  });
  return [[MARKE, ...kopf.map((k) => `# ${k}`)].join('\r\n'), ...bloecke, ''].join('\r\n\r\n');
}
