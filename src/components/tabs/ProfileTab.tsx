import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CalendarCheck, Clock, ChevronRight, ChevronDown, LogOut, ShieldCheck, CheckCircle2, Compass, Pencil } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useBookings } from '../../contexts/BookingContext'
import type { Booking } from '../../contexts/BookingContext'
import { useNavigate } from 'react-router-dom'
import { apiGetProfile, apiChangePassword, type UserProfile } from '../../lib/api'
import { apiConfirmEmailChange, apiRequestEmailChange, apiUpdateProfileName } from '../../lib/profileApi'
import { CharacterAvatar } from '../ui/CharacterAvatar'
import { getDominantOutfit, OUTFITS } from '../../utils/characterOutfit'
import { FieldError } from '../ui/FieldError'
import { errorInputStyle } from '../ui/fieldErrorStyle'
import { useFieldErrors } from '../../hooks/useFieldErrors'
import { MyClientReviewsSection } from '../profile/MyClientReviewsSection'
import { features } from '../../config/features'
import { useCabinetGuide } from '../../hooks/useCabinetGuide'
import { splitProfileHistory } from '../../utils/profileHistory'

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: 12,
  background: '#243354',
  border: '1px solid rgba(255,255,255,0.08)',
  color: '#fff',
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 11,
  fontWeight: 700,
  color: '#94a3b8',
  marginBottom: 7,
  letterSpacing: 0.5,
}

function bookingTitle(booking: Booking): string {
  return booking.court?.name || 'Площадка'
}

