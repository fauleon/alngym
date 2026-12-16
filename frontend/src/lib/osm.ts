// Busca de academias no OpenStreetMap, sempre a pedido do usuário.
// A localização vai uma única vez para o Overpass (raio em metros) e não é guardada.
// Sem cookies (credentials: 'omit'); no Nominatim só a origem do app vai como Referer,
// como pede a política de uso deles.

export interface OsmPlace {
  ref: string
  name: string
  address: string | null
  city: string | null
  lat: number
  lng: number
  phone: string | null
  website: string | null
  hours: string | null
  distance_m: number | null
}

interface OverpassEl {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000
  const rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(a)))
}

export function fmtDistance(m: number | null) {
  if (m === null) return ''
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`
}

export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Localização indisponível neste aparelho.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'Permissão de localização negada. Ative em Ajustes › Privacidade › Serviços de Localização, ou busque pelo nome.'
              : 'Não foi possível obter a localização agora.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 120_000 },
    )
  })
}

export async function nearbyGyms(lat: number, lng: number, radius = 3000, signal?: AbortSignal): Promise<OsmPlace[]> {
  const around = `around:${radius},${lat.toFixed(5)},${lng.toFixed(5)}`
  const query = `[out:json][timeout:20];(nwr["leisure"="fitness_centre"](${around});nwr["leisure"="sports_centre"]["sport"~"fitness|weightlifting|crossfit|multi"](${around}););out center tags 80;`
  let last: unknown = null
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!res.ok) throw new Error(`Serviço de mapas respondeu ${res.status}.`)
      const json = (await res.json()) as { elements?: OverpassEl[] }
      const seen = new Set<string>()
      const out: OsmPlace[] = []
      for (const el of json.elements ?? []) {
        const t = el.tags ?? {}
        const la = el.lat ?? el.center?.lat
        const lo = el.lon ?? el.center?.lon
        if (la == null || lo == null) continue
        const ref = `${el.type}/${el.id}`
        if (seen.has(ref)) continue
        seen.add(ref)
        const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ')
        out.push({
          ref,
          name: t.name || t.brand || 'Academia sem nome no mapa',
          address: [street, t['addr:suburb']].filter(Boolean).join(' · ') || null,
          city: t['addr:city'] || null,
          lat: la,
          lng: lo,
          phone: t.phone || t['contact:phone'] || null,
          website: t.website || t['contact:website'] || null,
          hours: t.opening_hours || null,
          distance_m: distanceM(lat, lng, la, lo),
        })
      }
      return out.sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0))
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      last = e
    }
  }
  throw last instanceof Error ? last : new Error('Serviço de mapas indisponível.')
}

interface NominatimRow {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name?: string
  display_name: string
  address?: Record<string, string>
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<OsmPlace[]> {
  const params = new URLSearchParams({ format: 'jsonv2', q, countrycodes: 'br', limit: '10', addressdetails: '1', 'accept-language': 'pt-BR' })
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal, credentials: 'omit', referrerPolicy: 'strict-origin' })
  if (!res.ok) throw new Error(`Busca respondeu ${res.status}.`)
  const rows = (await res.json()) as NominatimRow[]
  return rows.map((r) => {
    const a = r.address ?? {}
    return {
      ref: `${r.osm_type}/${r.osm_id}`,
      name: r.name || r.display_name.split(',')[0],
      address: [[a.road, a.house_number].filter(Boolean).join(', '), a.suburb].filter(Boolean).join(' · ') || null,
      city: a.city || a.town || a.village || a.municipality || null,
      lat: Number(r.lat),
      lng: Number(r.lon),
      phone: null,
      website: null,
      hours: null,
      distance_m: null,
    }
  })
}
