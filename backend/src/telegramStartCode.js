export function extractStartCode(text) {
  const raw = String(text || '').trim()
  if (!raw.toLowerCase().startsWith('/start')) return ''
  const parts = raw.split(/\s+/).filter(Boolean)
  if (parts.length < 2) return ''
  return parts[parts.length - 1].trim().toUpperCase()
}
