// Links zur offiziellen Handelsseite. Die deutsche Seite erwartet deutsche Namen, intern rechnet die App mit englischen.
export const HANDELSSEITEN = ['https://de.pathofexile.com/trade2/', 'https://www.pathofexile.com/trade2/'];
let namen = null;

/** { basen: { englisch: deutsch }, uniques: { englisch: deutsch } }; ohne Namen führt der Link zur englischen Seite. */
export const setzeHandelsnamen = (n) => { namen = n; };

export function handelsadresse(liga, abfrage) {
  const a = structuredClone(abfrage);
  if (namen) {
    if (a.query.type) a.query.type = namen.basen[a.query.type] ?? a.query.type;
    if (a.query.name && namen.uniques[a.query.name]) a.query.name = namen.uniques[a.query.name];
    else if (a.query.name) {
      // Deutscher Name unbekannt: alle Uniques auf diesem Grundgegenstand zeigen, das sind nur wenige.
      delete a.query.name;
      a.query.filters ??= {};
      (a.query.filters.type_filters ??= { filters: {} }).filters.rarity = { option: 'unique' };
    }
  }
  return `${HANDELSSEITEN[namen ? 0 : 1]}search/poe2/${encodeURIComponent(liga)}?q=${encodeURIComponent(JSON.stringify(a))}`;
}
