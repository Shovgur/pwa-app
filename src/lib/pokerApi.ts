export interface PokerClub {
  id: string
  name: string
  city: string
  address: string
  phone: string | null
  logoUrl: string | null
  description: string
  tournamentCount?: number
  lat?: number | null
  lon?: number | null
}

export interface PokerTournament {
  id: string
  name: string
  startTime: string
  registrationEnd: string
  entryFee: number
  reentryFee: number
  startingStack: number
  description: string
  maxParticipants: number
  occupied: number
  seatsLeft: number | null
  freeroll: boolean
  payRequired?: boolean
  bookable: boolean
  reason: string
  registeredOnSite: number
}

export function pokerNeedsPay(tournament: Pick<PokerTournament, 'freeroll' | 'payRequired'>) {
  if (tournament.freeroll) return false
  if (tournament.payRequired === false) return false
  return true
}

export interface PokerClubDetail {
  club: PokerClub
  tournaments: PokerTournament[]
}

export interface PokerDayGroup {
  key: string
  heading: string
  items: PokerTournament[]
}

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = (data as { error?: string }).error || `Ошибка ${res.status}`
    throw new Error(message)
  }
  return data as T
}

export async function fetchPokerClubs() {
  const data = await readJson<{ clubs: PokerClub[] }>(await fetch('/api/poker/clubs'))
  return data.clubs ?? []
}

export async function fetchPokerClub(id: string) {
  return readJson<PokerClubDetail>(await fetch(`/api/poker/clubs/${encodeURIComponent(id)}`))
}

export function mapSearchQuery(address: string, city?: string) {
  const cleaned = String(address || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const cityName = String(city || '').trim()
  if (cityName && cleaned && !cleaned.toLowerCase().includes(cityName.toLowerCase())) {
    return `${cleaned}, ${cityName}`
  }
  return cleaned || cityName
}

export function formatPokerWhen(iso: string) {
  const match = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/)
  if (!match) return { date: '', time: '', label: '', weekday: '', monthDay: '', isToday: false }
  const [year, month, day] = match[1].split('-').map(Number)
  const local = new Date(year, month - 1, day)
  const monthDay = local.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
  const weekday = local.toLocaleDateString('ru-RU', { weekday: 'long' })
  const now = new Date()
  const isToday = now.getFullYear() === year && now.getMonth() === month - 1 && now.getDate() === day
  return {
    date: match[1],
    time: match[2],
    label: `${monthDay}, ${match[2]}`,
    weekday,
    monthDay,
    isToday,
  }
}

function formatGrouped(amount: number) {
  return Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export function formatPokerMoney(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return '0 ₽'
  return `${formatGrouped(amount)} ₽`
}

export function formatPokerStack(stack: number) {
  if (!Number.isFinite(stack) || stack <= 0) return ''
  return formatGrouped(stack)
}

export function formatBuyIn(fee: number) {
  if (fee <= 0) return 'Фриролл'
  return formatPokerMoney(fee)
}

export function formatPokerSeats(tournament: Pick<PokerTournament, 'maxParticipants' | 'occupied' | 'seatsLeft' | 'registeredOnSite'>) {
  const max = Number(tournament.maxParticipants) || 0
  const taken = Number(tournament.occupied ?? tournament.registeredOnSite) || 0
  const left = max > 0 ? Math.max(0, tournament.seatsLeft ?? max - taken) : null
  if (max > 0 && left === 0) return 'Мест нет'
  if (max > 0 && left != null) return `Записано ${taken} из ${max} · свободно ${left}`
  return taken > 0 ? `Записано ${taken}` : ''
}

export function defaultPokerDay(groups: PokerDayGroup[]) {
  return groups.find((group) => group.items.some((item) => item.bookable))?.key || groups[0]?.key || ''
}

export function groupPokerTournaments(items: PokerTournament[]): PokerDayGroup[] {
  const groups: PokerDayGroup[] = []
  for (const item of items) {
    const when = formatPokerWhen(item.startTime)
    const key = when.date || item.id
    const existing = groups.find((group) => group.key === key)
    if (existing) {
      existing.items = [...existing.items, item]
      continue
    }
    const today = when.isToday ? ' · сегодня' : ''
    groups.push({
      key,
      heading: when.monthDay ? `${when.monthDay} · ${when.weekday}${today}` : 'Турниры',
      items: [item],
    })
  }
  return groups
}
