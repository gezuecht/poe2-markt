// Klassen, Aufstiegsklassen und Fertigkeiten aus den Spieldaten (RePoE), fertig aufbereitet auf der Platte abgelegt.
import { Aufbereitet, bildadresse, klartext } from './aufbereitet.mjs';
import { Satzbau } from './texte.mjs';

/** Gemmenstufe -> nötiges Charakterlevel (geprüft an PoE2DB, 26.12.2026). */
const LEVEL = [1, 1, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58];

/** Zuordnung nach den Startwaffen der Spieldaten. "gemmen" sind die Reiter beim Gemmenschneiden. */
const KLASSEN = [
  ['Warrior', ['str'], ['Mace'], ['weapon.onemace', 'weapon.twomace'], ['armour.towershield']],
  ['Ranger', ['dex'], ['Bow'], ['weapon.bow'], ['armour.quiver']],
  ['Huntress', ['dex'], ['Spear'], ['weapon.spear'], ['armour.buckler']],
  ['Witch', ['int'], ['Occult'], ['weapon.wand', 'weapon.sceptre', 'weapon.staff'], ['armour.focus']],
  ['Sorceress', ['int'], ['Elemental'], ['weapon.staff', 'weapon.wand'], ['armour.focus']],
  ['Mercenary', ['str', 'dex'], ['Crossbow'], ['weapon.crossbow'], []],
  ['Duelist', ['str', 'dex'], ['Sword'], ['weapon.onesword', 'weapon.twosword'], ['armour.targe']],
  ['Monk', ['dex', 'int'], ['Quarterstaff'], ['weapon.warstaff'], []],
  ['Shadow', ['dex', 'int'], ['Dagger & Trap'], ['weapon.dagger', 'weapon.trap'], []],
  ['Druid', ['str', 'int'], ['Primal'], ['weapon.talisman', 'weapon.staff'], []],
];

/** Angriffe, die Waffe, Schild oder Gestalt von selbst mitbringen (dafür gibt es keine ungeschliffene Gemme). */
const VON_SELBST = {
  Warrior: ['Gem/SkillGemPlayerDefault2HMace', 'Gem/SkillGemShieldBlock'], Ranger: ['Gem/SkillGemPlayerDefaultBow'],
  Huntress: ['Gem/SkillGemPlayerDefaultSpear', 'Gem/SkillGemPlayerDefaultSpearThrow', 'Gem/SkillGemParry'], Mercenary: ['Gem/SkillGemPlayerDefaultCrossbow'],
  Duelist: ['Gem/SkillGemPlayerDefault1HSword', 'Gem/SkillGemParrySword'], Monk: ['Gem/SkillGemPlayerDefaultQuarterstaff', 'Gem/SkillGemPlayerDefaultUnarmed'],
  Shadow: ['Gem/SkillGemPlayerDefaultDagger', 'Gem/SkillGemParryDagger', 'Gems/SkillGemShrapnelTrap'], Druid: ['Gems/SkillGemRend', 'Gems/SkillGemBearMaul', 'Gem/SkillGemWolfShred'],
};

const bild = (dds) => (dds ? bildadresse(dds.startsWith('Art/') ? dds : `Art/2DArt/SkillIcons/${dds}`) : null);

