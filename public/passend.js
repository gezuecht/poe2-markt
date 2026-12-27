// Was passt zu welcher Klasse und Fertigkeit? Reine Logik ohne Oberfläche.
import { klassenZu } from './suche.js';
import { T } from './sprache.js';

const ELEMENTAR = true;
/** Schlagwort -> [deutscher Name, Muster in den englischen Eigenschaften, Gewicht, elementar?] */
const TAGS = {
  fire: [T('Feuer'), /\bfire\b|ignit|burning/i, 3, ELEMENTAR], cold: [T('Kälte'), /\bcold\b|chill|freez|frozen/i, 3, ELEMENTAR], lightning: [T('Blitz'), /lightning|shock|electrocut/i, 3, ELEMENTAR],
  chaos: ['Chaos', /\bchaos\b|poison|wither/i, 3, ELEMENTAR], physical: [T('Physisch'), /\bphysical\b|bleed|impale/i, 2, ELEMENTAR],
  minion: [T('Kreaturen'), /minion|companion|skelet|zombie|spectre/i, 3], undead: [T('Untote'), /undead|skelet|zombie|spectre/i, 3], companion: [T('Gefährte'), /companion/i, 3],
  shapeshift: [T('Gestaltwandlung'), /shapeshift/i, 3], wyvern: ['Wyvern', /wyvern/i, 4], bear: [T('Bär'), /\bbear\b/i, 4], wolf: ['Wolf', /\bwol(f|ves)\b/i, 4],
  projectile: [T('Projektil'), /projectile|\barrows?\b|pierc/i, 2], ammunition: [T('Munition'), /\bbolts?\b|reload/i, 2], grenade: [T('Granate'), /grenade/i, 4],
  totem: ['Totem', /totem/i, 4], trap: [T('Falle'), /\btraps?\b/i, 4], hazard: [T('Gefahrenzone'), /hazard/i, 4], detonator: [T('Zünder'), /detonat/i, 3],
  curse: [T('Fluch'), /\bcurse/i, 4], mark: [T('Mal'), /\bmark(s|ed)?\b/i, 4], herald: [T('Herold'), /herald/i, 4], aura: ['Aura', /\baura/i, 3], banner: ['Banner', /banner/i, 4], warcry: [T('Kriegsschrei'), /warcr/i, 4],
  slam: [T('Hieb'), /\bslam|aftershock/i, 3], strike: [T('Schlag'), /\bstrike/i, 2], melee: [T('Nahkampf'), /melee/i, 2], channelling: [T('Kanalisieren'), /channel/i, 2], chaining: [T('Verketten'), /\bchain/i, 2],
  spell: [T('Zauber'), /\bspells?\b|cast speed/i, 2], attack: [T('Angriff'), /\battacks?\b/i, 1], area: [T('Fläche'), /area of effect/i, 1], remnant: [T('Überrest'), /remnant/i, 3], trigger: [T('Auslöser'), /trigger/i, 1],
  duration: [T('Dauer')], buff: [T('Stärkung')], persistent: [T('Dauerhaft'), /\bspirit\b|reserv/i, 1], sustained: [T('Anhaltend')], nova: ['Nova'], storm: [T('Sturm')], wind: ['Wind'], plant: [T('Pflanze')], bone: [T('Knochen')], orb: [T('Kugel')],
  sword: [T('Schwert')], travel: [T('Bewegung')], payoff: [T('Abschluss')], conditional: [T('Bedingt')], meta: ['Meta'], invocation: [T('Beschwörung')], stages: [T('Stufen')], repeatable: [T('Wiederholbar')], active_blocking: [T('Blocken'), /\bblock/i, 3], pack: [T('Rudel')], fragment: [T('Splitter')], merging: [T('Verschmelzen')],
};
/** Schlagwörter, nach denen sich Fertigkeiten sinnvoll filtern lassen. */
const FILTER = ['fire', 'cold', 'lightning', 'chaos', 'physical', 'wyvern', 'bear', 'wolf', 'minion', 'totem', 'trap', 'grenade', 'projectile', 'melee', 'slam', 'strike', 'spell', 'attack', 'curse', 'mark', 'herald', 'warcry', 'banner', 'persistent'];

export const tagName = (tag) => TAGS[tag]?.[0] ?? tag;
export const passendeFertigkeiten = (alle, klasse) => alle.filter((f) => f.gemmen.some((g) => klasse.gemmen.includes(g)));
export const filterTags = (fertigkeiten) => FILTER.map((t) => [t, fertigkeiten.filter((f) => f.tags.includes(t)).length]).filter(([, n]) => n > 0 && n < fertigkeiten.length);

