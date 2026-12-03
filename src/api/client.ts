const BASE = 'https://vsmov.com/api'

export type Query = Record<string, string | number | undefined>

export async function get<T>(path: string, query: Query = {}): Promise<T> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') qs.set(k, String(v))
  const res = await fetch(`${BASE}/${path}${qs.size ? `?${qs}` : ''}`)
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json() as Promise<T>
}
