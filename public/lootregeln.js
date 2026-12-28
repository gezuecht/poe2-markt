// Lootfilter als reine Daten: Einstellungen, Regeln, Text für das Spiel. Dieselben Regeln färben die Vorschau in der App.
// Grundlage ist NeverSinks Filter (lib/neversink.mjs). Davor stehen Gold, eigene Regeln, Einkaufszettel und Preise, dazwischen die Klasse.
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
const MATERIAL = ['Stackable Currency', 'Augment', 'Omen', 'Skill Gems', 'Support Gems', 'Map Fragments', 'Pinnacle Keys', 'Vault Keys', 'Tablet', 'Incubators', 'Wombgifts'];
const SCHUTZ = { str: 'BaseArmour', dex: 'BaseEvasion', int: 'BaseEnergyShield' };
const NUR_AUFGEWERTET = /^Rune(forged|mastered) /; // solche Grundgegenstände entstehen erst durch Aufwerten
export const STRENGEN = [
  ['alles', T('Alles'), T('Nichts verschwindet, Gutes sticht heraus.')],
  ['entspannt', T('Entspannt'), T('Der gröbste Kram ist weg. Gut für die Kampagne.')],
  ['aufgeraeumt', T('Aufgeräumt'), T('Einfache Ausrüstung verschwindet, fremde wird klein oder verschwindet.')],
  ['streng', T('Streng'), T('Nur noch, was sich wirklich lohnt. Für hohe Karten.')],
];
/** Jede Art von Beute lässt sich einzeln umstellen: automatisch nach der Strenge oder eine dieser beiden Möglichkeiten. */
export const ARTEN = [
  ['waehrung', T('Währung'), ['alles', 'gutes']], ['gemme', T('Gemmen'), ['alles', 'gutes']], ['rune', T('Runen und Kerne'), ['alles', 'gutes']], ['omen', T('Omen'), ['alles', 'gutes']],
  ['unique', T('Einzigartiges'), ['alles', 'gutes']], ['juwel', T('Juwelen'), ['alles', 'gutes']], ['wegstein', T('Wegsteine und Tafeln'), ['alles', 'gutes']], ['phiole', T('Fläschchen und Phiolen'), ['alles', 'nichts']],
  ['selten', T('Seltene Ausrüstung'), ['alles', 'passend']], ['magisch', T('Magische Ausrüstung'), ['alles', 'nichts']], ['einfach', T('Einfache Ausrüstung'), ['alles', 'nichts']],
];
export const WAHL = { auto: T('Automatisch'), alles: T('Alles zeigen'), gutes: T('Nur Gutes'), passend: T('Nur Passendes'), nichts: T('Nichts zeigen') };
/** So streng ist NeverSinks Filter bei welcher Einstellung: 0 (zeigt alles) bis 6. */
const STUFE = { alles: 0, entspannt: 1, aufgeraeumt: 3, streng: 4 };
/** Vor diesen Regeln von NeverSink stehen unsere eigenen. Fehlt eine davon in einer neuen Fassung, nimmt die App sie nicht. */
const VOR = {
  selteneGute: 'ut->rare gear5a', // unerkannt mit hoher Stufe
  kartenKram: 'endgame->flasks toplevelqualityflasks', // Fläschchen, Phiolen, einfache und magische Ausrüstung
  kartenEinfachWeg: 'hidelayer normalmagicendgame', kartenSeltenSchwach: 'rr t3_top', kartenSeltenWeg: 'hidelayer raresendgame',
  kampagneSelten: 'leveling->rare->armours ar', kampagneSeltenRest: 'leveling->rare->remaining anythingact1', kampagneEinfach: 'leveling->normalmagic->armours ar',
};
export const ANKER = Object.values(VOR);
export const TOENE = [['aus', T('Aus'), 0], ['leise', T('Leise'), 80], ['normal', T('Normal'), 160], ['laut', T('Laut'), 300]];
export const GROESSEN = [['klein', T('Klein'), 0.85], ['normal', T('Normal'), 1], ['gross', T('Groß'), 1.2]];

