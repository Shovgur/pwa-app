import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  CABINET_GUIDE_CHANGE_EVENT,
  CABINET_GUIDE_LAST_STEP,
  cabinetStepMeta,
  consumeCabinetGuidePendingStart,
  createCabinetProgress,
  readCabinetGuideActive,
  readCabinetProgress,
  setCabinetGuideActive,
  setCabinetGuidePendingStart,
  writeCabinetProgress,
} from '../utils/cabinetGuideStorage'
import { consumeSiteProgressOnAuth } from '../utils/siteGuideStorage'
import type { GuideProgress } from '../utils/siteGuideStorage'

function sync(
  userId: number | null,
  setProgress: (p: GuideProgress | null) => void,
  setActive: (v: boolean) => void,
) {
  if (userId == null) {
    setProgress(null)
    setActive(false)
    return
  }
  setProgress(readCabinetProgress(userId))
  setActive(readCabinetGuideActive())
}

/**
 * Сразу после успешного login / verify-code:
 * переносит гостевой сайт-тур и помечает кабинетный тур к автостарту.
 */
export function handoffGuidesAfterAuth(userId: number): void {
  const { shouldStartCabinet } = consumeSiteProgressOnAuth()
  const existing = readCabinetProgress(userId)

  if (existing?.status === 'completed') return

  if (existing?.status === 'in_progress') {
    setCabinetGuideActive(true)
    setCabinetGuidePendingStart(true)
    return
  }

  // нет записи — автостарт; dismissed не трогаем, кроме переноса с сайт-тура
  if (existing == null || (existing.status === 'dismissed' && shouldStartCabinet)) {
    writeCabinetProgress(userId, createCabinetProgress('in_progress', 0))
    setCabinetGuideActive(true)
    setCabinetGuidePendingStart(true)
  }
}

export function useCabinetGuide() {
  const { user, isAuthenticated } = useAuth()
  const userId = user?.id ?? null

  const [progress, setProgress] = useState<GuideProgress | null>(() =>
    userId != null ? readCabinetProgress(userId) : null,
  )
  const [active, setActive] = useState(() => readCabinetGuideActive())

  useEffect(() => {
    sync(userId, setProgress, setActive)
  }, [userId])

  useEffect(() => {
    function onChange() {
      sync(userId, setProgress, setActive)
    }
    window.addEventListener(CABINET_GUIDE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(CABINET_GUIDE_CHANGE_EVENT, onChange)
  }, [userId])

  /** На входе в /dashboard: автостарт / продолжение */
  const ensureRunningOnDashboard = useCallback(() => {
    if (userId == null) return
    const pending = consumeCabinetGuidePendingStart()
    const current = readCabinetProgress(userId)

    if (pending) {
      if (current == null || current.status === 'dismissed') {
        writeCabinetProgress(userId, createCabinetProgress('in_progress', 0))
      }
      if (readCabinetProgress(userId)?.status === 'in_progress') {
        setCabinetGuideActive(true)
      }
      sync(userId, setProgress, setActive)
      return
    }

    // обновление страницы: session active + in_progress → продолжить
    if (current?.status === 'in_progress' && readCabinetGuideActive()) {
      sync(userId, setProgress, setActive)
    }
  }, [userId])

  const persist = useCallback(
    (next: GuideProgress) => {
      if (userId == null) return
      writeCabinetProgress(userId, next)
      sync(userId, setProgress, setActive)
    },
    [userId],
  )

  const continueGuide = useCallback(() => {
    if (userId == null) return cabinetStepMeta(0)
    const latest = readCabinetProgress(userId)
    const step = latest?.status === 'in_progress' ? latest.step : 0
    persist(createCabinetProgress('in_progress', step))
    setCabinetGuideActive(true)
    setActive(true)
    return cabinetStepMeta(step)
  }, [persist, userId])

  const restartGuide = useCallback(() => {
    if (userId == null) return cabinetStepMeta(0)
    persist(createCabinetProgress('in_progress', 0))
    setCabinetGuideActive(true)
    setActive(true)
    return cabinetStepMeta(0)
  }, [persist, userId])

  const setStep = useCallback(
    (step: number) => {
      if (userId == null) return cabinetStepMeta(0)
      const next = createCabinetProgress('in_progress', step)
      persist(next)
      setCabinetGuideActive(true)
      setActive(true)
      return cabinetStepMeta(next.step)
    },
    [persist, userId],
  )

  const nextStep = useCallback(() => {
    if (userId == null) return cabinetStepMeta(0)
    const current = readCabinetProgress(userId)?.step ?? 0
    if (current >= CABINET_GUIDE_LAST_STEP) {
      persist(createCabinetProgress('completed', CABINET_GUIDE_LAST_STEP))
      setCabinetGuideActive(false)
      setActive(false)
      return cabinetStepMeta(CABINET_GUIDE_LAST_STEP)
    }
    return setStep(current + 1)
  }, [persist, setStep, userId])

  const prevStep = useCallback(() => {
    if (userId == null) return cabinetStepMeta(0)
    const current = readCabinetProgress(userId)?.step ?? 0
    return setStep(Math.max(0, current - 1))
  }, [setStep, userId])

  const completeGuide = useCallback(() => {
    if (userId == null) return
    persist(createCabinetProgress('completed', CABINET_GUIDE_LAST_STEP))
    setCabinetGuideActive(false)
    setActive(false)
  }, [persist, userId])

  const skipGuide = useCallback(() => {
    completeGuide()
  }, [completeGuide])

  const tourActive =
    isAuthenticated
    && active
    && progress?.status === 'in_progress'

  return {
    progress,
    isAuthenticated,
    userId,
    active: tourActive,
    currentStep: progress?.status === 'in_progress' ? progress.step : 0,
    currentMeta: cabinetStepMeta(progress?.status === 'in_progress' ? progress.step : 0),
    canContinue: progress?.status === 'in_progress',
    canRestart: progress?.status === 'completed',
    ensureRunningOnDashboard,
    continueGuide,
    restartGuide,
    setStep,
    nextStep,
    prevStep,
    skipGuide,
    completeGuide,
  }
}
