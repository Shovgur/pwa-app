import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  SITE_GUIDE_CHANGE_EVENT,
  SITE_GUIDE_LAST_STEP,
  clearSiteProgress,
  createSiteProgress,
  readSiteGuideActive,
  readSiteProgress,
  setSiteGuideActive,
  shouldShowSiteWelcome,
  siteStepMeta,
  writeSiteProgress,
  type GuideProgress,
} from '../utils/siteGuideStorage'

function sync(
  setProgress: (p: GuideProgress | null) => void,
  setActive: (v: boolean) => void,
) {
  setProgress(readSiteProgress())
  setActive(readSiteGuideActive())
}

/**
 * Публичный тур сайта — только для гостя.
 * Вошедшему попап и сайт-тур не предлагаются.
 */
export function useSiteGuide() {
  const { isAuthenticated } = useAuth()
  const [progress, setProgress] = useState<GuideProgress | null>(() => readSiteProgress())
  const [active, setActive] = useState(() => readSiteGuideActive())

  useEffect(() => {
    sync(setProgress, setActive)
    function onChange() {
      sync(setProgress, setActive)
    }
    window.addEventListener(SITE_GUIDE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(SITE_GUIDE_CHANGE_EVENT, onChange)
  }, [])

  const persist = useCallback((next: GuideProgress) => {
    writeSiteProgress(next)
    sync(setProgress, setActive)
  }, [])

  const showWelcome = useMemo(() => {
    if (isAuthenticated) return false
    return shouldShowSiteWelcome(progress)
  }, [isAuthenticated, progress])

  const dismissWelcome = useCallback(() => {
    persist(createSiteProgress('dismissed', 0))
    setSiteGuideActive(false)
    setActive(false)
  }, [persist])

  const startGuide = useCallback(() => {
    persist(createSiteProgress('in_progress', 0))
    setSiteGuideActive(true)
    setActive(true)
    return siteStepMeta(0)
  }, [persist])

  const setStep = useCallback((step: number) => {
    const next = createSiteProgress('in_progress', step)
    // keep original expiresAt
    const current = readSiteProgress()
    persist({ ...next, expiresAt: current?.expiresAt ?? next.expiresAt })
    setSiteGuideActive(true)
    setActive(true)
    return siteStepMeta(next.step)
  }, [persist])

  const nextStep = useCallback(() => {
    const current = readSiteProgress()?.step ?? 0
    if (current >= SITE_GUIDE_LAST_STEP) {
      const done = createSiteProgress('completed', SITE_GUIDE_LAST_STEP)
      const prev = readSiteProgress()
      persist({ ...done, expiresAt: prev?.expiresAt ?? done.expiresAt })
      setSiteGuideActive(false)
      setActive(false)
      return siteStepMeta(SITE_GUIDE_LAST_STEP)
    }
    return setStep(current + 1)
  }, [persist, setStep])

  const prevStep = useCallback(() => {
    const current = readSiteProgress()?.step ?? 0
    return setStep(Math.max(0, current - 1))
  }, [setStep])

  const completeGuide = useCallback(() => {
    const done = createSiteProgress('completed', SITE_GUIDE_LAST_STEP)
    const prev = readSiteProgress()
    persist({ ...done, expiresAt: prev?.expiresAt ?? done.expiresAt })
    setSiteGuideActive(false)
    setActive(false)
  }, [persist])

  const skipGuide = useCallback(() => {
    completeGuide()
  }, [completeGuide])

  const tourActive = !isAuthenticated && active && progress?.status === 'in_progress'

  return {
    progress,
    showWelcome,
    isAuthenticated,
    active: tourActive,
    currentStep: progress?.status === 'in_progress' ? progress.step : 0,
    currentMeta: siteStepMeta(progress?.status === 'in_progress' ? progress.step : 0),
    dismissWelcome,
    startGuide,
    setStep,
    nextStep,
    prevStep,
    skipGuide,
    completeGuide,
    clearSiteProgress,
  }
}
