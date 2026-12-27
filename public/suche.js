// Suchmaske als reine Daten: Felder, Prüfung und Link zur Handelsseite. Wird auch vom Server und den Tests benutzt.
import { handelsadresse } from './handel.js';
import { T, statText } from './sprache.js';

export const SELTENHEITEN = [['', T('Alle')], ['normal', 'Normal'], ['magic', T('Magisch')], ['rare', T('Selten')], ['unique', T('Einzigartig')]];

/** Reiter: Name, Kennung für "alle davon" (oder null), Unterpunkte. */
export const ARTEN = [
  [T('Waffen'), 'weapon', [['weapon.bow', T('Bogen')], ['weapon.crossbow', T('Armbrust')], ['weapon.spear', T('Speer')], ['weapon.warstaff', T('Kampfstab')], ['weapon.staff', T('Stab')], ['weapon.wand', T('Zauberstab')], ['weapon.sceptre', T('Zepter')],
    ['weapon.onemace', T('Einhandstreitkolben')], ['weapon.twomace', T('Zweihandstreitkolben')], ['weapon.onesword', T('Einhandschwert')], ['weapon.twosword', T('Zweihandschwert')], ['weapon.oneaxe', T('Einhandaxt')], ['weapon.twoaxe', T('Zweihandaxt')],
    ['weapon.dagger', T('Dolch')], ['weapon.trap', T('Falle')], ['weapon.flail', T('Flegel')], ['weapon.talisman', 'Talisman']]],
  [T('Rüstung'), 'armour', [['armour.helmet', T('Helm')], ['armour.chest', T('Körperrüstung')], ['armour.gloves', T('Handschuhe')], ['armour.boots', T('Stiefel')], ['armour.shield', T('Alle Schilde')], ['armour.towershield', T('Turmschild')],
    ['armour.targe', T('Tartsche')], ['armour.crestshield', T('Wappenschild')], ['armour.buckler', T('Faustschild')], ['armour.focus', T('Fokus')], ['armour.quiver', T('Köcher')]]],
  [T('Schmuck'), 'accessory', [['accessory.ring', 'Ring'], ['accessory.amulet', T('Amulett')], ['accessory.belt', T('Gürtel')]]],
  [T('Juwelen'), 'jewel', []],
  [T('Fläschchen'), 'flask', [['flask.life', T('Lebensfläschchen')], ['flask.mana', T('Manafläschchen')], ['flask.charm', T('Phiole')]]],
  [T('Gemmen'), 'gem', [['gem.activegem', T('Fertigkeit')], ['gem.supportgem', T('Unterstützung')]]],
  [T('Karten'), 'map', [['map.waystone', T('Wegstein')], ['map.tablet', T('Tafel')]]],
];

/** Felder von-bis: Name in der Maske, Beschriftung, Filtergruppe und Feld der Handelsseite. */
export const WERTE = [
  ['bedarf', T('Mein Level'), 'req_filters', 'lvl'], ['stufe', T('Itemlevel'), 'type_filters', 'ilvl'],
  ['dps', T('Schaden pro Sekunde (DPS)'), 'equipment_filters', 'dps'], ['pdps', T('Physische DPS'), 'equipment_filters', 'pdps'], ['edps', T('Elementare DPS'), 'equipment_filters', 'edps'],
  ['aps', T('Angriffe pro Sekunde'), 'equipment_filters', 'aps'], ['crit', T('Kritische Trefferchance %'), 'equipment_filters', 'crit'],
  ['ruestung', T('Rüstung'), 'equipment_filters', 'ar'], ['ausweichen', T('Ausweichwert'), 'equipment_filters', 'ev'], ['schild', T('Energieschild'), 'equipment_filters', 'es'], ['runenschutz', T('Runenschutz'), 'equipment_filters', 'ward'],
  ['block', T('Blockchance %'), 'equipment_filters', 'block'], ['spirit', T('Wille'), 'equipment_filters', 'spirit'], ['fassungen', T('Runenfassungen'), 'equipment_filters', 'rune_sockets'],
  ['qualitaet', T('Qualität %'), 'type_filters', 'quality'], ['gemlevel', T('Gemmenstufe'), 'misc_filters', 'gem_level'], ['wegstein', T('Wegsteinstufe'), 'map_filters', 'map_tier'],
];

/** Wie gehandelt wird: Kennung der Handelsseite, Name, Erklärung. */
export const HANDELSARTEN = [
  ['securable', T('Sofortkauf'), T('Du gehst ins Versteck des Verkäufers und kaufst direkt, ohne Absprache.')],
  ['online', T('Persönliches Treffen'), T('Du schreibst den Verkäufer an und ihr tauscht von Hand. Gezeigt werden nur Verkäufer, die online sind.')],
  ['available', T('Beides'), T('Sofortkauf und Verkäufer, die für ein Treffen online sind.')],
];

