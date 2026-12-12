import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { X } from 'lucide-react'
import {
  findGuideTarget,
  guideModesForTarget,
  holeNeedsCutout,
  placeTourCard,
  rectFromElement,
  sameSpotlightRect,
  scrollGuideTargetIntoView,
  tourCardReserveBottom,
  unlockGuideScroll,
  viewportAnchorFromElement,
  type SpotlightRect,
  type TourCardPlacement,
} from './guideSpotlight'

export interface GuideTourCardProps {
  /** Пустая строка — без «Шаг N из M» (финальный экран). */
  stepLabel?: string
  title: string
  body: string
  target?: string
  isFirst: boolean
  isLast: boolean
  primaryLabel: string
  onPrimary: () => void
  onBack: () => void
  onSkip: () => void
  secondaryLink?: { label: string; onClick: () => void }
  exploreLabel?: string
  onExplore?: () => void
  lockScroll?: boolean
  ariaLabel: string
  /** Центрировать карточку (финал кабинета). */
  centered?: boolean
}

const FALLBACK_CARD = { width: 360, height: 220 }

export function GuideTourCard({
  stepLabel = '',
  title,
  body,
  target,
  isFirst,
  isLast,
  primaryLabel,
  onPrimary,
  onBack,
  onSkip,
  secondaryLink,
  exploreLabel,
  onExplore,
  lockScroll = false,
  ariaLabel,
  centered = false,
}: GuideTourCardProps) {
  const [hole, setHole] = useState<SpotlightRect | null>(null)
  const [placement, setPlacement] = useState<TourCardPlacement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    unlockGuideScroll()

    function cardSize() {
      const card = cardRef.current
      return {
        width: card?.offsetWidth || FALLBACK_CARD.width,
        height: card?.offsetHeight || FALLBACK_CARD.height,
      }
    }

    // Без цели: финал по центру или карточка в углу.
    if (!target) {
      const { width, height } = cardSize()
      // Размер карточки известен только после layout, поэтому состояние выставляем здесь.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHole(null)
      setPlacement(placeTourCard(null, width, height, centered ? 'center' : 'top'))
      return
    }

    const modes = guideModesForTarget(target)
    let disposed = false
    let el: HTMLElement | null = null
    let scrolled = false
    let frame = 0
    let pendingRefind = false

    /**
     * Единственная точка синхронизации подсветки с DOM.
     * refind=true — цель могла появиться, исчезнуть или смениться (мутации, resize);
     * refind=false — изменилось только положение (скролл).
     */
    function sync(refind: boolean) {
      if (disposed) return
      if (refind || !el || !el.isConnected) {
        const found = findGuideTarget(target)
        if (found !== el) {
          if (el) resizeObserver?.unobserve(el)
          if (found) resizeObserver?.observe(found)
          el = found
          // Новый элемент цели (другая площадка, пересобранный список) — доводим заново.
          scrolled = false
        }
      }

      if (!el) {
        // Цель ещё не отрисована (данные грузятся) — карточку не двигаем.
        const { width, height } = cardSize()
        setHole(null)
        setPlacement((prev) => prev ?? placeTourCard(null, width, height, modes.placement))
        return
      }

      // Доводим страницу до цели один раз — в момент, когда цель появилась.
      if (!scrolled) {
        scrolled = true
        const size = cardSize()
        scrollGuideTargetIntoView(
          el,
          modes.scroll,
          tourCardReserveBottom(el, size.width, size.height, modes.placement),
        )
      }

      const nextHole = rectFromElement(el) ?? viewportAnchorFromElement(el)
      setHole((prev) => (sameSpotlightRect(prev, nextHole) ? prev : nextHole))

      // Цель ушла за экран — карточка остаётся на месте.
      if (!nextHole) return
      const { width, height } = cardSize()
      const next = placeTourCard(nextHole, width, height, modes.placement)
      setPlacement((prev) =>
        prev && prev.top === next.top && prev.left === next.left ? prev : next,
      )
    }

    /*
     * Все внешние сигналы сливаются в один sync на кадр. События scroll и колбэки
     * ResizeObserver браузер доставляет в том же кадре до requestAnimationFrame,
     * а flushSync применяет результат до отрисовки — подсветка не отстаёт от страницы.
     */
    function schedule(refind: boolean) {
      pendingRefind = pendingRefind || refind
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        const withRefind = pendingRefind
        frame = 0
        pendingRefind = false
        flushSync(() => sync(withRefind))
      })
    }
    const onMove = () => schedule(false)
    const onLayoutChange = () => schedule(true)

    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onMove)
    // Высота страницы меняется (картинки, догрузка списка) — цель сдвигается.
    resizeObserver?.observe(document.body)

    // Цель появляется позже роута, когда приходят данные, — ждём её, а не гадаем таймером.
    // Собственные перерисовки тура (рамка, карточка) поиск цели не запускают.
    const mutationObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver((records) => {
            const root = rootRef.current
            if (records.some((record) => !root || !root.contains(record.target))) {
              onLayoutChange()
            }
          })
    mutationObserver?.observe(document.body, { childList: true, subtree: true })

    window.addEventListener('scroll', onMove, { passive: true, capture: true })
    window.addEventListener('resize', onLayoutChange)

    sync(true)

    return () => {
      disposed = true
      if (frame) window.cancelAnimationFrame(frame)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      window.removeEventListener('scroll', onMove, { capture: true })
      window.removeEventListener('resize', onLayoutChange)
    }
  }, [target, centered])

  useEffect(() => {
    if (!lockScroll) {
      unlockGuideScroll()
      return
    }
    const html = document.documentElement
    const body = document.body
    const y = window.scrollY
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = ''
      body.style.overflow = ''
      window.scrollTo(0, y)
    }
  }, [lockScroll, target])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onSkip()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onSkip])

  const cutout = hole ? holeNeedsCutout(hole, target) : false

  return (
    <div
      ref={rootRef}
      className="guide-tour-root"
      role="dialog"
      aria-label={ariaLabel}
      aria-modal="true"
    >
      {!hole && <div className="guide-tour-scrim" aria-hidden />}
      {hole && cutout && <div className="guide-tour-scrim guide-tour-scrim--clear" aria-hidden />}
      {hole && !cutout && <div className="guide-tour-scrim guide-tour-scrim--soft" aria-hidden />}
      {hole && (
        <div
          className={`guide-tour-hole${cutout ? ' guide-tour-hole--cutout' : ''}`}
          style={{
            top: hole.top,
            left: hole.left,
            width: hole.width,
            height: hole.height,
          }}
          aria-hidden
        />
      )}

      <div
        ref={cardRef}
        className={`site-guide-tour site-guide-tour--anchored${centered ? ' site-guide-tour--centered' : ''}`}
        style={
          placement
            ? { top: placement.top, left: placement.left, right: 'auto', bottom: 'auto' }
            : undefined
        }
      >
        <div className="site-guide-tour-head">
          {stepLabel ? (
            <span className="site-guide-tour-step">{stepLabel}</span>
          ) : (
            <span aria-hidden />
          )}
          <button
            type="button"
            className="site-guide-tour-close"
            aria-label={isLast ? 'Закрыть' : 'Пропустить руководство'}
            onClick={onSkip}
          >
            <X size={16} />
          </button>
        </div>
        <h3 className="site-guide-tour-title">{title}</h3>
        <p className="site-guide-tour-body">{body}</p>
        <div
          className={`site-guide-tour-actions${
            centered || isLast
              ? ' site-guide-tour-actions--finale'
              : ' site-guide-tour-actions--stack'
          }`}
        >
          {!isLast && (
            <>
              <button
                type="button"
                className="site-guide-tour-btn site-guide-tour-btn--primary"
                onClick={onPrimary}
              >
                {primaryLabel}
              </button>
              <button
                type="button"
                className="site-guide-tour-btn site-guide-tour-btn--secondary"
                onClick={onBack}
                disabled={isFirst}
              >
                Назад
              </button>
            </>
          )}
          {isLast && (
            <>
              <button
                type="button"
                className="site-guide-tour-btn site-guide-tour-btn--primary"
                onClick={onPrimary}
              >
                {primaryLabel}
              </button>
              {exploreLabel && onExplore && (
                <button
                  type="button"
                  className="site-guide-tour-btn site-guide-tour-btn--secondary"
                  onClick={onExplore}
                >
                  {exploreLabel}
                </button>
              )}
            </>
          )}
        </div>
        {secondaryLink && (
          <button
            type="button"
            className="guide-tour-quiet-link"
            onClick={secondaryLink.onClick}
          >
            {secondaryLink.label}
          </button>
        )}
      </div>
    </div>
  )
}
