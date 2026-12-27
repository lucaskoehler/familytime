import type { Category, Setting } from '../../shared/types.ts';

export interface RawInfo { title: string; text: string; categories: string[]; features: string[] }

const has = (list: string[], ...names: string[]) => names.some((n) => list.some((x) => x.toLowerCase() === n.toLowerCase()));

/** Titel, die für kleine Kinder nichts sind, auch wenn die Kategorie „Familie“ dransteht */
const NOT_FOR_KIDS = /sprechstunde|beratung|doppelkopf|skat(turnier|abend)|preisskat|trauer|mittagstisch|senior|yoga|kabarett|comedy|\bparty|tanzabend|stammtisch|vortrag|seminar|blutspende|ratssitzung|ausschuss|meisterschaft|weinprobe|\bbier|whisk|\bgin\b|tasting|führerschein|gottesdienst|chorprobe|klönschnack|frühstücken|klassentreffen|flow\b|community run|orgelkonzert|selbsthilfe|jugendliche und junge erwachsene|kolping|kunsthalle|männergruppe|frauengruppe/i;
const FOR_KIDS = /kinder|\bfamilien|krabbel|baby|kleinkind|eltern-kind|puppen|kasper|märchen|clown|zauber(er|ei|show|haft)|magier|bilderb(uch|ücher)|vorlese|mitmach|spielefest|spielmobil|laternen|nikolaus|osterei|ostereier|streichel|pony|bauernhof|hüpfburg|kirmes|drachenfest|schneekönigin|aladin|ganze familie/i;
const MARKET = /markt|kirmes|basar|flohmarkt/i;

/** Ausdrückliche Mindestaltersangabe, z. B. „ab 6 Jahren“ */
export function minAge(text: string): number | undefined {
  const m = text.match(/(?:ab|für kinder ab|from)\s+(\d{1,2})\s*(?:jahre|j\.|years)/i)
    ?? text.match(/(\d{1,2})\s*(?:-|–|bis|und)\s*\d{1,2}\s*(?:jahre|j\.)/i);
  return m ? Number(m[1]) : undefined;
}

const ages = (text: string): number[] => [
  ...[...text.matchAll(/\bab\s+(\d{1,2})\s*(?:jahre|j\.)/gi)].map((m) => Number(m[1])),
  ...[...text.matchAll(/(\d{1,2})\s*(?:-|–|bis|und)\s*\d{1,2}\s*(?:jahre|j\.)/gi)].map((m) => Number(m[1])),
];

/**
 * Ab welchem Alter ein Ausflugsziel überhaupt etwas bietet. Es zählt das jüngste genannte Angebot.
 * In Preislisten nur, wenn dort Angebote stehen: „Kinder 4–17 Jahre 1,50 €“ neben „Erwachsene“ ist ein Tarif, keine Grenze.
 */
export function placeMinAge(r: RawInfo, prices = ''): number | undefined {
  if (r.features.some((f) => /für Kinder \((0-3|3-6|jedes)/.test(f)) || /kleinkind|krabbel|die kleinsten|für die kleinen/i.test(r.text)) return undefined;
  const offers = /erwachsene|eintritt|\bfrei\b|unter \d|tageskarte/i.test(prices) ? '' : prices;
  const all = ages(`${r.title} ${r.text} ${offers}`).filter((a) => a < 19);
  return all.length ? Math.min(...all) : undefined;
}

/** 0 = nicht vorschlagen, sonst je höher, desto passender */
export function kidScore(r: RawInfo, oldest: number): number {
  if (has(r.features, 'abgesagt') || /abgesagt|ausverkauft/i.test(r.title)) return 0;
  const small = has(r.features, 'für Kinder (0-3 Jahre)', 'für Kinder (3-6 Jahre)', 'für Kinder (jedes Alter)');
  if (NOT_FOR_KIDS.test(r.title)) return 0;
  if (has(r.categories, 'Party', 'Nachtleben', 'Party und Nachtleben', 'Politik und Verwaltung', 'Comedy') && !small && !FOR_KIDS.test(r.title)) return 0;
  const age = minAge(`${r.title} ${r.text.slice(0, 1500)}`);
  if (age !== undefined && age > Math.max(oldest, 1) && age < 19) return 0;

  let s = 0;
  if (small) s += 30;
  if (FOR_KIDS.test(r.title)) s += 24;
  if (has(r.categories, 'Familien/Kinder', 'Kinderkonzert', 'Familien/Kinder sonstige')) s += 24;
  else if (has(r.categories, 'Familie, Kinder und Jugendliche')) s += 8;
  if (has(r.features, 'für Familien', 'Zielgruppe Familien')) s += 10;
  if (has(r.features, 'Kinderwagentauglich')) s += 4;
  const market = MARKET.test(r.title) || has(r.categories, 'Weihnachtsmarkt', 'Wochenmarkt', 'Volksfest', 'Kirmes');
  if (market) s += 14;
  if (has(r.features, 'Zielgruppe Erwachsene') && !small && !market) s -= 8;
  // Kunstausstellungen tragen oft pauschal „für Familien“
  if (/ausstellung|gemälde|vernissage/i.test(r.title) && !FOR_KIDS.test(r.title) && !/weihnacht|advent|oster/i.test(r.title)) s -= 25;
  // Die Sammelkategorie „Familie, Kinder und Jugendliche“ allein reicht nicht, sie klebt auch an Weinabenden
  return s < 14 ? 0 : Math.min(50, s);
}

export function settingOf(r: RawInfo): Setting {
  const open = has(r.features, 'Open Air');
  const roof = has(r.features, 'Schlechtwetterangebot');
  if (open && roof) return 'mixed';
  if (open) return 'outdoor';
  if (roof) return 'indoor';
  if (MARKET.test(r.title) && !/halle|hallen|indoor/i.test(r.title)) return 'outdoor';
  if (/weihnachtsbühne|wanderung|spaziergang|radtour|open.?air|leuchten|laternen/i.test(r.title)) return 'outdoor';
  if (has(r.categories, 'Theater', 'Kinderkonzert', 'Oper', 'Konzert', 'Ausstellung', 'Musiktheater', 'Kino', 'Museum')) return 'indoor';
  if (/krabbelgruppe|bilderbuch|vorlese|theater|bibliothek/i.test(`${r.title} ${r.text.slice(0, 200)}`)) return 'indoor';
  if (has(r.features, 'für jedes Wetter')) return 'mixed';
  return 'unknown';
}

export function categoryOf(r: RawInfo): Category {
  const t = r.title;
  if (/krabbel|eltern-kind|spielgruppe/i.test(t)) return 'treff';
  if (/bühne|theater|zauber|magier|clown|kasper|konzert|musical|schneekönigin|kino/i.test(t) || has(r.categories, 'Theater', 'Kinderkonzert', 'Show', 'Bühnenkunst', 'Musik')) return 'buehne';
  if (MARKET.test(t) || has(r.categories, 'Markt')) return 'markt';
  if (/wander|natur|wald|moor/i.test(t)) return 'natur';
  if (/museum|ausstellung/i.test(t) || has(r.categories, 'Ausstellung')) return 'museum';
  return 'fest';
}
