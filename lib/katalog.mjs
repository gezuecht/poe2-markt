// Preiskatalog aus der dokumentierten poe.ninja-API (https://poe.ninja/docs/api).
import path from 'node:path';
import { holeJson, mitGrenze } from './netz.mjs';
import { PREISE } from './projekt.mjs';
import { uebersetze } from './texte.mjs';

export const NINJA = 'https://poe.ninja/poe2/api/economy';
const REPOE = 'https://repoe-fork.github.io/poe2';
const MINUTE = 60_000;
/** Der Sammelstand soll stündlich kommen, GitHub lässt aber oft Läufe aus. Ist er älter, holt die App die Preise selbst. */
const frisch = (geholt) => Date.now() - geholt < 60 * MINUTE;

export const KATEGORIEN = [
  ['Currency', 'Währung', 'boerse'], ['Fragments', 'Fragmente', 'boerse'],
  ['Runes', 'Runen', 'boerse'], ['Essences', 'Essenzen', 'boerse'],
  ['Ritual', 'Omen', 'boerse'], ['UncutGems', 'Ungeschliffene Gems', 'boerse'],
  ['LineageSupportGems', 'Lineage-Gems', 'boerse'], ['SoulCores', 'Seelenkerne', 'boerse'],
  ['Idols', 'Idole', 'boerse'], ['Breach', 'Katalysatoren', 'boerse'],
  ['Delirium', 'Flüssige Emotionen', 'boerse'], ['Abyss', 'Abyss-Knochen', 'boerse'],
  ['Expedition', 'Expedition', 'boerse'], ['Verisium', 'Verisium', 'boerse'],
  ['Forgemarks', 'Forge- und Bloodmarks', 'boerse'],
  ['UniqueWeapons', 'Unique-Waffen', 'item'], ['UniqueArmours', 'Unique-Rüstung', 'item'],
  ['UniqueAccessories', 'Unique-Schmuck', 'item'], ['UniqueJewels', 'Unique-Juwelen', 'item'],
  ['UniqueFlasks', 'Unique-Flaschen', 'item'], ['UniqueCharms', 'Unique-Charms', 'item'],
  ['UniqueSanctumRelics', 'Unique-Relikte', 'item'], ['UniqueTablets', 'Unique-Tafeln', 'item'],
  ['PrecursorTablets', 'Vorläufer-Tafeln', 'item'],
].map(([id, name, art]) => ({ id, name, art }));

export const dateiname = (name) => name.replace(/[^a-z0-9_-]/gi, '_');
export const adresse = (liga, k) => `${NINJA}/${k.art === 'boerse' ? 'exchange/current/overview' : 'stash/current/item/overview'}?league=${encodeURIComponent(liga)}&type=${k.id}`;

export const AUSRUESTUNG = new Set(['Amulet', 'Belt', 'Ring', 'Body Armour', 'Boots', 'Gloves', 'Helmet', 'Buckler', 'CrestShield', 'Focus', 'Quiver', 'Targe', 'TowerShield',
  'Bow', 'Crossbow', 'Dagger', 'Flail', 'One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Sceptre', 'Spear', 'Staff', 'Talisman', 'Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Wand', 'Warstaff', 'TrapTool',
  'Jewel', 'LifeFlask', 'ManaFlask', 'UtilityFlask', 'Map', 'TowerAugmentation']);

/** Entfernt die Verweis-Klammern: "[Charm] Slots" und "[Flask|Flasks]". */
export const saeubere = (text) =>
  String(text).replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');

const zahlen = (liste) => (Array.isArray(liste) ? liste.map((z) => (Number.isFinite(z) ? z : null)) : []);

export function wandleBoerse(antwort, kategorie, namen) {
  const info = new Map((antwort.items ?? []).map((i) => [i.id, i]));
  for (const i of antwort.core?.items ?? []) if (!info.has(i.id)) info.set(i.id, i);
  return (antwort.lines ?? []).flatMap((z) => {
    const i = info.get(z.id);
    if (!i || !(z.primaryValue > 0)) return [];
    return [{
      key: `${kategorie.id}:${z.id}`, art: 'boerse', kategorie: kategorie.id,
      name: i.name, de: namen.deutsch(i.name), bild: i.image ?? null,
      preis: z.primaryValue, menge: z.volumePrimaryValue ?? 0,
      trend: z.sparkline?.totalChange ?? null, spark: zahlen(z.sparkline?.data),
    }];
  });
}

