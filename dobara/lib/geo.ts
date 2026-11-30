/** Approximate centres of Bengaluru areas, used for "nearest area" and distance-from-you. */
export const AREAS: Record<string, [number, number]> = {
  Indiranagar: [12.9784, 77.6408],
  Koramangala: [12.9352, 77.6245],
  "HSR Layout": [12.9116, 77.6389],
  Jayanagar: [12.925, 77.5938],
  Basavanagudi: [12.9422, 77.5738],
  Malleshwaram: [13.0035, 77.5647],
  Rajajinagar: [12.991, 77.5521],
  "Frazer Town": [12.9985, 77.6128],
  "Church Street": [12.9754, 77.6068],
  "BTM Layout": [12.9166, 77.6101],
  Marathahalli: [12.9569, 77.7011],
  Whitefield: [12.9698, 77.75],
};

export const AREA_NAMES = Object.keys(AREAS);

export function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearestArea(lat: number, lng: number) {
  let best = { area: AREA_NAMES[0], km: Infinity };
  for (const name of AREA_NAMES) {
    const km = haversineKm([lat, lng], AREAS[name]);
    if (km < best.km) best = { area: name, km };
  }
  return best;
}

/** Road-ish distance between the user's area and a listing's area; falls back to the listing's fixed distance. */
export function distanceFor(listingArea: string, fallbackKm: number, userArea: string) {
  const a = AREAS[userArea];
  const b = AREAS[listingArea];
  if (!a || !b) return fallbackKm;
  return Math.max(0.3, Math.round(haversineKm(a, b) * 1.3 * 10) / 10);
}