/** Zählt, welche Schlagwörter in den Eigenschaften vorkommen. Reiner Schutz (Widerstände, erlittener Schaden) zählt bei Elementen nicht. */
export function bewerte(item, tags) {
  const mods = [...item.mods.implizit, ...item.mods.explizit].map((m) => m.text);
  const gruende = tags.filter((t) => {
    const [, muster, , elementar] = TAGS[t] ?? [];
    return muster && mods.some((m) => muster.test(m) && !(elementar && /resistance|damage taken|\btake\b|taken as|from hits|\bon you\b|\byou (are|were|cannot|can't)\b|cannot be (chilled|frozen|ignited|shocked|poisoned)|\bimmune\b/i.test(m) && !/penetrat/i.test(m)));
  });
  return { punkte: gruende.reduce((s, t) => s + TAGS[t][2], 0), gruende };
}

const RUESTUNG = ['Helmet', 'Body Armour', 'Gloves', 'Boots'];
/** Attribute, die ein Gegenstand braucht und die Klasse von sich aus kaum hat. */
export const fremdeAttribute = (item, klasse) => (item.attribute ?? []).filter((a) => !klasse.attribute.includes(a));
export const tragbar = (item, klasse) => !fremdeAttribute(item, klasse).length;

/**
 * Uniques für eine Klasse, gruppiert. Mit Schlagwörtern nur solche, deren Eigenschaften dazu passen, die besten zuerst;
 * ohne Schlagwörter zuerst die mit der höchsten Levelanforderung. Jeder Name erscheint nur einmal.
 * Mit "alleRuestung" bleibt keine Rüstung weg: "fremd" nennt die Attribute, die der Klasse dafür fehlen; ganz fremde stehen hinten.
 * Mit mehreren Fertigkeiten (Liste ihrer Schlagwörter) steht vorn, was zu den meisten davon passt; "passtZu" nennt ihre Nummern.
 */
export function uniquesFuerKlasse(uniques, klasse, level, tags = [], jeFertigkeit = [], { alleRuestung = false } = {}) {
  const waffen = klasse.waffen.flatMap(klassenZu);
  const zubehoer = klasse.zubehoer.flatMap(klassenZu);
  const gruppen = [
    [T('Waffen'), (i) => waffen.includes(i.klasse)],
    [T('Rüstung'), (i) => (RUESTUNG.includes(i.klasse) || zubehoer.includes(i.klasse)) && (alleRuestung || tragbar(i, klasse)), alleRuestung],
    [T('Schmuck'), (i) => ['Ring', 'Amulet', 'Belt'].includes(i.klasse)],
    [T('Juwelen'), (i) => i.klasse === 'Jewel'],
  ];
  const erlaubt = uniques.filter((i) => !i.verderbt && (!level || i.stufe <= level));
  const ganzFremd = (x) => x.fremd.length > 0 && x.fremd.length === x.item.attribute.length;
  return gruppen.map(([name, passt, alle]) => {
    const l = erlaubt.filter(passt).map((i) => { const w = bewerte(i, tags); return { item: i, ...w, fremd: fremdeAttribute(i, klasse), passtZu: jeFertigkeit.flatMap((t, nr) => (t.some((x) => w.gruende.includes(x)) ? [nr] : [])) }; }).filter((x) => alle || !tags.length || x.punkte > 0)
      .sort((a, b) => b.passtZu.length - a.passtZu.length || b.punkte - a.punkte || ganzFremd(a) - ganzFremd(b) || b.item.stufe - a.item.stufe || a.fremd.length - b.fremd.length || a.item.preis - b.item.preis);
    const gesehen = new Set();
    return { name, treffer: l.filter((x) => !gesehen.has(x.item.name) && gesehen.add(x.item.name)) };
  }).filter((g) => g.treffer.length);
}

const NUR_AUFGEWERTET = /^Rune(forged|mastered) /; // entstehen erst durch Aufwerten, fallen nicht einfach so

/** Grundgegenstände, die zur Klasse passen, höchstes Level zuerst; bei Rüstung einer je Attributmischung. */
export function besteBasen(basen, klasse, level, klassenZuArt) {
  const passt = (b) => !NUR_AUFGEWERTET.test(b.name) && b.level && b.level <= level;
  const traegt = (b) => Object.keys(b.bedarf).every((a) => klasse.attribute.includes(a));
  const hoechste = (l, schluessel) => {
    const m = new Map();
    for (const b of l) { const s = schluessel(b); if (!m.has(s) || b.level >= m.get(s).level) m.set(s, b); }
    return [...m.values()];
  };
  const waffen = klasse.waffen.flatMap(klassenZuArt);
  const rest = [...RUESTUNG, ...klasse.zubehoer.flatMap(klassenZuArt)];
  return [...waffen.flatMap((k) => hoechste(basen.filter((b) => b.klasse === k && passt(b)), () => '')),
    ...rest.flatMap((k) => hoechste(basen.filter((b) => b.klasse === k && passt(b) && traegt(b)), (b) => Object.keys(b.werte).filter((w) => b.werte[w]).sort().join()))];
}

/** Was kommt mit den nächsten Leveln dazu? Je Level höchstens 6 Uniques, die günstigsten. */
export function levelplan(ab, weite, fertigkeiten, uniques, klasse, basen, klassenZuArt) {
  const tragbare = uniquesFuerKlasse(uniques, klasse, null).filter((g) => g.name !== T('Juwelen')).flatMap((g) => g.treffer.map((t) => t.item));
  const waffen = [...klasse.waffen, ...klasse.zubehoer].flatMap(klassenZuArt);
  return Array.from({ length: weite }, (_, i) => ab + 1 + i).map((level) => {
    const u = tragbare.filter((x) => x.stufe === level).sort((a, b) => a.preis - b.preis);
    return { level, fertigkeiten: fertigkeiten.filter((f) => f.level === level), uniques: u.slice(0, 6), mehr: Math.max(0, u.length - 6), basen: basen.filter((b) => b.level === level && waffen.includes(b.klasse) && !NUR_AUFGEWERTET.test(b.name)) };
  }).filter((s) => s.fertigkeiten.length || s.uniques.length || s.basen.length);
}