/** Eine leere Währung heißt beliebig: Die Zahl ist dann der Gegenwert in Exalted. */
export const leereMaske = () => ({ art: '', seltenheit: '', gegenstand: null, verderbt: '', preis: { max: null, waehrung: '' }, handel: 'securable', werte: {}, stats: [], mindestens: null, alleHerkunft: false });

const KENNUNG = /^[a-z]+\.[a-z0-9_|]{1,80}$/i;
const zahlOderNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(T('Ungültige Zahl in der Suche'));
  return v;
};
const bereich = (b, name) => {
  const min = zahlOderNull(b?.min); const max = zahlOderNull(b?.max);
  if (min !== null && max !== null && min > max) throw new Error(T`${name}: Der Mindestwert ist größer als der Höchstwert.`);
  return { min, max };
};
const eines = (v, erlaubt, name) => { if (!erlaubt.includes(v)) throw new Error(T`Ungültige Auswahl: ${name}`); return v; };

/** Prüft eine Maske und gibt eine saubere Kopie zurück; wirft einen Fehler mit verständlichem Text. */
export function pruefeMaske(m) {
  const sauber = leereMaske();
  sauber.art = eines(m?.art, ['', ...ARTEN.flatMap(([, id, l]) => [id, ...l.map(([i]) => i)])], T('Art'));
  sauber.seltenheit = eines(m.seltenheit, SELTENHEITEN.map(([id]) => id), T('Seltenheit'));
  if (m.gegenstand) {
    const text = (v) => { if (typeof v !== 'string' || !v || v.length > 120) throw new Error(T('Ungültiger Gegenstand')); return v; };
    const { name, typ, text: anzeige } = m.gegenstand;
    sauber.gegenstand = { name: name ? text(name) : null, typ: text(typ), text: text(anzeige) };
  }
  sauber.verderbt = eines(m.verderbt, ['', 'true', 'false'], T('Verderbt'));
  sauber.alleHerkunft = Boolean(m.alleHerkunft);
  sauber.preis = { max: zahlOderNull(m.preis?.max), waehrung: eines(m.preis?.waehrung ?? '', ['', 'divine', 'exalted', 'chaos'], T('Währung')) };
  sauber.handel = eines(m.handel ?? 'securable', HANDELSARTEN.map(([id]) => id), T('Handelsart'));
  if (sauber.preis.max !== null && sauber.preis.max <= 0) throw new Error(T('Der Höchstpreis muss größer als 0 sein.'));
  for (const [id, name] of WERTE) {
    const b = bereich(m.werte?.[id], name);
    if (b.min !== null || b.max !== null) sauber.werte[id] = b;
  }
  if (!Array.isArray(m.stats) || m.stats.length > 20) throw new Error(T('Höchstens 20 Eigenschaften sind möglich.'));
  sauber.stats = m.stats.map((s) => {
    const kennungen = (l) => { if (!Array.isArray(l) || l.length > 20 || !l.every((i) => typeof i === 'string' && KENNUNG.test(i))) throw new Error(T('Ungültige Eigenschaft')); return [...l]; };
    if (typeof s?.text !== 'string' || s.text.length > 600 || !s.ids?.length) throw new Error(T('Ungültige Eigenschaft'));
    return { text: s.text, en: typeof s.en === 'string' ? s.en.slice(0, 600) : null, art: String(s.art ?? '').slice(0, 20), ids: kennungen(s.ids), weitere: kennungen(s.weitere ?? []), ...bereich(s, statText(s)) };
  });
  const n = zahlOderNull(m.mindestens);
  if (n !== null && sauber.stats.length > 1) {
    if (!Number.isInteger(n) || n < 1) throw new Error(T('Ungültige Anzahl an Eigenschaften'));
    if (n < sauber.stats.length) sauber.mindestens = n;
  }
  return sauber;
}

export const istLeer = (m) => {
  const s = pruefeMaske(m);
  return !s.art && !s.seltenheit && !s.gegenstand && !s.verderbt && s.preis.max === null && !Object.keys(s.werte).length && !s.stats.length;
};

const spanne = ({ min, max }) => ({ ...(min !== null ? { min } : {}), ...(max !== null ? { max } : {}) });