/** Reine Umwandlung der RePoE-Dateien. Namen gibt es immer in beiden Sprachen, Texte in der gewählten: "fertigkeitenText" und "baumText" sind die Dateien dazu. */
export function baueKlassen({ charaktere, charaktereDe, aufstieg, aufstiegDe, gemmen, gemmenDe, fertigkeitenText, baumText, satzbau, sprache = 'de' }) {
  const gemmenText = sprache === 'en' ? gemmen : gemmenDe;
  const aufstiegText = sprache === 'en' ? aufstieg : aufstiegDe;
  const beschreibung = (gemme) => klartext(fertigkeitenText[gemme?.grants_skills?.[0]]?.active_skill?.description);
  const talente = new Map();
  for (const p of Object.values(baumText.passives)) {
    if (!p.ascendancy || !(p.is_notable || p.is_keystone) || /^\[|DNT/.test(p.name)) continue;
    const { texte } = satzbau.schreibe(p.stats);
    const gemme = p.granted_skill ? gemmenText[p.granted_skill] : null;
    if (gemme) texte.unshift(`${sprache === 'en' ? `Grants the skill “${gemme.base_item.display_name}”` : `Gewährt die Fertigkeit „${gemme.base_item.display_name}“`}${beschreibung(gemme) ? `: ${beschreibung(gemme)}` : ''}`);
    if (!talente.has(p.ascendancy)) talente.set(p.ascendancy, []);
    talente.get(p.ascendancy).push({ name: p.name, bild: bild(p.icon), texte });
  }

  const klassen = KLASSEN.flatMap(([name, attribute, gemmenarten, waffen, zubehoer]) => {
    const n = charaktere.findIndex((c) => c.name === name);
    if (n < 0) return [];
    const auf = Object.entries(aufstieg).filter(([id, a]) => id.replace(/\d.*$/, '') === name && !a.disabled && !a.name.startsWith('[') && !a.overrides_ascendancy)
      .map(([id, a]) => ({ id, name: a.name, de: aufstiegDe[id]?.name ?? a.name, spruch: klartext(aufstiegText[id]?.flavour_text), farbe: /^\d+,\d+,\d+$/.test(a.flavour_text_colour) ? `rgb(${a.flavour_text_colour})` : null, talente: talente.get(id) ?? [],
        auch: Object.values(aufstieg).filter((x) => [x.overrides_ascendancy].flat()[0] === id).map((x) => x.name) })); // andere Fassung derselben Klasse, z. B. „Abyssal Lich“
    return [{ id: name, name, de: charaktereDe[n]?.name ?? name, attribute, gemmen: gemmenarten, waffen, zubehoer, aufstieg: auf }];
  });

  // Alle Hilfsgemmen, nicht nur die empfohlenen: Builds aus Path of Building benutzen auch andere.
  const helfer = Object.fromEntries(Object.entries(gemmen).filter(([, g]) => g.gem_type === 'support' && g.base_item.release_state === 'released')
    .map(([s, g]) => [s, { name: g.base_item.display_name, de: gemmenDe[s]?.base_item.display_name ?? null, stufe: g.crafting_level || null, text: klartext(gemmenText[s]?.support_text), bild: bild(g.icon_dds_file) }]));
  const fertigkeit = (id, g, vonSelbst = false) => {
    const empfohlen = (g.recommended_supports ?? []).filter((s) => helfer[s] && !gemmen[s].is_lineage);
    return {
      id, name: g.base_item.display_name, de: gemmenDe[id]?.base_item.display_name ?? null, stufe: vonSelbst ? null : g.crafting_level, level: vonSelbst ? null : LEVEL[g.crafting_level] ?? null, vonSelbst,
      dauerhaft: g.gem_type === 'spirit' || g.tags.includes('persistent'), gemmen: g.crafting_types ?? [], waffen: fertigkeitenText[g.grants_skills[0]]?.active_skill?.weapon_restrictions ?? [],
      tags: g.tags.filter((t) => !['grants_active_skill', 'strength', 'dexterity', 'intelligence'].includes(t)), text: beschreibung(gemmenText[id]), bild: bild(g.icon_dds_file), helfer: empfohlen,
    };
  };
  for (const k of klassen) k.vonSelbst = (VON_SELBST[k.id] ?? []).map((i) => `Metadata/Items/${i}`).filter((i) => gemmen[i]?.base_item.release_state === 'released').map((i) => fertigkeit(i, gemmen[i], true));

  const gebraucht = new Set(klassen.flatMap((k) => k.gemmen));
  const fertigkeiten = Object.entries(gemmen).flatMap(([id, g]) => {
    if (g.gem_type === 'support' || g.base_item.release_state !== 'released' || !g.crafting_types?.some((t) => gebraucht.has(t))) return [];
    return [fertigkeit(id, g)];
  }).sort((a, b) => a.level - b.level || (a.de ?? a.name).localeCompare(b.de ?? b.name, 'de'));
  return { klassen, fertigkeiten, helfer };
}

export class Klassen extends Aufbereitet {
  constructor(datenOrdner, sprache = 'de', abruf = undefined) {
    const text = sprache === 'en' ? '' : 'German/';
    super(datenOrdner, sprache === 'en' ? 'klassen_en' : 'klassen', 3, async (hole) => {
      const [charaktere, charaktereDe, aufstieg, aufstiegDe, gemmen, gemmenDe, fertigkeitenText, baumText, textePassiv, texte, regeln] = await Promise.all([
        'characters', 'German/characters', 'ascendancies', 'German/ascendancies', 'skill_gems', 'German/skill_gems', `${text}skills`, `${text}passive_skill_trees/Default`,
        `${text}stat_translations/passive_skill_stat_descriptions`, `${text}stat_translations/stat_descriptions`, 'stat_value_handlers'].map(hole));
      const daten = baueKlassen({ charaktere, charaktereDe, aufstieg, aufstiegDe, gemmen, gemmenDe, fertigkeitenText, baumText, sprache, satzbau: new Satzbau([textePassiv, texte], sprache === 'en' ? 'English' : 'German', regeln) });
      if (!daten.klassen.length || !daten.fertigkeiten.length) throw new Error('Spieldaten haben ein unbekanntes Format');
      return daten;
    }, abruf);
  }
}
