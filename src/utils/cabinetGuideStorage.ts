/** Тур личного кабинета (только авторизованный клиент). */

import type { GuideProgress, GuideStatus } from './siteGuideStorage'

export const CABINET_GUIDE_KEY_PREFIX = 'bookingo:cabinet_guide:'
export const CABINET_GUIDE_ACTIVE_KEY = 'bookingo:cabinet_guide_active'
export const CABINET_GUIDE_CHANGE_EVENT = 'bookingo:cabinet-guide-change'
/** Pending auto-start after login/register */
export const CABINET_GUIDE_PENDING_START_KEY = 'bookingo:cabinet_guide_pending_start'

export const CABINET_GUIDE_STEPS = [
  {
    step: 0,
    path: '/dashboard',
    title: 'Добро пожаловать',
    body: 'Это ваш кабинет: площадки, бронь и визиты в одном месте.',
    target: 'cabinet-nav-home',
  },
  {
    step: 1,
    path: '/dashboard/courts',
    title: 'Площадки',
    body: 'Каталог кортов и залов. Откройте раздел и выберите объект.',
    target: 'cabinet-nav-courts',
  },
  {
    step: 2,
    path: '/dashboard/courts',
    title: 'Бронь',
    body: 'Выберите время и нажмите «Забронировать». Слот держится до оплаты.',
    target: 'cabinet-courts-list',
  },
  {
    step: 3,
    path: '/dashboard/bookings',
    title: 'Бронирования',
    body: 'Все визиты в этом разделе. Зелёный баннер — неоплаченная бронь.',
    target: 'cabinet-nav-bookings',
  },
  {
    step: 4,
    path: '/dashboard/bookings',
    title: 'Отзыв',
    body: 'После визита появится кнопка «Оставить отзыв». Оценка занимает минуту и помогает другим.',
    target: 'cabinet-review-demo',
  },
  {
    step: 5,
    path: '/dashboard/profile',
    title: 'Профиль',
    body: 'Имя, контакты и данные аккаунта — в профиле.',
    target: 'cabinet-nav-profile',
  },
  {
    step: 6,
    path: '/dashboard',
    title: 'Добро пожаловать на нашу площадку!',
    body: 'Уже можете пользоваться сервисом — искать площадки, бронировать слоты и оставлять отзывы.',
    target: '',
    final: true,
  },
] as const

export const CABINET_GUIDE_LAST_STEP = CABINET_GUIDE_STEPS.length - 1
export const CABINET_GUIDE_REVIEW_STEP = 4

export function cabinetGuideKey(userId: number | string): string {
  return `${CABINET_GUIDE_KEY_PREFIX}${userId}`
}

export function emitCabinetGuideChange() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(CABINET_GUIDE_CHANGE_EVENT))
}

function clampStep(step: number): number {
  return Math.max(0, Math.min(CABINET_GUIDE_LAST_STEP, Math.floor(Number(step) || 0)))
}

export function createCabinetProgress(
  status: GuideStatus,
  step = 0,
  opts?: { now?: number },
): GuideProgress {
  const now = opts?.now ?? Date.now()
  return {
    status,
    step: clampStep(step),
    updatedAt: new Date(now).toISOString(),
  }
}

function parseProgress(raw: string | null): GuideProgress | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<GuideProgress>
    if (
      data.status !== 'dismissed'
      && data.status !== 'in_progress'
      && data.status !== 'completed'
    ) return null
    return {
      status: data.status,
      step: clampStep(Number(data.step)),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export function readCabinetProgress(userId: number | string): GuideProgress | null {
  return parseProgress(localStorage.getItem(cabinetGuideKey(userId)))
}

export function writeCabinetProgress(userId: number | string, progress: GuideProgress): void {
  const next = { ...progress, step: clampStep(progress.step) }
  // без expiresAt — кабинетный прогресс долгоживущий
  const { expiresAt: _e, ...rest } = next as GuideProgress & { expiresAt?: string }
  localStorage.setItem(cabinetGuideKey(userId), JSON.stringify(rest))
  emitCabinetGuideChange()
}

export function clearCabinetProgress(userId: number | string): void {
  localStorage.removeItem(cabinetGuideKey(userId))
  emitCabinetGuideChange()
}

export function readCabinetGuideActive(): boolean {
  try {
    return sessionStorage.getItem(CABINET_GUIDE_ACTIVE_KEY) === '1'
  } catch {
    return false
  }
}

export function setCabinetGuideActive(active: boolean): void {
  try {
    if (active) sessionStorage.setItem(CABINET_GUIDE_ACTIVE_KEY, '1')
    else sessionStorage.removeItem(CABINET_GUIDE_ACTIVE_KEY)
  } catch { /* ignore */ }
  emitCabinetGuideChange()
}

export function setCabinetGuidePendingStart(pending: boolean): void {
  try {
    if (pending) sessionStorage.setItem(CABINET_GUIDE_PENDING_START_KEY, '1')
    else sessionStorage.removeItem(CABINET_GUIDE_PENDING_START_KEY)
  } catch { /* ignore */ }
}

export function consumeCabinetGuidePendingStart(): boolean {
  try {
    const v = sessionStorage.getItem(CABINET_GUIDE_PENDING_START_KEY) === '1'
    if (v) sessionStorage.removeItem(CABINET_GUIDE_PENDING_START_KEY)
    return v
  } catch {
    return false
  }
}

export function cabinetStepMeta(step: number) {
  return CABINET_GUIDE_STEPS[clampStep(step)]
}

/** Нужно ли автостартовать тур кабинета (нет завершённой/активной записи). */
export function shouldAutostartCabinet(userId: number | string): boolean {
  const p = readCabinetProgress(userId)
  return p == null
}
