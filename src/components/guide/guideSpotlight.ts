const PAD = 8

export interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

function isVisible(el: Element): boolean {
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  const rect = el.getBoundingClientRect()
  return rect.width > 2 && rect.height > 2
}

export function findGuideTarget(target: string | undefined | null): HTMLElement | null {
  if (!target || typeof document === 'undefined') return null
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(target)
      : target.replace(/["\\]/g, '\\$&')
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-guide="${escaped}"]`),
  ).filter(isVisible)
  if (nodes.length === 0) return null

  const compact = window.matchMedia('(max-width: 1279px)').matches
  const preferred = nodes.find((el) => {
    const scope = el.getAttribute('data-guide-scope')
    if (!scope) return false
    return compact ? scope === 'compact' : scope === 'full'
  })
  return preferred ?? nodes[0]
}

export function unlockGuideScroll(): void {
  document.documentElement.style.overflow = ''
  document.body.style.overflow = ''
}

export function viewportAnchorFromElement(el: HTMLElement): SpotlightRect | null {
  const r = el.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const top = Math.max(0, r.top)
  const left = Math.max(0, r.left)
  const width = Math.min(vw, r.right) - left
  const height = Math.min(vh, r.bottom) - top
  if (width < 8 || height < 8) return null
  return { top, left, width, height }
}

/** Полный rect элемента, обрезанный вьюпортом (для подсветки). */
export function rectFromElement(el: HTMLElement): SpotlightRect | null {
  const r = el.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const top = Math.max(0, r.top - PAD)
  const left = Math.max(0, r.left - PAD)
  const right = Math.min(vw, r.right + PAD)
  const bottom = Math.min(vh, r.bottom + PAD)
  const width = right - left
  const height = bottom - top
  if (width < 8 || height < 8) return null
  return { top, left, width, height }
}

/** Сайт-тур: всегда вырез, иначе тулбар/карточка тускнеют под soft-scrim. */
export function holeNeedsCutout(hole: SpotlightRect, target?: string | null): boolean {
  const vh = window.innerHeight
  if (target?.startsWith('site-')) {
    return hole.height < vh * 0.94
  }
  return hole.height < vh * 0.62
}

export type GuideScrollMode = 'keep-top' | 'reveal-full' | 'none'
export type GuidePlacementMode = 'top' | 'above' | 'beside' | 'below' | 'center'

/** Высота шапки сайта + воздух: выше этой линии цель считается перекрытой. */
const VISIBLE_TOP = 80
const VISIBLE_BOTTOM_GAP = 16

/**
 * Один абсолютный scrollTo без цепочки scrollBy — без лагов.
 * Возвращает true, если реально сдвинули страницу.
 */
export function scrollGuideTargetIntoView(
  el: HTMLElement,
  mode: GuideScrollMode = 'reveal-full',
  reserveBottom = 0,
): boolean {
  unlockGuideScroll()
  const vh = window.innerHeight
  const r = el.getBoundingClientRect()
  const y = window.scrollY
  let nextY = y

  if (mode === 'none') {
    // Главная: только сброс к верху, без доводки к элементу.
    if (y > 8) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
      return true
    }
    return false
  }

  // Цель уже целиком на экране — страницу не трогаем (никаких рывков на пару пикселей).
  if (r.top >= VISIBLE_TOP && r.bottom <= vh - VISIBLE_BOTTOM_GAP - reserveBottom) {
    return false
  }

  if (mode === 'keep-top') {
    const idealTop = 120
    nextY = Math.max(0, y + r.top - idealTop)
  } else {
    const padTop = 88
    const padBottom = Math.max(140, reserveBottom + VISIBLE_BOTTOM_GAP)
    const usable = vh - padTop - padBottom
    if (r.height <= usable) {
      if (r.bottom > vh - padBottom) {
        nextY = y + (r.bottom - (vh - padBottom))
      }
      const projectedTop = r.top - (nextY - y)
      if (projectedTop < padTop) {
        nextY = nextY + (projectedTop - padTop)
      }
    } else if (r.top < padTop || r.top > padTop + 24) {
      nextY = y + r.top - padTop
    }
    nextY = Math.max(0, nextY)
  }

  if (Math.abs(nextY - y) < 2) return false
  window.scrollTo({ top: nextY, left: 0, behavior: 'auto' })
  return true
}

export interface TourCardPlacement {
  top: number
  left: number
}

const CARD_GAP = 16
const EDGE = 16

function overlapArea(a: SpotlightRect, b: SpotlightRect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

export function placeTourCard(
  hole: SpotlightRect | null,
  cardWidth: number,
  cardHeight: number,
  mode: GuidePlacementMode = 'beside',
): TourCardPlacement {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const maxLeft = Math.max(EDGE, vw - cardWidth - EDGE)
  const maxTop = Math.max(EDGE, vh - cardHeight - EDGE)

  const clamp = (left: number, top: number): TourCardPlacement => ({
    left: Math.min(maxLeft, Math.max(EDGE, left)),
    top: Math.min(maxTop, Math.max(EDGE, top)),
  })

  if (mode === 'top') {
    return clamp(vw - cardWidth - EDGE, 96)
  }

  if (mode === 'center') {
    return clamp((vw - cardWidth) / 2, (vh - cardHeight) / 2)
  }

  // Карточка тура строго над подсвеченным блоком (шаг 1 — над поиском).
  if (mode === 'above') {
    if (!hole) return clamp(Math.max(EDGE, (vw - cardWidth) / 2), 72)
    const above = hole.top - cardHeight - CARD_GAP
    const centeredLeft = hole.left + (hole.width - cardWidth) / 2
    if (above >= EDGE) {
      return clamp(centeredLeft, above)
    }
    return clamp(centeredLeft, EDGE)
  }

  if (mode === 'below') {
    if (!hole) return clamp(EDGE, 220)
    const below = hole.top + hole.height + CARD_GAP
    if (below + cardHeight < vh - EDGE) {
      return clamp(Math.max(EDGE, vw - cardWidth - EDGE), below)
    }
    return clamp(vw - cardWidth - EDGE, Math.max(EDGE, hole.top))
  }

  if (!hole) {
    return clamp(vw - cardWidth - EDGE, vh - cardHeight - 96)
  }

  const rightLeft = hole.left + hole.width + CARD_GAP
  const rightTop = hole.top + 20
  const candidates = [
    clamp(rightLeft, rightTop),
    clamp(rightLeft, hole.top),
    // Цель у правого края (сводка заказа) — карточка слева от неё.
    clamp(hole.left - cardWidth - CARD_GAP, rightTop),
    clamp(EDGE, hole.top + hole.height + CARD_GAP),
    clamp(EDGE, hole.top - cardHeight - CARD_GAP),
    clamp(vw - cardWidth - EDGE, vh - cardHeight - EDGE),
  ]
  // Первый вариант без перекрытия; если места нет нигде (телефон) — тот, что
  // закрывает цель меньше всего, а не середину подсвеченного блока.
  let best = candidates[0]
  let bestArea = Number.POSITIVE_INFINITY
  for (const pos of candidates) {
    const area = overlapArea({ ...pos, width: cardWidth, height: cardHeight }, hole)
    if (area === 0) return pos
    if (area < bestArea) {
      best = pos
      bestArea = area
    }
  }
  return best
}

/**
 * Сколько места снизу оставить под карточку тура при доводке скролла.
 * Нужно только там, где карточке негде встать сбоку от цели (узкий экран).
 */
export function tourCardReserveBottom(
  el: HTMLElement,
  cardWidth: number,
  cardHeight: number,
  placement: GuidePlacementMode,
): number {
  if (placement !== 'beside') return 0
  const r = el.getBoundingClientRect()
  const sideRoom = Math.max(r.left, window.innerWidth - r.right)
  if (sideRoom >= cardWidth + CARD_GAP + EDGE) return 0
  return cardHeight + CARD_GAP + EDGE
}

export function guideModesForTarget(target?: string | null): {
  scroll: GuideScrollMode
  placement: GuidePlacementMode
} {
  if (!target) {
    return { scroll: 'none', placement: 'center' }
  }
  if (target === 'site-hero-search') {
    // Поиск уже в первом экране — без скролла, карточка над ним.
    return { scroll: 'none', placement: 'above' }
  }
  if (target === 'site-catalog-toolbar') {
    return { scroll: 'keep-top', placement: 'below' }
  }
  if (target === 'cabinet-review-demo') {
    return { scroll: 'reveal-full', placement: 'beside' }
  }
  return { scroll: 'reveal-full', placement: 'beside' }
}

export function sameSpotlightRect(a: SpotlightRect | null, b: SpotlightRect | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    Math.abs(a.top - b.top) < 0.5
    && Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.width - b.width) < 0.5
    && Math.abs(a.height - b.height) < 0.5
  )
}
