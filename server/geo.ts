export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** Grobe Fahrzeit mit dem Auto: Umweg-Faktor 1,3, im Schnitt 55 km/h, plus Parken */
export const driveMinutes = (distance: number): number => Math.round((distance * 1.3) / 55 * 60 / 5) * 5 + 5;