/** So sieht ein Schild am Boden aus. "text: null" nimmt die Farbe der Art. "karte" ist Größe (0 groß), Farbe, Form. */
export const STILE = {
  jackpot: { name: T('Sehr wertvoll'), groesse: 45, text: [140, 15, 0], rand: [235, 45, 15], grund: [255, 238, 200, 255], strahl: 'Red', karte: [0, 'Red', 'Star'], ton: 6 },
  liste: { name: T('Von deiner Liste'), groesse: 45, text: [250, 225, 255], rand: [225, 120, 255], grund: [88, 18, 118, 255], strahl: 'Purple', karte: [0, 'Purple', 'Star'], ton: 3 },
  wertvoll: { name: T('Wertvoll'), groesse: 42, text: [255, 255, 255], rand: [255, 205, 95], grund: [165, 85, 10, 255], strahl: 'Orange', karte: [0, 'Orange', 'Diamond'], ton: 1 },
  gut: { name: T('Gut'), groesse: 38, text: null, rand: null, grund: [52, 38, 14, 250], strahl: 'Yellow Temp', karte: [1, 'Yellow', 'Circle'], ton: 2 },
  fuerdich: { name: T('Passt zu dir'), groesse: 40, text: null, rand: [95, 205, 120], grund: [16, 48, 24, 245] },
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
export const stilFuer = (preis, ab) => grenzen(ab).find(([, von]) => preis >= von)[0];

export const leereEinstellungen = () => ({ strenge: 'entspannt', klasse: null, haende: [], schutz: [], arten: {}, ab: 'normal', groesse: 'normal', strahlen: true, karte: true, ton: 'normal', eigene: {} });

const SCHLUESSEL = /^(|Normal|Magic|Rare|Unique):[^"\r\n\t]{1,100}$/;
/** Prüft die Einstellungen und gibt eine saubere Kopie zurück. */
export function pruefeEinstellungen(e) {
  const eines = (v, erlaubt) => { if (!erlaubt.includes(v)) throw new Error(T('Ungültige Einstellung im Lootfilter')); return v; };
  const liste = (l, erlaubt) => { if (!Array.isArray(l)) throw new Error(T('Ungültige Einstellung im Lootfilter')); return [...new Set(l.map((x) => eines(x, erlaubt)))]; };
  if (!e || typeof e !== 'object') throw new Error(T('Ungültige Einstellung im Lootfilter'));
  e = { ...leereEinstellungen(), ...e }; // ältere Fassungen kannten noch nicht alles
  const eigene = Object.entries(e.eigene ?? {}).filter(([k]) => k !== ':Gold'); // Gold ließ sich früher ausblenden
  if (eigene.length > 300) throw new Error(T('Höchstens 300 eigene Regeln sind möglich.'));
  return {
    strenge: eines(e.strenge, STRENGEN.map(([id]) => id)), klasse: typeof e.klasse === 'string' && /^\w{1,30}$/.test(e.klasse) ? e.klasse : null,
    haende: liste(e.haende, HAENDE), schutz: liste(e.schutz, Object.keys(SCHUTZ)),
    arten: Object.fromEntries(Object.entries(e.arten ?? {}).filter(([art]) => art !== 'gold').map(([art, w]) => [art, eines(w, ARTEN.find(([id]) => id === art)?.[2] ?? [])])),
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

/** Preise je Gemmenstufe zu Bereichen mit gleichem Aussehen zusammenfassen: [[von, bis, stil]]. */
export function gemmenbereiche(items, art, ab) {
  const stufen = items.flatMap((i) => { const m = /^Uncut (\w+) Gem \(Level (\d+)\)$/.exec(i.name); return m?.[1] === art ? [[Number(m[2]), stilFuer(i.preis, ab)]] : []; }).sort((a, b) => a[0] - b[0]);
  const l = [];
  for (const [n, stil] of stufen) { const letzte = l.at(-1); if (letzte && letzte[2] === stil && letzte[1] === n - 1) letzte[1] = n; else l.push([n, n, stil]); }
  return l;
}

/** Welches Aussehen bekommt ein Unique? Das Spiel verrät nur den Grundgegenstand; teilen sich mehrere Uniques einen, zählt das teuerste mit Abschlag. */
export function uniqueStile(items, ab) {
  const jeBasis = new Map();
  for (const i of items) {
    if (!i.basis || NUR_AUFGEWERTET.test(i.basis)) continue;
    const m = jeBasis.get(i.basis) ?? new Map();
    const da = m.get(i.name);
    if (!da || (da.verderbt && !i.verderbt) || (da.verderbt === i.verderbt && i.preis > da.preis)) m.set(i.name, i); // unverdorben zählt vor verderbt
    jeBasis.set(i.basis, m);
  }
  return new Map([...jeBasis].map(([basis, m]) => {
    const nr = [...m.values()].map((i) => STUFEN.indexOf(stilFuer(i.preis, ab)));
    const beste = Math.min(...nr);
    return [basis, STUFEN[Math.max(...nr) > beste ? Math.min(beste + 1, 3) : beste]];
  }));
}

const KAMPAGNE = ['AreaLevel', '<=', 64];
const KARTEN = ['AreaLevel', '>=', 65];
const NACH_ANFANG = ['AreaLevel', '>=', 4]; // in den ersten Gebieten hilft auch Einfaches noch

// ---------- NeverSinks Regeln ----------
/** Zu welcher Art von Beute gehört eine Regel? Ausrüstung hat keine, sie geht nach Seltenheit und Klasse. */
const ART_AUS = [
  [/^uniques/, 'unique'], [/^jewels/, 'juwel'], [/^gems/, 'gemme'], [/^sockets->general/, 'rune'], [/^currency->omen/, 'omen'], [/^(waystone|fragments|maplike|miscmapitems)/, 'wegstein'],
  [/flask|charms/, 'phiole'], [/^(currency|specialcurrency|xenotiering|verisium|legacytemp)/, 'waehrung'],
];
const artVon = (r) => ART_AUS.find(([m]) => m.test(`${r.typ} ${r.rang}`))?.[1] ?? null;
const WARUM = [
  [/ restex$/, T('Dem Filter noch unbekannt, bleibt deshalb sichtbar')], [/^anyremaining/, T('Dem Filter noch unbekannt, bleibt deshalb sichtbar')],
  [/outdated/, T('Für dieses Gebiet gibt es schon bessere Fläschchen')], [/^questlike/, T('Gehört zu einer Quest')],
  [/^exotic->|^special->/, T('Außergewöhnlich: mehr Fassungen oder Qualität als üblich')], [/^(exoticbases|artifact)/, T('Seltener Grundgegenstand')], [/^exoticmods/, T('Hat besonders gute Eigenschaften')],
  [/^ut->|highertier/, T('Hohe Stufe, lohnt das Aufheben')], [/^chancing/, T('Kann etwas Einzigartiges werden')], [/salvagable/, T('Lässt sich zu Material zerlegen')],
  [/^(endgame->normalcraft|endgame->jewellery)/, T('Gute Grundlage zum Verbessern')], [/^rr/, T('Selten, guter Grundgegenstand')], [/^leveling->rare/, T('Selten, hilft in der Kampagne')], [/^leveling->(normal|magic|first)/, T('Kann in der Kampagne helfen')],
  [/flask/, T('Fläschchen für dein Gebiet')], [/charms/, T('Phiole')], [/^jewels/, T('Juwel')], [/^gems->uncut/, T('Ungeschnittene Gemme')], [/^gems/, T('Gemme')], [/^waystone/, T('Wegstein')],
  [/^(fragments|maplike|miscmapitems)/, T('Schlüssel oder Tafel für besondere Gebiete')], [/^sockets/, T('Rune oder Kern')], [/^currency->omen/, T('Omen')], [/^uniques/, T('Einzigartig')], [/^(currency|specialcurrency|xenotiering|verisium|legacytemp)/, T('Währung und Material')],
];
const TUN = {
  SetFontSize: (w) => ({ groesse: Number(w[0]) }), SetTextColor: (w) => ({ text: farbwerte(w) }), SetBorderColor: (w) => ({ rand: farbwerte(w) }), SetBackgroundColor: (w) => ({ grund: farbwerte(w) }),
  PlayAlertSound: (w) => ({ ton: Number(w[0]) }), PlayEffect: (w) => ({ strahl: w.join(' ') }), MinimapIcon: (w) => ({ karte: [Number(w[0]), w[1], w[2]] }),
};
const farbwerte = (w) => { const l = w.map(Number); return l.length === 3 ? [...l, 255] : l; };
/** Bedingungen und Aussehen aus den Zeilen einer Regel. */
function zergliedere(zeilen) {
  const bed = []; let tun = {}; let weiter = false;
  for (const z of zeilen) {
    const [was, ...w] = z.split(' ');
    if (was === 'Continue') weiter = true;
    else if (TUN[was]) tun = { ...tun, ...TUN[was](w) };
    else if (was !== 'DisableDropSound') {
      const [, wie = '', rest] = /^\w+\s*(==|>=|<=|<|>|=)?\s*(.*)$/.exec(z);
      const werte = [...rest.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
      bed.push([was, wie, /^\d+$/.test(werte[0]) && werte.length === 1 ? Number(werte[0]) : werte]);
    }
  }
  return { bed, tun, weiter };
}
const gelesen = new WeakMap(); // Zeilen einer Regel nur einmal zerlegen
const zerlegt = (zeilen) => { if (!gelesen.has(zeilen)) gelesen.set(zeilen, zergliedere(zeilen)); return gelesen.get(zeilen); };

/** NeverSinks Regeln, je Art von Beute so streng wie eingestellt. Seine Regeln für Gold bleiben draußen, weil sie es teils verstecken. */
function grundregeln(grundlage, e) {
  return grundlage.regeln.filter((r) => r.typ !== 'gold').map((r) => {
    const art = artVon(r); const wahl = e.arten[art] ?? 'auto';
    // Neue Fertigkeiten kann man in der Kampagne immer brauchen, deshalb dort nie die höchste Strenge
    const stufe = wahl === 'alles' ? 0 : wahl === 'gutes' ? (/campaign$/.test(r.rang) ? 5 : 6) : STUFE[e.strenge];
    const id = `${r.typ} ${r.rang}`;
    if (r.je[stufe] === '-') return { id, aus: true };
    const zeilen = r.zeilen[r.welche?.[stufe] ?? 0];
    const vis = r.je[stufe] === 'H' ? 'Hide' : 'Show';
    return { id, typ: r.typ, rang: r.rang, vis, art, zeilen, ...zerlegt(zeilen), grund: vis === 'Show' ? WARUM.find(([m]) => m.test(id))?.[1] ?? '' : wahl === 'gutes' ? T('Hast du ausgeblendet') : /outdated/.test(id) ? T('Für dieses Gebiet gibt es schon bessere Fläschchen') : T('Lohnt sich bei dieser Strenge nicht') };
  });
}
/** Zu welcher Klasse im Filter ein Material gehört, wissen NeverSinks Regeln selbst. */
export function materialklassen(grundlage) {
  const l = new Map();
  for (const r of grundlage.regeln) for (const z of r.zeilen) {
    const { bed } = zerlegt(z);
    const klasse = bed.find(([was, wie]) => was === 'Class' && wie === '==')?.[2].at(-1); const namen = bed.find(([was, wie]) => was === 'BaseType' && wie === '==')?.[2];
    if (klasse && namen && MATERIAL.includes(klasse)) for (const n of namen) l.set(n, klasse);
  }
  return l;
}

/**
 * Baut die Regeln, die erste passende gilt; Regeln mit "weiter" färben nur und lassen weitersuchen.
 * "grundlage" ist NeverSinks Filter, "basen" sind die Grundgegenstände des Spiels, "kennt" sagt, ob das Spiel einen Namen kennt.
 */
export function baueRegeln({ einstellungen: e, items, grundlage, basen = [], wuensche = [], kennt = () => true }) {
  const wahl = (art) => e.arten[art] ?? 'auto';
  const basis = grundregeln(grundlage, e);
  const eigene = (stil, art, farbe, grund, bed) => ({ stil, art, farbe, grund, bed });
  const gut = (n) => !/["\r\n]/.test(n) && kennt(n);
  const oben = [];
  const namen = (stil, art, farbe, grund, l, ...bed) => { // sehr lange Namenslisten auf mehrere Regeln verteilen
    const sauber = [...new Set(l)].filter(gut).sort();
    for (let i = 0; i < sauber.length; i += 60) oben.push(eigene(stil, art, farbe, grund, [['BaseType', '==', sauber.slice(i, i + 60)], ...bed]));
  };

  // Gold braucht man immer und es nimmt keinen Platz weg: Es ist in jeder Einstellung zu sehen, nichts darf davor stehen.
  oben.push(eigene('normal', null, 'gold', T('Gold braucht man immer'), [['BaseType', '==', ['Gold']]]));
  for (const [k, stil] of Object.entries(e.eigene)) if (!basisAus(k) || gut(basisAus(k))) oben.push(eigene(stil, null, k.split(':')[0] || 'waehrung', T('Deine eigene Regel'), einzelnes(k)));
  const LISTE = T('Steht auf deinem Einkaufszettel oder deiner Merkliste');
  const UNIQUE = ['Rarity', '', ['Unique']];
  namen('liste', null, 'Unique', LISTE, wuensche.filter((w) => w.unique).map((w) => w.name), UNIQUE);
  namen('liste', null, 'waehrung', LISTE, wuensche.filter((w) => !w.unique).map((w) => w.name));

  // Die Preise der Liga heben nur hervor, sie verstecken nie. "Gut" zählt nur, wo NeverSink den Gegenstand sonst versteckt.
  const versteckt = (ding) => [40, 80].some((gebiet) => werte(basis, { ...ding, gebiet })?.stil === 'weg');
  const jeKlasse = new Map(basen.map((b) => [b.name, KLASSE[b.klasse]]));
  const uniques = uniqueStile(items, e.ab);
  const GRUND_UNIQUE = { jackpot: T('Einzigartig und sehr wertvoll'), wertvoll: T('Einzigartig und wertvoll'), gut: T('Einzigartig, bringt etwas ein') };
  for (const s of ['jackpot', 'wertvoll', 'gut']) namen(s, 'unique', 'Unique', GRUND_UNIQUE[s], [...uniques].filter(([n, x]) => x === s && (s !== 'gut' || versteckt({ klasse: jeKlasse.get(n), name: n, seltenheit: 'Unique' }))).map(([n]) => n), UNIQUE);
  const klassen = materialklassen(grundlage);
  const preise = new Map(); // Tafeln stehen je Seltenheit in der Liste, da zählt die günstigste
  for (const i of items) {
    if (i.basis || i.kategorie === 'UncutGems' || (i.art !== 'boerse' && i.kategorie !== 'PrecursorTablets')) continue;
    const da = preise.get(i.name);
    if (!da || i.preis < da.preis) preise.set(i.name, i);
  }
  const GRUND = { jackpot: T('Sehr wertvoll'), wertvoll: T('Wertvoll'), gut: T('Bringt etwas ein') };
  for (const s of ['jackpot', 'wertvoll', 'gut']) {
    const l = [...preise.values()].filter((i) => stilFuer(i.preis, e.ab) === s && (s !== 'gut' || versteckt({ klasse: klassen.get(i.name) ?? 'Stackable Currency', name: i.name })));
    for (const [art, teil] of Map.groupBy(l, (i) => FARBE_AUS[i.kategorie] ?? 'waehrung')) namen(s, art, art, GRUND[s], teil.map((i) => i.name));
  }
  for (const g of ['Skill', 'Spirit']) for (const [von, bis, stil] of gemmenbereiche(items, g, e.ab)) if (GRUND[stil] && stil !== 'gut') oben.push(eigene(stil, 'gemme', 'gemme', GRUND[stil], [['BaseType', '', [`Uncut ${g} Gem`]], ...(von === bis ? [['GemLevel', '=', von]] : [['GemLevel', '>=', von], ['GemLevel', '<=', bis]])]));

  // Klasse: was man in der Hand trägt und welche Rüstung. Ohne Angaben ist nichts "passend" und nichts "fremd".
  const verboten = e.schutz.length ? Object.keys(SCHUTZ).filter((a) => !e.schutz.includes(a)).map((a) => SCHUTZ[a]) : [];
  const passend = [...(e.haende.length ? [[AUSRUESTUNG.filter((k) => e.haende.includes(k)), []]] : []), ...(e.schutz.length ? [[KOERPER, verboten.map((s) => [s, '=', 0])]] : [])];
  const fremd = [...(e.haende.length ? [[['Class', '==', HAENDE.filter((k) => !e.haende.includes(k))]]] : []), ...verboten.map((s) => [['Class', '==', KOERPER], [s, '>', 0]])].filter(([k]) => k[2].length);
  const WERT = { BaseArmour: 'ruestung', BaseEvasion: 'ausweichen', BaseEnergyShield: 'schild' };
  const passtName = new Set(basen.filter((b) => { const k = KLASSE[b.klasse]; return KOERPER.includes(k) ? e.schutz.length && verboten.every((s) => !b.werte?.[WERT[s]]) : e.haende.includes(k); }).map((b) => b.name));
  const FUER_DICH = T('Selten und passt zu dir');
  /** Was NeverSink an seltener Ausrüstung zeigt und zur Klasse passt, bekommt unser Grün; Zeichen und Strahl bleiben. */
  const gruen = (r) => {
    if (r.vis !== 'Show' || r.weiter || !/^(rr|rare->salvagable|leveling->rare->(armours|weapons|remaining)) /.test(r.id)) return [];
    const ohne = (was) => r.bed.filter(([k]) => k !== was);
    const mit = (bed) => ({ ...eigene('fuerdich', 'selten', 'Rare', FUER_DICH, bed), tun: r.tun });
    const liste = r.bed.find(([k]) => k === 'BaseType');
    if (liste) { const l = liste[2].filter((n) => passtName.has(n)); return l.length ? [mit([['BaseType', '==', l], ...ohne('BaseType')])] : []; }
    const hat = r.bed.find(([k]) => k === 'Class');
    const schutz = r.bed.some(([k]) => k in WERT);
    return passend.flatMap(([klassenDabei, ohneFremdes]) => {
      const k = hat ? hat[2].filter((x) => klassenDabei.includes(x)) : klassenDabei;
      if (!k.length || (schutz && r.bed.some(([was, wie]) => verboten.includes(was) && wie === '>'))) return [];
      return [mit([['Class', '==', k], ...ohne('Class'), ...(schutz ? [] : ohneFremdes)])];
    });
  };

  // Unsere Regeln mitten in NeverSinks Filter
  const davor = new Map();
  const setze = (stelle, stil, art, farbe, grund, ...bed) => { if (stil) davor.set(VOR[stelle], [...(davor.get(VOR[stelle]) ?? []), eigene(stil, art, farbe, grund, bed)]); };
  const jeStrenge = (...l) => l[STRENGEN.findIndex(([id]) => id === e.strenge)];
  const alle = ['Class', '==', AUSRUESTUNG]; const AUS = T('Hast du ausgeblendet'); const GEWOLLT = T('Hast du eingeblendet'); const NICHTS = T('Nichts für deine Klasse');
  const rar = (s) => ['Rarity', '', [s]];
  // Ausrüstung mit Sockel bleibt in jeder Einstellung zu sehen: Diese Regel steht vor jeder, die sonst etwas versteckt.
  const mitSockel = (stelle, art, s, ...bed) => setze(stelle, 'normal', art, s, T('Hat einen Sockel, lässt sich zu Material zerlegen'), ...bed, ['Sockets', '>=', 1], rar(s));
  if (wahl('phiole') === 'nichts') setze('kartenKram', 'weg', 'phiole', 'phiole', AUS, ['Class', '==', ['Life Flasks', 'Mana Flasks', 'Charms']], ['Rarity', '', ['Normal', 'Magic']]);
  for (const [art, s] of [['magisch', 'Magic'], ['einfach', 'Normal']]) {
    if (wahl(art) === 'nichts') { mitSockel('kartenKram', art, s, alle); setze('kartenKram', 'weg', art, s, AUS, alle, rar(s)); }
    if (art === 'einfach' && wahl(art) === 'auto' && jeStrenge(false, false, true, true)) { mitSockel('kartenKram', art, s, alle, KAMPAGNE); setze('kartenKram', 'weg', art, s, T('Lohnt sich bei dieser Strenge nicht'), alle, rar(s), KAMPAGNE, NACH_ANFANG); }
    mitSockel('kartenEinfachWeg', art, s, alle, KARTEN); mitSockel('kampagneEinfach', art, s, alle, KAMPAGNE);
    if (wahl(art) === 'alles') { setze('kartenEinfachWeg', 'normal', art, s, GEWOLLT, alle, rar(s), KARTEN); setze('kampagneEinfach', 'normal', art, s, GEWOLLT, alle, rar(s)); }
    if (wahl(art) === 'auto') for (const f of fremd) setze('kampagneEinfach', jeStrenge(null, 'klein', 'weg', 'weg'), art, s, NICHTS, ...f, rar(s), KAMPAGNE);
  }
  if (wahl('selten') === 'alles') for (const [stelle, gebiet] of [['kartenSeltenWeg', KARTEN], ['kampagneSeltenRest', KAMPAGNE]]) {
    for (const [k, ohneFremdes] of passend) setze(stelle, 'fuerdich', 'selten', 'Rare', FUER_DICH, ['Class', '==', k], ...ohneFremdes, rar('Rare'), gebiet);
    setze(stelle, 'normal', 'selten', 'Rare', GEWOLLT, alle, rar('Rare'), gebiet);
  }
  if (wahl('selten') === 'auto') for (const [k, ohneFremdes] of passend) setze('kartenSeltenWeg', 'fuerdich', 'selten', 'Rare', FUER_DICH, ['Class', '==', k], ...ohneFremdes, ['Sockets', '>=', 1], rar('Rare'), KARTEN);
  mitSockel('kartenSeltenWeg', 'selten', 'Rare', alle, KARTEN);
  if (wahl('selten') === 'auto') for (const [k, ohneFremdes] of passend) setze('kartenSeltenWeg', jeStrenge(null, null, 'klein', null), 'selten', 'Rare', T('Passt zu dir, ist aber ein schwacher Grundgegenstand'), ['Class', '==', k], ...ohneFremdes, rar('Rare'), KARTEN);
  for (const f of fremd) {
    if (wahl('selten') === 'passend') mitSockel('selteneGute', 'selten', 'Rare', ...f);
    if (wahl('selten') === 'passend') setze('selteneGute', 'weg', 'selten', 'Rare', NICHTS, ...f, rar('Rare'));
    if (wahl('selten') === 'auto') { mitSockel('kartenSeltenSchwach', 'selten', 'Rare', ...f, KARTEN); setze('kartenSeltenSchwach', jeStrenge(null, null, 'weg', 'weg'), 'selten', 'Rare', NICHTS, ...f, rar('Rare'), KARTEN); setze('kampagneSelten', jeStrenge(null, null, 'klein', 'klein'), 'selten', 'Rare', NICHTS, ...f, rar('Rare'), KAMPAGNE); }
  }
  return [...oben, ...basis.flatMap((r) => [...(davor.get(r.id) ?? []), ...(r.aus ? [] : [...gruen(r), r])])];
}

const FELD = { AreaLevel: 'gebiet', ItemLevel: 'stufe', DropLevel: 'drop', StackSize: 'stapel', GemLevel: 'gemme', WaystoneTier: 'wegstein', Sockets: 'fassungen', Quality: 'qualitaet', UnidentifiedItemTier: 'fund', BaseArmour: 'ruestung', BaseEvasion: 'ausweichen', BaseEnergyShield: 'energieschild', Width: 'breite', Height: 'hoehe' };
const SONST = { stapel: 1, breite: 2, hoehe: 2 };
const SELTENHEITEN = ['Normal', 'Magic', 'Rare', 'Unique'];
/** Gilt eine Bedingung für einen Gegenstand { klasse, name, seltenheit, gebiet, ... }? So rechnet auch das Spiel. Was die Vorschau nicht kennt (Verderbtes, Erkanntes), gilt als nicht vorhanden. */
function gilt([was, wie, wert], ding) {
  if (was === 'Class') return wie === '==' ? wert.includes(ding.klasse) : wert.some((k) => ding.klasse?.includes(k));
  if (was === 'BaseType') return wie === '==' ? wert.includes(ding.name) : wert.some((n) => ding.name.includes(n));
  if (was !== 'Rarity' && !FELD[was]) return wert[0] === 'False';
  const zahl = was === 'Rarity' ? SELTENHEITEN.indexOf(ding.seltenheit) : ding[FELD[was]] ?? (was === 'ItemLevel' ? ding.gebiet : SONST[FELD[was]]) ?? 0;
  if (was === 'Rarity' && (zahl < 0 || !['>=', '<=', '<', '>'].includes(wie))) return wert.includes(ding.seltenheit);
  const soll = was === 'Rarity' ? SELTENHEITEN.indexOf(wert[0]) : wert;
  switch (wie) { case '>=': return zahl >= soll; case '<=': return zahl <= soll; case '>': return zahl > soll; case '<': return zahl < soll; default: return Array.isArray(soll) ? soll.map(Number).includes(zahl) : zahl === soll; }
}
/** Wie auffällig ist ein Schild von NeverSink, gemessen an unseren eigenen? "Gut" heißt: dauerhafter Lichtstrahl, und das Zeichen auf der Karte ist nicht das kleinste. */
const stilAus = (vis, tun) => (vis === 'Hide' ? 'weg' : tun.strahl && !tun.strahl.endsWith('Temp') && tun.karte?.[0] !== 2 ? 'gut' : (tun.groesse ?? 32) <= 30 ? 'klein' : 'normal');
/** Die Regel, die für einen Gegenstand gilt, mit dem gesammelten Aussehen, oder null; ohne Regel zeigt das Spiel ihn wie ohne Filter. */
export function werte(regeln, ding) {
  let vorher = {};
  for (const r of regeln) {
    if (r.aus || !r.bed.every((b) => gilt(b, ding))) continue;
    if (r.weiter) { vorher = { ...vorher, ...r.tun }; continue; }
    if (!r.vis) return r;
    const tun = { ...vorher, ...r.tun };
    return { ...r, tun, farbe: ding.seltenheit ?? 'waehrung', stil: stilAus(r.vis, tun) };
  }
  return null;
}

/** Farben und Zeichen einer Regel, für Vorschau und Datei gleich. */
export function aussehen({ stil, farbe, vis, tun = {} }, { groesse = 'normal', strahlen = true, karte = true } = {}) {
  if (stil === 'weg') return null;
  const mal = GROESSEN.find(([id]) => id === groesse)[2];
  const px = (n) => Math.max(18, Math.min(45, Math.round(n * mal)));
  const licht = (x) => ({ strahl: strahlen ? x.strahl : undefined, karte: karte ? x.karte : undefined });
  if (vis) return { ton: tun.ton, ...licht(tun), groesse: px(tun.groesse ?? 32), text: tun.text ?? FARBEN[farbe] ?? FARBEN.Normal, rand: tun.rand ?? [0, 0, 0, 0], grund: tun.grund ?? [0, 0, 0, 240] };
  const s = STILE[stil];
  const eigen = FARBEN[farbe] ?? FARBEN.Normal;
  return { ...s, ton: s.ton ?? tun.ton, ...licht({ strahl: s.strahl ?? tun.strahl, karte: s.karte ?? tun.karte }), groesse: px(s.groesse), text: [...(s.text ?? eigen), s.blass ?? 255], rand: [...(s.rand ?? eigen), 255] };
}

const zeile = ([was, wie, wert]) => `\t${was} ${wie && wie !== '=' ? `${wie} ` : ''}${Array.isArray(wert) ? wert.map((w) => (was === 'Class' || was === 'BaseType' ? `"${w}"` : w)).join(' ') : wert}`;

/** Der fertige Filter als Text, "e" sind die Einstellungen. "kopf" sind Zeilen für den Anfang der Datei. */
export function alsText(regeln, { kopf = [], ton = 'normal', ...e } = {}) {
  const laut = TOENE.find(([id]) => id === ton)[2];
  const mal = GROESSEN.find(([id]) => id === (e.groesse ?? 'normal'))[2];
  /** NeverSinks Zeilen bleiben, wie sie sind, nur Größe, Töne, Strahlen und Kartenzeichen richten sich nach den Einstellungen. */
  const zeileAus = (z) => {
    const [was, ...w] = z.split(' ');
    if (was === 'SetFontSize') return [`SetFontSize ${Math.max(18, Math.min(45, Math.round(w[0] * mal)))}`];
    if (was === 'PlayAlertSound') return laut ? [`PlayAlertSound ${w[0]} ${laut}`] : [];
    return (was === 'PlayEffect' && e.strahlen === false) || (was === 'MinimapIcon' && e.karte === false) ? [] : [z];
  };
  const bloecke = regeln.map((r) => {
    if (r.vis) return [`${r.vis} # $type->${r.typ} $tier->${r.rang}`, ...r.zeilen.flatMap(zeileAus).map((x) => `\t${x}`)].join('\r\n');
    const a = aussehen(r, e);
    const tun = a ? [
      `SetFontSize ${a.groesse}`, `SetTextColor ${a.text.join(' ')}`, `SetBorderColor ${a.rand.join(' ')}`, `SetBackgroundColor ${a.grund.join(' ')}`,
      ...(a.ton && laut ? [`PlayAlertSound ${a.ton} ${laut}`] : []), ...(a.strahl ? [`PlayEffect ${a.strahl}`] : []), ...(a.karte ? [`MinimapIcon ${a.karte.join(' ')}`] : []),
    ] : ['SetFontSize 18', 'SetBorderColor 0 0 0 0', 'SetBackgroundColor 20 20 0 0'];
    return [`# ${r.grund}`, a ? 'Show' : 'Hide', ...r.bed.map(zeile), ...tun.map((x) => `\t${x}`)].join('\r\n');
  });
  return [[MARKE, ...kopf.map((k) => `# ${k}`)].join('\r\n'), ...bloecke, ''].join('\r\n\r\n');
}
