const RUSSIA_BBOX = '19,41,180,82';

export async function geocodeRussiaAddress(city, address) {
  const q = `${address}, ${city}, Россия`.trim();
  if (!q || q.length < 5) return null;
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '1');
  url.searchParams.set('bbox', RUSSIA_BBOX);
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const feature = data.features?.[0];
  if (!feature) return null;
  if (feature.properties?.countrycode && feature.properties.countrycode !== 'RU') return null;
  const [lng, lat] = feature.geometry.coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}
