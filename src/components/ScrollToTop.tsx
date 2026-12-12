import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { initScrollRestoration, scrollToTop } from '../utils/scroll'
import { isSiteGuideRunning } from '../utils/siteGuideStorage'

let scrollRestorationInit = false

export function ScrollToTop() {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    if (!scrollRestorationInit) {
      initScrollRestoration()
      scrollRestorationInit = true
    }

    scrollToTop()

    // Во время сайт-тура — один синхронный сброс к верху нового роута.
    // Этот layout-эффект срабатывает раньше эффекта GuideTourCard в том же коммите,
    // поэтому тур доводит скролл до цели уже от нуля. Отложенные повторы ниже
    // сбивали бы позицию цели после того, как тур её выставил.
    if (isSiteGuideRunning()) return

    const raf1 = requestAnimationFrame(() => {
      scrollToTop()
      requestAnimationFrame(scrollToTop)
    })

    const timers = [0, 50, 100, 200, 400].map((ms) =>
      window.setTimeout(scrollToTop, ms),
    )

    return () => {
      cancelAnimationFrame(raf1)
      timers.forEach(clearTimeout)
    }
  }, [pathname])

  return null
}
