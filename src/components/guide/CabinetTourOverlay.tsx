import { useNavigate } from 'react-router-dom'
import { useCabinetGuide } from '../../hooks/useCabinetGuide'
import { CABINET_GUIDE_LAST_STEP } from '../../utils/cabinetGuideStorage'
import { GuideTourCard } from './GuideTourCard'

/** Тур личного кабинета — подсветка реальной навигации /dashboard. */
export function CabinetTourOverlay() {
  const navigate = useNavigate()
  const {
    progress,
    active,
    currentStep,
    currentMeta,
    nextStep,
    prevStep,
    skipGuide,
    completeGuide,
  } = useCabinetGuide()

  if (!active || progress?.status !== 'in_progress') return null

  const isLast = currentStep >= CABINET_GUIDE_LAST_STEP
  const isFirst = currentStep <= 0
  const target = currentMeta.target || undefined

  function handleNext() {
    if (isLast) {
      completeGuide()
      navigate('/dashboard')
      return
    }
    const meta = nextStep()
    navigate(meta.path)
  }

  function handleBack() {
    const meta = prevStep()
    navigate(meta.path)
  }

  function handleSkip() {
    skipGuide()
  }

  return (
    <GuideTourCard
      ariaLabel="Руководство по кабинету"
      stepLabel={isLast ? '' : `Шаг ${currentStep + 1} из ${CABINET_GUIDE_LAST_STEP + 1}`}
      title={currentMeta.title}
      body={currentMeta.body}
      target={target}
      isFirst={isFirst}
      isLast={isLast}
      centered={isLast}
      primaryLabel={isLast ? 'Начать пользоваться' : 'Далее'}
      onPrimary={handleNext}
      onBack={handleBack}
      onSkip={handleSkip}
      lockScroll={!isLast}
    />
  )
}
