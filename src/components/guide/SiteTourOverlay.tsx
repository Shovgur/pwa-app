import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSiteGuide } from '../../hooks/useSiteGuide'
import {
  SITE_GUIDE_CARD_STEP,
  SITE_GUIDE_LAST_STEP,
  findFirstCatalogDetailPath,
  isSiteGuideDetailPath,
  readSiteGuideDetailPath,
  readSiteProgress,
  siteGuideFirstDetailStep,
  siteStepForPath,
  siteStepMatchesPath,
  siteStepMeta,
  siteStepPath,
  writeSiteGuideDetailPath,
} from '../../utils/siteGuideStorage'
import { GuideTourCard } from './GuideTourCard'

/** Публичный тур сайта — не заходит в кабинет. */
export function SiteTourOverlay() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const {
    progress,
    active,
    currentStep,
    setStep,
    skipGuide,
    completeGuide,
  } = useSiteGuide()

  const running = active && progress?.status === 'in_progress'

  /*
   * На экране всегда шаг той страницы, которая реально отрисована.
   *
   * Сохранённый шаг меняется мгновенно, а роут React Router коммитит отдельным,
   * более поздним рендером. Если рисовать сохранённый шаг, он 1–3 кадра висит над
   * старой страницей: цели нет, подсветка гаснет, карточка прыгает дважды.
   * Вывод шага из pathname убирает этот промежуточный кадр и заодно ведёт тур
   * за пользователем, когда тот сам открыл карточку или вернулся назад.
   */
  const shownStep = siteStepForPath(currentStep, pathname)
  const shownMeta = siteStepMeta(shownStep)
  const target = siteStepMatchesPath(shownStep, pathname) ? shownMeta.target : undefined

  // Пользователь сам сменил страницу — сохраняем шаг, который уже показан.
  const prevPathnameRef = useRef(pathname)
  useLayoutEffect(() => {
    if (prevPathnameRef.current === pathname) return
    prevPathnameRef.current = pathname
    if (!running) return
    if (isSiteGuideDetailPath(pathname)) writeSiteGuideDetailPath(pathname)
    const stored = readSiteProgress()?.step ?? 0
    const next = siteStepForPath(stored, pathname)
    if (next !== stored) setStep(next)
  }, [pathname, running, setStep])

  const goToStep = useCallback(
    (step: number) => {
      const path = siteStepPath(step)
      if (path == null) {
        // Площадка не выбрана — возвращаемся к карточке в каталоге.
        setStep(SITE_GUIDE_CARD_STEP)
        if (pathname !== '/catalog' && pathname !== '/catalog/') navigate('/catalog/')
        return
      }
      setStep(step)
      if (!siteStepMatchesPath(step, pathname)) navigate(path)
    },
    [navigate, pathname, setStep],
  )

  const handleNext = useCallback(() => {
    if (shownStep >= SITE_GUIDE_LAST_STEP) {
      completeGuide()
      navigate('/register')
      return
    }

    if (shownStep === SITE_GUIDE_CARD_STEP) {
      const detailPath = findFirstCatalogDetailPath() ?? readSiteGuideDetailPath()
      if (!detailPath) {
        // В каталоге нет ни одной площадки — показывать дальше нечего.
        completeGuide()
        navigate('/register')
        return
      }
      writeSiteGuideDetailPath(detailPath)
      setStep(siteGuideFirstDetailStep(detailPath))
      navigate(detailPath)
      return
    }

    goToStep(shownStep + 1)
  }, [completeGuide, goToStep, navigate, setStep, shownStep])

  // На последнем шаге кнопки «Назад» нет, поэтому отдельного случая для бассейнов не нужно.
  const handleBack = useCallback(() => {
    if (shownStep > 0) goToStep(shownStep - 1)
  }, [goToStep, shownStep])

  const handleLogin = useCallback(() => {
    completeGuide()
    navigate('/login')
  }, [completeGuide, navigate])

  const isLast = shownStep >= SITE_GUIDE_LAST_STEP
  const secondaryLink = useMemo(
    () => (isLast ? { label: 'Уже есть аккаунт', onClick: handleLogin } : undefined),
    [handleLogin, isLast],
  )

  if (!running) return null

  return (
    <GuideTourCard
      ariaLabel="Руководство по сайту"
      stepLabel={`Шаг ${shownStep + 1} из ${SITE_GUIDE_LAST_STEP + 1}`}
      title={shownMeta.title}
      body={shownMeta.body}
      target={target}
      isFirst={shownStep <= 0}
      isLast={isLast}
      primaryLabel={isLast ? 'Создать аккаунт' : 'Далее'}
      onPrimary={handleNext}
      onBack={handleBack}
      onSkip={skipGuide}
      exploreLabel={isLast ? 'Изучить сайт' : undefined}
      onExplore={isLast ? completeGuide : undefined}
      secondaryLink={secondaryLink}
      lockScroll={false}
    />
  )
}