/** Suchanfrage im Format der Handelsseite. */
export function anfrage(maske) {
  const m = pruefeMaske(maske);
  const filters = {};
  const setze = (gruppe, feld, wert) => { (filters[gruppe] ??= { filters: {} }).filters[feld] = wert; };
  if (m.art) setze('type_filters', 'category', { option: m.art });
  if (m.seltenheit) setze('type_filters', 'rarity', { option: m.seltenheit });
  if (m.verderbt) setze('misc_filters', 'corrupted', { option: m.verderbt });
  for (const [id, , gruppe, feld] of WERTE) if (m.werte[id]) setze(gruppe, feld, spanne(m.werte[id]));
  if (m.preis.max !== null) {
    // Ohne Währungsangabe vergleicht die Handelsseite den Gegenwert in Exalted, so zählen Angebote in jeder Währung.
    const { max, waehrung } = m.preis;
    setze('trade_filters', 'price', { max, ...(waehrung ? { option: waehrung } : {}) });
  }
  const alleIds = (s) => (m.alleHerkunft ? [...s.ids, ...s.weitere] : s.ids);
  const filter = (id, s) => ({ id, value: spanne(s), disabled: false });
  const stats = [];
  if (m.mindestens) {
    stats.push({ type: 'count', value: { min: m.mindestens }, filters: m.stats.flatMap((s) => alleIds(s).map((id) => filter(id, s))) });
  } else {
    stats.push({ type: 'and', filters: m.stats.filter((s) => alleIds(s).length === 1).map((s) => filter(alleIds(s)[0], s)) });
    for (const s of m.stats) if (alleIds(s).length > 1) stats.push({ type: 'count', value: { min: 1 }, filters: alleIds(s).map((id) => filter(id, s)) });
  }
  return { query: { status: { option: m.handel }, ...(m.gegenstand ? { type: m.gegenstand.typ, ...(m.gegenstand.name ? { name: m.gegenstand.name } : {}) } : {}), stats, ...(Object.keys(filters).length ? { filters } : {}) }, sort: { price: 'asc' } };
}

export const suchlink = (liga, maske) => handelsadresse(liga, anfrage(maske));

const KLASSEN = {
  'weapon.bow': ['Bow'], 'weapon.crossbow': ['Crossbow'], 'weapon.spear': ['Spear'], 'weapon.warstaff': ['Warstaff'], 'weapon.staff': ['Staff'], 'weapon.wand': ['Wand'], 'weapon.sceptre': ['Sceptre'],
  'weapon.onemace': ['One Hand Mace'], 'weapon.twomace': ['Two Hand Mace'], 'weapon.onesword': ['One Hand Sword'], 'weapon.twosword': ['Two Hand Sword'], 'weapon.oneaxe': ['One Hand Axe'], 'weapon.twoaxe': ['Two Hand Axe'],
  'weapon.dagger': ['Dagger'], 'weapon.trap': ['TrapTool'], 'weapon.flail': ['Flail'], 'weapon.talisman': ['Talisman'],
  'armour.helmet': ['Helmet'], 'armour.chest': ['Body Armour'], 'armour.gloves': ['Gloves'], 'armour.boots': ['Boots'], 'armour.shield': ['TowerShield', 'Targe', 'CrestShield', 'Buckler'], 'armour.towershield': ['TowerShield'],
  'armour.targe': ['Targe'], 'armour.crestshield': ['CrestShield'], 'armour.buckler': ['Buckler'], 'armour.focus': ['Focus'], 'armour.quiver': ['Quiver'],
  'accessory.ring': ['Ring'], 'accessory.amulet': ['Amulet'], 'accessory.belt': ['Belt'], jewel: ['Jewel'], 'flask.life': ['LifeFlask'], 'flask.mana': ['ManaFlask'], 'flask.charm': ['UtilityFlask'], 'map.waystone': ['Map'], 'map.tablet': ['TowerAugmentation'],
};
export const klassenZu = (art) => KLASSEN[art] ?? Object.entries(KLASSEN).filter(([id]) => id.startsWith(`${art}.`)).flatMap(([, k]) => k);

const ZAHL = '[+-]?(?:\\([+-]?[\\d.]+[-–][+-]?[\\d.]+\\)|[\\d.]+)';

const musterZuStat = new Map();
const statMuster = (en) => {
  if (!musterZuStat.has(en)) musterZuStat.set(en, new RegExp(`^${en.split('#').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(`(${ZAHL})`)}$`, 'i'));
  return musterZuStat.get(en);
};

/**
 * Möglicher Bereich einer Eigenschaft: "+(30-40) to Spirit" mit "# to Spirit" ergibt [30, 40]. Bei "# bis #" zählt
 * wie im Handel der Durchschnitt. [] ohne Zahl, null, wenn der Text nicht passt.
 */