const ATTRIBUTE = { Strength: 'str', Dexterity: 'dex', Intelligence: 'int' };

const BEREICH = '(?:\\(([\\d.]+)-([\\d.]+)\\)|([\\d.]+))';
const SCHADEN = new RegExp(`^(Physical|Fire|Cold|Lightning|Chaos) Damage: ${BEREICH}-${BEREICH}$`);
const EINZELN = new RegExp(`^(Attacks per Second|Critical Hit Chance|Armour|Evasion Rating|Energy Shield|Runic Ward|Block chance|Spirit): ${BEREICH}%?$`);
const FELD = { 'Attacks per Second': 'aps', 'Critical Hit Chance': 'crit', Armour: 'ruestung', 'Evasion Rating': 'ausweichen', 'Energy Shield': 'schild', 'Runic Ward': 'runenschutz', 'Block chance': 'block', Spirit: 'spirit' };

/**
 * Werte eines Uniques als [von, bis], so wie es sie gerade zu kaufen gibt (mit Qualität und Runen). Freiwilliger Elementar- und
 * Chaosschaden stammt aus Runen: Er zählt nur beim Höchstwert und nur einmal, denn alle Elemente zugleich passen nicht in die Fassungen.
 */
export function spannen(eigenschaften = []) {
  const s = {};
  const fest = { phys: [0, 0], ele: [0, 0], chaos: [0, 0] };
  const rune = { ele: 0, chaos: 0 };
  for (const p of eigenschaften) {
    const text = saeubere(p.text);
    const zahl = (m, i) => (m[i + 2] ? [Number(m[i + 2]), Number(m[i + 2])] : [Number(m[i]), Number(m[i + 1])]);
    const d = SCHADEN.exec(text);
    if (d) {
      const [a, b] = [zahl(d, 2), zahl(d, 5)];
      const art = d[1] === 'Physical' ? 'phys' : d[1] === 'Chaos' ? 'chaos' : 'ele';
      const [von, bis] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (!p.optional) { fest[art][0] += von; fest[art][1] += bis; } else if (art === 'phys') fest.phys[1] += bis; else rune[art] = Math.max(rune[art], bis);
      continue;
    }
    const e = EINZELN.exec(text);
    if (e) { const [von, bis] = zahl(e, 2); s[FELD[e[1]]] = [p.optional ? 0 : von, bis]; }
  }
  if (s.aps) {
    const mal = (von, bis) => (bis > 0 ? [von * s.aps[0], bis * s.aps[1]].map((x) => Math.round(x * 10) / 10) : undefined);
    s.pdps = mal(...fest.phys); s.edps = mal(fest.ele[0], fest.ele[1] + rune.ele);
    s.dps = mal(fest.phys[0] + fest.ele[0] + fest.chaos[0], fest.phys[1] + fest.ele[1] + fest.chaos[1] + Math.max(rune.ele, rune.chaos));
  }
  return s;
}

