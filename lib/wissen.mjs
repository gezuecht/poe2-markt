// Nachschlagewerk aus den Spieldaten: Begriffe, Runen, Währung, Grundgegenstände und mögliche Eigenschaften.
import { Aufbereitet, bildadresse, klartext } from './aufbereitet.mjs';
import { AUSRUESTUNG } from './katalog.mjs';

const OHNE_EIGENSCHAFTEN = new Set(['LifeFlask', 'ManaFlask', 'UtilityFlask', 'Map', 'TowerAugmentation']);
const unbrauchbar = (name) => !name || /\[|DNT|UNUSED|Coming Soon/i.test(name);

/** Reine Umwandlung der RePoE-Dateien. Namen gibt es in beiden Sprachen, Beschreibungen in der gewählten; "runen" ist schon die passende Datei. */
export function baueWissen({ basen, basenDe, begriffe, begriffeDe, runen, mods, modsDe, modsNachBasis, klassen, klassenDe, sprache = 'de' }) {
  const [basenText, begriffeText, modsText, klassenText] = sprache === 'en' ? [basen, begriffe, mods, klassen] : [basenDe, begriffeDe, modsDe, klassenDe];
  const begriffsliste = Object.entries(begriffeDe).flatMap(([id, b]) => {
    const de = klartext(b.term);
    const text = klartext(begriffeText[id]?.definition);
    return unbrauchbar(de) || !text || /DNT/.test(text) ? [] : [{ name: klartext(begriffe[id]?.term) || de, de, text }];
  });
  const gesehen = new Set();

  const runenliste = Object.entries(runen).flatMap(([id, r]) => {
    const b = basen[id];
    if (b?.release_state !== 'released' || unbrauchbar(b.name)) return [];
    const wirkung = Object.values(r.categories).map((k) => ({ ziel: [k.target ?? []].flat().map(klartext).join(', '), texte: [k.stat_text ?? []].flat().map(klartext).filter(Boolean) })).filter((w) => w.texte.length);
    return wirkung.length ? [{ name: b.name, de: basenDe[id]?.name ?? null, art: klartext(r.type_name), level: r.required_level ?? null, grenze: klartext(r.limit) || null, wirkung, bild: bildadresse(b.visual_identity?.dds_file) }] : [];
  });

  const material = Object.entries(basen).flatMap(([id, b]) => {
    const d = basenDe[id];
    const text = klartext(basenText[id]?.properties?.description);
    if (!['StackableCurrency', 'Omen'].includes(b.item_class) || b.release_state !== 'released' || unbrauchbar(b.name) || !text) return [];
    return [{ name: b.name, de: d?.name ?? null, text, anwendung: klartext(basenText[id].properties.directions), bild: bildadresse(b.visual_identity?.dds_file) }];
  });

  // Mögliche Eigenschaften: gleiche Gruppen und gleiche Zusammenstellungen nur einmal speichern.
  const gruppen = [];
  const saetze = [];
  const satzZuBasis = new Map();
  const nummer = (liste, merker, schluessel, wert) => { if (!merker.has(schluessel)) { merker.set(schluessel, liste.length); liste.push(wert()); } return merker.get(schluessel); };
  const gruppenNr = new Map();
  const satzNr = new Map();
  for (const arten of Object.values(modsNachBasis)) {
    for (const s of Object.values(arten)) {
      const ausruestung = s.bases.filter((id) => AUSRUESTUNG.has(basen[id]?.item_class) && !OHNE_EIGENSCHAFTEN.has(basen[id].item_class));
      if (!ausruestung.length) continue;
      const nummern = ['prefix', 'suffix'].flatMap((art) => Object.values(s.mods[art] ?? {}).flatMap((g) => {
        const ids = Object.keys(g).filter((i) => klartext(mods[i]?.text));
        if (!ids.length) return [];
        return [nummer(gruppen, gruppenNr, `${art}|${ids.join()}`, () => ({ art, stufen: ids.map((i) => [g[i], klartext(mods[i].text), klartext(modsDe[i]?.text) || null]).sort((a, b) => a[0] - b[0]) }))];
      }));
      const nr = nummer(saetze, satzNr, nummern.join(), () => nummern);
      for (const id of ausruestung) satzZuBasis.set(id, nr);
    }
  }

  const basenliste = Object.entries(basen).flatMap(([id, b]) => {
    if (!AUSRUESTUNG.has(b.item_class) || b.release_state !== 'released' || unbrauchbar(b.name) || b.tags?.includes('not_for_sale') || b.tags?.includes('demigods') || gesehen.has(b.name)) return [];
    gesehen.add(b.name);
    const p = b.properties ?? {};
    const r = b.requirements ?? {};
    const zahl = (x) => (typeof x === 'number' ? x : x?.max ?? x?.min ?? null) || undefined;
    return [{
      name: b.name, de: basenDe[id]?.name ?? null, klasse: b.item_class, level: r.level ?? null,
      bedarf: { str: r.strength || undefined, dex: r.dexterity || undefined, int: r.intelligence || undefined },
      werte: { ruestung: zahl(p.armour), ausweichen: zahl(p.evasion), schild: zahl(p.energy_shield), schaden: p.physical_damage_max ? [p.physical_damage_min, p.physical_damage_max] : undefined,
        aps: p.attack_time ? Math.round(100000 / p.attack_time) / 100 : undefined, crit: p.critical_strike_chance ? p.critical_strike_chance / 100 : undefined },
      eigen: (b.implicits ?? []).map((i) => klartext(modsText[i]?.text)).filter(Boolean), satz: satzZuBasis.get(id) ?? null, bild: bildadresse(b.visual_identity?.dds_file),
    }];
  }).sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name));

  const klassennamen = Object.fromEntries([...AUSRUESTUNG].filter((id) => klassen[id]?.name).map((id) => [id, [klartext(klassen[id].name), klartext(klassenText[id]?.name) || klartext(klassen[id].name)]]));
  const schonDa = new Set([...runenliste, ...material].map((x) => x.name));
  return { begriffe: begriffsliste.filter((b) => !schonDa.has(b.name)).sort((a, b) => a.de.localeCompare(b.de, 'de')), runen: runenliste, material, basen: basenliste.filter((b) => b.name !== 'Ring'), // "Ring" ist nur ein Platzhalter in den Spieldaten
     gruppen, saetze, klassen: klassennamen };
}

const DATEIEN = { basen: 'base_items', basenDe: 'German/base_items', begriffe: 'keywords', begriffeDe: 'German/keywords', mods: 'mods', modsDe: 'German/mods', modsNachBasis: 'mods_by_base', klassen: 'item_classes', klassenDe: 'German/item_classes' };

export class Wissen extends Aufbereitet {
  constructor(datenOrdner, sprache = 'de', abruf = undefined) {
    super(datenOrdner, sprache === 'en' ? 'wissen_en' : 'wissen', 2, async (hole) => {
      const teile = await Promise.all(Object.entries({ ...DATEIEN, runen: sprache === 'en' ? 'augments' : 'German/augments' }).map(async ([name, pfad]) => [name, await hole(pfad)]));
      const daten = baueWissen({ ...Object.fromEntries(teile), sprache });
      if (!daten.basen.length || !daten.begriffe.length) throw new Error('Spieldaten haben ein unbekanntes Format');
      return daten;
    }, abruf);
  }
}