export function wertebereich(modtext, en) {
  const m = statMuster(en).exec(modtext.replace(/\s*\n\s*/g, ' / ').trim());
  if (!m) return null;
  if (m.length === 1) return [];
  const werte = m.slice(1).map((w) => {
    const minus = /^-\(/.test(w) ? -1 : 1;
    const b = /\(([+-]?[\d.]+)[-–]([+-]?[\d.]+)\)/.exec(w);
    return (b ? [Number(b[1]) * minus, Number(b[2]) * minus] : [Number(w), Number(w)]).sort((x, y) => x - y);
  });
  return [0, 1].map((n) => werte.reduce((s, w) => s + w[n], 0) / werte.length);
}

/** Passt eine Eigenschaft auf "# to Spirit" und den gewünschten Wert? Bei Bereichen reicht es, wenn er möglich ist. */
export function statPasst(modtext, stat) {
  const b = wertebereich(modtext, stat.en);
  if (!b) return false;
  return !b.length || ((stat.min === null || b[1] >= stat.min) && (stat.max === null || b[0] <= stat.max));
}

/** Diese Werte hat jedes Stück für sich, die Preisliste kennt sie nicht. Gemmen- und Wegsteinstufe hat kein Unique. */
export const JE_STUECK = ['stufe', 'fassungen', 'qualitaet'];

/** Was ein Unique bei einem Wert der Maske haben kann, als [von, bis]; null, wenn es ihn nicht hat. Wille steht oft nur als Eigenschaft da. */
export function spanneVon(i, id) {
  if (i.spannen?.[id]) return i.spannen[id];
  if (id !== 'spirit') return null;
  return [...i.mods.implizit, ...i.mods.explizit].map((m) => wertebereich(m.text, '# to Spirit')).find((b) => b?.length) ?? null;
}
/** Bei Spannen reicht es, wenn der gewünschte Wert möglich ist. */
function wertPasst(i, id, { min, max }) {
  const s = spanneVon(i, id);
  return Boolean(s) && (min === null || s[1] >= min) && (max === null || s[0] <= max);
}

/** Uniques aus der Preisliste, die zur Maske passen. null, wenn eine andere Seltenheit gesucht wird. */
export function passendeUniques(uniques, maske, kurse) {
  const m = pruefeMaske(maske);
  if ((m.seltenheit && m.seltenheit !== 'unique') || (m.gegenstand && !m.gegenstand.name)) return null;
  const klassen = m.art ? klassenZu(m.art) : null;
  const level = m.werte.bedarf;
  const kurs = kurse[m.preis.waehrung || 'exalted'];
  const maxPreis = m.preis.max !== null && kurs > 0 ? m.preis.max / kurs : null;
  return uniques.filter((i) => {
    if (m.gegenstand && (i.name !== m.gegenstand.name || i.basis !== m.gegenstand.typ)) return false;
    if (klassen && !klassen.includes(i.klasse)) return false;
    if (level && ((level.min !== null && i.stufe < level.min) || (level.max !== null && i.stufe > level.max))) return false;
    if (Object.entries(m.werte).some(([id, w]) => id !== 'bedarf' && !JE_STUECK.includes(id) && !wertPasst(i, id, w))) return false;
    if (m.verderbt && String(i.verderbt) !== m.verderbt) return false;
    if (maxPreis !== null && i.preis > maxPreis) return false;
    const mods = [...i.mods.implizit, ...i.mods.explizit].map((x) => x.text);
    const treffer = m.stats.filter((s) => s.en && mods.some((t) => statPasst(t, s))).length;
    return treffer >= (m.mindestens ?? m.stats.length);
  });
}

/**
 * Uniques, denen nur die gewünschten Mindestwerte fehlen, die nächsten zuerst. Die Preisliste kennt die normalen Werte,
 * einzelne Stücke liegen darüber: Ein verderbter Dolch mit "Adds 33 to 78 Physical Damage" hat 406 statt 121 DPS.
 */
export function knappDaneben(uniques, maske, kurse) {
  const m = pruefeMaske(maske);
  const soll = Object.entries(m.werte).filter(([id, w]) => id !== 'bedarf' && !JE_STUECK.includes(id) && w.min > 0);
  if (!soll.length) return [];
  const werte = Object.fromEntries(Object.entries(m.werte).filter(([id]) => !soll.some(([x]) => x === id)));
  const naehe = (i) => Math.min(...soll.map(([id, w]) => (spanneVon(i, id)?.[1] ?? 0) / w.min));
  return (passendeUniques(uniques, { ...m, werte }, kurse) ?? []).map((i) => [naehe(i), i]).filter(([n]) => n > 0 && n < 1).sort(([a], [b]) => b - a).map(([, i]) => i);
}

/** Die genaueste Art der Suchmaske zu einer Klasse der Spieldaten. */
export const artZuKlasse = (klasse) => Object.entries(KLASSEN).find(([, k]) => k.length === 1 && k[0] === klasse)?.[0] ?? null;

export const SORTIERUNG = {
  billig: [T('Günstigste zuerst'), (a, b) => a.preis - b.preis],
  teuer: [T('Teuerste zuerst'), (a, b) => b.preis - a.preis],
  level: [T('Höchstes Level zuerst'), (a, b) => b.stufe - a.stufe || a.preis - b.preis],
};