export function wandleItems(antwort, kategorie, namen, deutsch = () => null) {
  const mod = (m) => ({ text: saeubere(m.text).replace(/\r/g, ''), de: deutsch(m.text), ...(m.optional ? { optional: true } : {}) });
  return (antwort.lines ?? []).flatMap((z) => {
    if (!(z.primaryValue > 0)) return [];
    const zusatz = [z.variant, z.corrupted ? 'verderbt' : null].filter(Boolean).join(', ');
    return [{
      key: `${kategorie.id}:${z.id}`, art: 'item', kategorie: kategorie.id,
      name: z.name, de: namen.deutsch(z.name),
      basis: z.baseType && z.baseType !== z.name ? z.baseType : null,
      basisDe: z.baseType && z.baseType !== z.name ? namen.deutsch(z.baseType) : null,
      klasse: namen.klasse?.(z.baseType) ?? null, zusatz, verderbt: Boolean(z.corrupted), bild: z.icon ?? null, preis: z.primaryValue,
      angebote: z.listingCount ?? 0, stufe: z.levelRequired ?? null,
      trend: z.sparkLine?.totalChange ?? null, spark: zahlen(z.sparkLine?.data),
      attribute: (z.requirementModifiers ?? []).flatMap((m) => ATTRIBUTE[/^\[?(\w+)/.exec(m.text)?.[1]] ?? []),
      spannen: spannen(z.propertyModifiers),
      mods: { implizit: (z.implicitModifiers ?? []).map(mod), explizit: (z.explicitModifiers ?? []).map(mod) },
    }];
  });
}

/**
 * Neue Ligen rechnen in Divine, Standard und Hardcore in Exalted. Alles wird auf
 * Divine gebracht. Ergebnis: { faktor, kurse } oder null, wenn der Divine-Kurs fehlt.
 */
export function leitwaehrung(core) {
  const r = core?.rates ?? {};
  if (core?.primary === 'divine') return { faktor: 1, kurse: { divine: 1, exalted: r.exalted ?? null, chaos: r.chaos ?? null } };
  if (!(r.divine > 0)) return null;
  const kurse = { divine: 1, exalted: null, chaos: null };
  for (const w of ['exalted', 'chaos']) {
    if (core.primary === w) kurse[w] = 1 / r.divine;
    else if (r[w] > 0) kurse[w] = r[w] / r.divine;
  }
  return { faktor: r.divine, kurse };
}

export class Katalog {
  /** "woerterbuch" liefert die Übersetzungen der Eigenschaften, siehe stats.mjs. "preise" ist die Adresse des Sammelstands, siehe projekt.mjs. */
  constructor(datenOrdner, woerterbuch = async () => null, preise = PREISE) {
    this.preise = preise;
    this.woerterbuch = woerterbuch;
    this.cache = path.join(datenOrdner, 'cache');
    this.laufend = new Map();
    this.namen = null;
  }

  datei(name) { return path.join(this.cache, `${dateiname(name)}.json`); }

  async ligen() {
    const stand = this.preise ? (await holeJson(`${this.preise}/ligen.json`, { datei: this.datei('ligen_sammelstand'), maxAlterMs: 60 * MINUTE })).daten : null;
    if (stand && frisch(stand.geholt)) return this.#ligenliste(stand.daten);
    const r = await holeJson(`${NINJA}/leagues`, { datei: this.datei('ligen'), maxAlterMs: 60 * MINUTE });
    if (r.veraltet && stand) return this.#ligenliste(stand.daten);
    if (!r.daten) throw new Error(`Ligen nicht abrufbar: ${r.fehler}`);
    return this.#ligenliste(r.daten);
  }

  #ligenliste(daten) { return daten.map((l) => ({ id: l.id, name: l.name })); }

  /** Namenslisten von RePoE: Metadaten-ID <-> englischer Name -> deutscher Name. */
  async ladeNamen() {
    if (this.namen) return this.namen;
    const woche = 7 * 24 * 60 * MINUTE;
    const hole = (pfad, name) => holeJson(`${REPOE}/${pfad}`, { datei: this.datei(name), maxAlterMs: woche });
    const [en, de, ude] = await Promise.all([
      hole('base_items.min.json', 'namen_en'), hole('German/base_items.min.json', 'namen_de'),
      hole('German/uniques.min.json', 'uniques_de'),
    ]);
    const deutsch = new Map();
    const handel = { basen: {}, uniques: {} }; // für Links zur deutschen Handelsseite, auch gleichlautende Namen
    const nameZuId = new Map();
    const basen = new Map();
    const klassen = new Map();
    for (const [id, b] of Object.entries(en.daten ?? {})) {
      if (!b?.name) continue;
      if (!nameZuId.has(b.name)) { nameZuId.set(b.name, []); klassen.set(b.name, b.item_class); }
      nameZuId.get(b.name).push(id);
      const d = de.daten?.[id]?.name;
      if (d && d !== b.name && !deutsch.has(b.name)) deutsch.set(b.name, d);
      if (d && (b.release_state === 'released' || !handel.basen[b.name])) handel.basen[b.name] = d;
      if (AUSRUESTUNG.has(b.item_class) && b.release_state === 'released' && !b.name.includes('[')) basen.set(b.name, d && d !== b.name ? d : null);
    }
    for (const u of Object.values(ude.daten ?? {})) {
      if (!u?.id || !u.name) continue;
      handel.uniques[u.id] = u.name;
      if (u.name !== u.id) deutsch.set(u.id, u.name);
    }
    const namen = { handel, deutsch: (n) => deutsch.get(n) ?? null, ids: (n) => nameZuId.get(n) ?? [], klasse: (n) => klassen.get(n) ?? null, basen: [...basen].map(([name, de]) => ({ name, de })) };
    if (en.daten && de.daten && ude.daten) this.namen = namen; // sonst beim nächsten Mal erneut versuchen
    return namen;
  }

  lade(liga) {
    if (!this.laufend.has(liga)) {
      this.laufend.set(liga, this.#lade(liga).finally(() => this.laufend.delete(liga)));
    }
    return this.laufend.get(liga);
  }

  /** Je Kategorie die Antwort aus dem Sammelstand der Projektseite (werkzeug/preise.mjs), sonst direkt von poe.ninja. */
  async #antworten(liga) {
    const stand = this.preise ? await this.#sammelstand(liga) : [];
    return mitGrenze(KATEGORIEN, 3, async (k, n) => {
      if (stand[n] && !stand[n].veraltet) return stand[n];
      const direkt = await holeJson(adresse(liga, k), { datei: this.datei(`${liga}_${k.id}`), maxAlterMs: 20 * MINUTE });
      return direkt.veraltet && (stand[n]?.geholt ?? 0) > (direkt.geholt ?? 0) ? stand[n] : direkt; // ohne Netz zählt der neuere alte Stand
    });
  }

  async #sammelstand(liga) {
    const r = await holeJson(`${this.preise}/${dateiname(liga)}.json`, { datei: this.datei(`${liga}_sammelstand`), maxAlterMs: 20 * MINUTE });
    return KATEGORIEN.map((k) => {
      const { geholt = null, daten = null } = r.daten?.kategorien?.[k.id] ?? {};
      return { daten, geholt, veraltet: !frisch(geholt), fehler: r.fehler ?? 'kein neuer Stand' };
    });
  }

  async #lade(liga) {
    const [namen, buch] = await Promise.all([this.ladeNamen(), this.woerterbuch().catch(() => null)]);
    const deutsch = buch ? (text) => uebersetze(text, buch) : undefined;
    const fehler = [];
    let kurse = null;
    let stand = null;
    const antworten = await this.#antworten(liga);
    const items = KATEGORIEN.flatMap((k, n) => {
      const r = antworten[n];
      if (r.veraltet) fehler.push({ kategorie: k.name, grund: r.fehler, alterStand: Boolean(r.daten) });
      if (!r.daten) return [];
      if (!r.daten.lines?.length) return []; // in dieser Liga wird davon nichts gehandelt
      const leit = leitwaehrung(r.daten.core);
      if (!leit) {
        fehler.push({ kategorie: k.name, grund: 'kein Divine-Kurs', alterStand: false });
        return [];
      }
      stand = stand === null ? r.geholt : Math.min(stand, r.geholt);
      if (k.id === 'Currency') kurse = leit.kurse;
      const neue = k.art === 'boerse' ? wandleBoerse(r.daten, k, namen) : wandleItems(r.daten, k, namen, deutsch);
      for (const i of neue) { i.preis *= leit.faktor; if (i.art === 'boerse') i.menge *= leit.faktor; }
      return neue;
    });
    return {
      liga, stand, fehler,
      kurse: kurse ?? { divine: 1, exalted: null, chaos: null },
      items,
    };
  }
}
