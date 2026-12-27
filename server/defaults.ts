import type { Settings } from '../shared/types.ts';

export const DEFAULT_SETTINGS: Settings = {
  home: { name: 'Meppen', lat: 52.6906, lon: 7.291 },
  radiusKm: 30,
  hideClash: false,
  children: [],
  sources: { events: true, waslosin: true, pois: true, places: true },
  hidden: [],
  calendar: { mode: 'off', username: '', icsUrls: [], available: [], selected: [] },
  // Orte, die in keiner offenen Datenquelle stehen. Zeiten: wildlands.nl und emsflower.de, Dezember 2026.
  places: [
    {
      id: 'wildlands', title: 'Wildlands Adventure Zoo', city: 'Emmen (NL)', street: 'Raadhuisplein 99',
      lat: 52.7819, lon: 6.8889, setting: 'mixed', category: 'tiere', hours: ['10:00', '17:00'],
      exceptions: [
        { from: '12-31', to: '12-31', hours: null },
        { from: '01-01', to: '01-01', hours: null },
        { from: '2026-12-25', to: '2026-12-25', hours: ['11:00', '16:00'] },
        { from: '2026-12-18', to: '2027-01-03', hours: ['11:00', '21:00'] },
      ],
      url: 'https://www.wildlands.nl/praktische-info', price: 'Mit Jahreskarte frei',
      note: 'Tiere, große Tropenhalle und überdachte Bereiche.', enabled: true,
    },
    {
      id: 'emsflower', title: 'Emsflower Erlebnispark', city: 'Emsbüren', street: 'Carl-von-Linné-Straße 1',
      lat: 52.3619, lon: 7.2675, setting: 'indoor', category: 'park', hours: ['10:00', '18:00'],
      exceptions: [
        { from: '12-24', to: '12-25', hours: null },
        { from: '12-31', to: '12-31', hours: null },
        { from: '01-01', to: '01-01', hours: null },
      ],
      url: 'https://www.emsflower.de/de/besucher', price: 'Erwachsene 13 €, Kinder 3–11 Jahre 9 €, unter 3 frei (online)',
      note: 'Tropische Gärten und Spielbereich unter Glas.', enabled: true,
    },
  ],
};