export function ProfileTab() {
  const { user, logout, updateUser } = useAuth()
  const { bookings } = useBookings()
  const navigate = useNavigate()
  const { canRestart, restartGuide } = useCabinetGuide()

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [nameBusy, setNameBusy] = useState(false)
  const [nameError, setNameError] = useState('')
  const [nameSaved, setNameSaved] = useState(false)

  const [newEmail, setNewEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailSent, setEmailSent] = useState(false)
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [emailSaved, setEmailSaved] = useState(false)

  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState(false)
  const { errors, handleInvalid, clearError, setErrors } = useFieldErrors()

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    apiGetProfile()
      .then((next) => {
        setProfile(next)
        setName(next.name ?? user.name ?? '')
      })
      .catch(() => setProfile(null))
      .finally(() => setLoading(false))
  }, [user])

  const displayName = profile?.name ?? user?.name ?? '—'
  const displayEmail = profile?.email ?? user?.email ?? '—'
  const displayPhone = profile?.phone ?? user?.phone ?? ''
  const history = splitProfileHistory(bookings)
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    : null
  const outfit = OUTFITS[getDominantOutfit(bookings)]

  async function saveName() {
    const trimmed = name.trim()
    setNameError('')
    setNameSaved(false)
    if (!trimmed) {
      setNameError('Введите имя')
      return
    }
    setNameBusy(true)
    try {
      const next = await apiUpdateProfileName(trimmed)
      setProfile((prev) => prev ? { ...prev, ...next, name: next.name } : prev)
      updateUser({ name: next.name ?? trimmed, avatar: trimmed.slice(0, 2).toUpperCase() })
      setNameSaved(true)
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Не удалось сохранить имя')
    } finally {
      setNameBusy(false)
    }
  }

  async function requestEmail() {
    setEmailError('')
    setEmailSaved(false)
    if (!newEmail.includes('@')) {
      setEmailError('Укажите корректный email')
      return
    }
    setEmailBusy(true)
    try {
      await apiRequestEmailChange(newEmail)
      setEmailSent(true)
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Не удалось отправить код')
    } finally {
      setEmailBusy(false)
    }
  }

  async function confirmEmail() {
    setEmailError('')
    setEmailBusy(true)
    try {
      const next = await apiConfirmEmailChange(newEmail, emailCode)
      setProfile((prev) => prev ? { ...prev, email: next.email } : prev)
      updateUser({ email: next.email })
      setEmailSaved(true)
      setEmailSent(false)
      setEmailCode('')
      setNewEmail('')
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Неверный код')
    } finally {
      setEmailBusy(false)
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setPwdError('')
    setPwdSuccess(false)
    const nextErrors: Record<string, string> = {}
    if (!currentPassword) nextErrors.currentPassword = 'Введите текущий пароль'
    if (newPassword.length < 6) nextErrors.newPassword = 'Пароль должен быть не короче 6 символов'
    if (newPassword !== confirmPassword) nextErrors.confirmPassword = 'Пароли не совпадают'
    if (currentPassword && newPassword && currentPassword === newPassword) {
      nextErrors.newPassword = 'Новый пароль должен отличаться от текущего'
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setPwdBusy(true)
    try {
      await apiChangePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwdSuccess(true)
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Не удалось сменить пароль')
    } finally {
      setPwdBusy(false)
    }
  }

  return (
    <div className="dashboard-page">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#F1F5F9', marginBottom: 2, fontFamily: 'var(--font-display)' }}>Профиль</h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>Управление аккаунтом и личными данными</p>
      </motion.div>

      <div className="dashboard-profile-layout">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div style={{ background: 'linear-gradient(135deg, #1a3a2a, #162d40)', borderRadius: 24, padding: '28px 24px', position: 'relative', overflow: 'hidden' }}>
            <button
              type="button"
              aria-label={editing ? 'Закрыть редактирование' : 'Редактировать'}
              aria-pressed={editing}
              onClick={() => setEditing((open) => !open)}
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                zIndex: 1,
                width: 36,
                height: 36,
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.14)',
                background: editing ? 'rgba(34,197,94,0.22)' : 'rgba(255,255,255,0.08)',
                color: editing ? '#4ade80' : 'rgba(255,255,255,0.88)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <Pencil size={15} />
            </button>
            <div style={{ position: 'absolute', bottom: -36, right: -28, width: 110, height: 110, borderRadius: '50%', background: 'rgba(34,197,94,0.08)' }} />
            <div style={{ position: 'absolute', bottom: -20, left: 20, width: 80, height: 80, borderRadius: '50%', background: 'rgba(59,130,246,0.08)' }} />
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
              <CharacterAvatar size={112} />
              <div>
                <h2 style={{ fontSize: 19, fontWeight: 800, color: '#fff', margin: '0 0 4px' }}>
                  {loading ? '…' : displayName}
                </h2>
                <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, margin: '0 0 6px' }}>{displayEmail}</p>
                {displayPhone ? (
                  <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, margin: '0 0 10px' }}>{displayPhone}</p>
                ) : null}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(34,197,94,0.2)', border: '1px solid rgba(34,197,94,0.35)', padding: '4px 12px', borderRadius: 100 }}>
                  <span style={{ color: '#22c55e', fontSize: 12, fontWeight: 700 }}>{outfit.label}</span>
                </div>
                <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, margin: '10px 0 0', lineHeight: 1.5, maxWidth: 220 }}>
                  {outfit.caption}
                </p>
              </div>
            </div>
            <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 22 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', background: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: '12px 8px' }}>
                <CalendarCheck size={16} color="rgba(255,255,255,0.6)" style={{ marginBottom: 4 }} />
                <div style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}>{bookings.length}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>Всего броней</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', background: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: '12px 8px' }}>
                <Clock size={16} color="rgba(255,255,255,0.6)" style={{ marginBottom: 4 }} />
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>{memberSince ?? '—'}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>С нами с</div>
              </div>
            </div>
          </div>
          <motion.button
            onClick={() => { logout(); navigate('/login') }}
            style={{ width: '100%', marginTop: 16, padding: '15px', borderRadius: 14, border: '1px solid rgba(239,68,68,0.2)', background: 'rgba(239,68,68,0.06)', color: '#f87171', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
          >
            <LogOut size={17} />
            Выйти из аккаунта
          </motion.button>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {editing && (
      <section className="card" style={{ padding: 22 }}>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#f1f5f9' }}>Имя и почта</div>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13, lineHeight: 1.45 }}>
            Телефон только для просмотра. Новая почта начнёт работать после кода из письма.
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={labelStyle}>ИМЯ</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, width: 'auto', minWidth: 0, flex: 1 }} />
                <button
                  type="button"
                  onClick={() => void saveName()}
                  disabled={nameBusy}
                  style={{
                    flexShrink: 0,
                    border: 'none',
                    borderRadius: 12,
                    padding: '12px 16px',
                    background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {nameBusy ? '…' : 'Сохранить'}
                </button>
              </div>
              {nameError && <p style={{ color: '#f87171', fontSize: 13, margin: '6px 0 0' }}>{nameError}</p>}
              {nameSaved && <p style={{ color: '#16a34a', fontSize: 13, margin: '6px 0 0' }}>Имя сохранено</p>}
            </div>
            <div>
              <label style={labelStyle}>ТЕЛЕФОН</label>
              <div style={{ ...inputStyle, color: '#94a3b8' }}>{displayPhone || 'Не указан'}</div>
            </div>
            <div>
              <label style={labelStyle}>НОВАЯ ПОЧТА</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  value={newEmail}
                  onChange={(e) => { setNewEmail(e.target.value); setEmailSent(false) }}
                  placeholder="name@mail.ru"
                  style={{ ...inputStyle, width: 'auto', minWidth: 0, flex: 1 }}
                  autoComplete="email"
                />
                <button
                  type="button"
                  onClick={() => void requestEmail()}
                  disabled={emailBusy}
                  style={{
                    flexShrink: 0,
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(255,255,255,0.04)',
                    color: '#e2e8f0',
                    borderRadius: 12,
                    padding: '12px 16px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  Отправить код
                </button>
              </div>
              {emailSent && (
                <div style={{ marginTop: 10 }}>
                  <label style={labelStyle}>КОД ИЗ ПИСЬМА</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input value={emailCode} onChange={(e) => setEmailCode(e.target.value)} style={{ ...inputStyle, width: 'auto', minWidth: 0, flex: 1 }} inputMode="numeric" />
                    <button
                      type="button"
                      onClick={() => void confirmEmail()}
                      disabled={emailBusy || emailCode.trim().length < 4}
                      style={{
                        flexShrink: 0,
                        border: 'none',
                        borderRadius: 12,
                        padding: '12px 16px',
                        background: '#1d4ed8',
                        color: '#fff',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      Подтвердить
                    </button>
                  </div>
                </div>
              )}
              {emailError && <p style={{ color: '#f87171', fontSize: 13, margin: '6px 0 0' }}>{emailError}</p>}
              {emailSaved && <p style={{ color: '#16a34a', fontSize: 13, margin: '6px 0 0' }}>Email обновлён</p>}
            </div>
        </div>
      </section>
      )}

      <section className="card" style={{ padding: 20 }} data-testid="profile-history">
        <h2 style={{ fontSize: 16, fontWeight: 800, color: '#f1f5f9', marginBottom: 12 }}>Предстоящие</h2>
        {history.upcoming.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 14px' }}>Предстоящих броней нет</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {history.upcoming.map((booking) => (
              <HistoryRow key={booking.id} booking={booking} />
            ))}
          </div>
        )}
        {history.past.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {history.past.map((booking) => (
              <HistoryRow key={booking.id} booking={booking} muted />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => navigate('/dashboard/bookings')}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#16a34a',
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: 'inherit',
            padding: 0,
          }}
        >
          Все брони
        </button>
      </section>

      {features.clientReviews && (
        <section className="card" style={{ padding: 20 }}>
          <MyClientReviewsSection />
        </section>
      )}

      <section className="card" style={{ padding: '8px 18px 16px' }}>
        <button
          type="button"
          onClick={() => setPasswordOpen((open) => !open)}
          aria-expanded={passwordOpen}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: 'transparent',
            border: 'none',
            color: '#f1f5f9',
            padding: '12px 0',
            cursor: 'pointer',
            fontFamily: 'inherit',
            textAlign: 'left',
          }}
        >
          <ShieldCheck size={17} color="#3b82f6" />
          <span style={{ flex: 1, fontWeight: 700 }}>Смена пароля</span>
          <ChevronDown size={16} style={{ transform: passwordOpen ? 'rotate(180deg)' : undefined }} />
        </button>
        {passwordOpen && (
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="password" value={currentPassword} onChange={(e) => { setCurrentPassword(e.target.value); clearError('currentPassword') }} placeholder="Текущий пароль" autoComplete="current-password" style={{ ...inputStyle, ...errorInputStyle(Boolean(errors.currentPassword)) }} />
            <FieldError message={errors.currentPassword} />
            <input type="password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); clearError('newPassword') }} onInvalid={handleInvalid('newPassword')} placeholder="Новый пароль" minLength={6} autoComplete="new-password" style={{ ...inputStyle, ...errorInputStyle(Boolean(errors.newPassword)) }} />
            <FieldError message={errors.newPassword} />
            <input type="password" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); clearError('confirmPassword') }} placeholder="Повторите пароль" autoComplete="new-password" style={{ ...inputStyle, ...errorInputStyle(Boolean(errors.confirmPassword)) }} />
            <FieldError message={errors.confirmPassword} />
            <AnimatePresence>
              {pwdSuccess && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: '#16a34a', fontSize: 13, margin: 0 }}><CheckCircle2 size={14} /> Пароль обновлён</motion.p>}
              {pwdError && <p style={{ color: '#f87171', fontSize: 13, margin: 0 }}>{pwdError}</p>}
            </AnimatePresence>
            <button type="submit" disabled={pwdBusy} style={{ border: 'none', borderRadius: 12, padding: '12px 14px', background: 'linear-gradient(135deg, #22c55e, #16a34a)', color: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
              {pwdBusy ? 'Сохраняем…' : 'Сохранить новый пароль'}
            </button>
          </form>
        )}
      </section>

      {canRestart && (
        <button
          type="button"
          onClick={() => {
            const meta = restartGuide()
            navigate(meta.path)
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            alignSelf: 'flex-start',
            border: '1px solid rgba(255,255,255,0.1)',
            background: 'transparent',
            color: '#94a3b8',
            borderRadius: 12,
            padding: '8px 12px',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          <Compass size={14} />
          Пройти тур снова
          <ChevronRight size={14} />
        </button>
      )}
        </motion.div>
      </div>
    </div>
  )
}

function HistoryRow({ booking, muted = false }: { booking: Booking; muted?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, opacity: muted ? 0.75 : 1 }}>
      <span style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600 }}>{bookingTitle(booking)}</span>
      <span style={{ color: '#64748b', fontSize: 12 }}>{booking.date}{booking.time ? `, ${booking.time}` : ''}</span>
    </div>
  )
}

