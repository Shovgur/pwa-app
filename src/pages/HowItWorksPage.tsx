import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useInView, useScroll, useTransform, AnimatePresence } from 'framer-motion'
import {
  Search, Calendar, CheckCircle2, MapPin, Star,
  ChevronDown, ArrowRight, Shield, Zap, Users, ClipboardList,
} from 'lucide-react'
import { Button } from '../components/ui/Button'
import { SeoHead } from '../components/SeoHead'
import { SELLER } from '../content/legal'
import { colors } from '../theme/tokens'

/* ── Step data ── */
const STEPS = [
  {
    n: '01',
    icon: Search,
    color: colors.blue,
    dim: colors.blueDim,
    title: 'Выбери площадку',
    subtitle: 'Бассейны и покер',
    desc: 'Открой каталог и выбери категорию: сейчас доступны бассейны и покерные турниры Friendly Poker. Отфильтруй по городу или найди площадку по названию.',
    bullets: [
      'Бассейны с живым расписанием сеансов',
      'Покер-клубы Friendly Poker с расписанием турниров',
      'Картинг, лофты и отели — скоро',
    ],
    visual: <CatalogVisual />,
  },
  {
    n: '02',
    icon: Calendar,
    color: colors.green,
    dim: colors.greenDim,
    title: 'Выбери сеанс или турнир',
    subtitle: 'Сначала день, потом время',
    desc: 'На странице площадки выбери день и подходящий вариант. Бассейн — сеанс с количеством свободных мест. Покер — турнир с бай-ином, стеком и числом записавшихся игроков.',
    bullets: [
      'Бассейн: время сеанса, цена и сколько мест осталось',
      'Покер: время старта, бай-ин, стек, до скольки идёт запись',
      'Занятые сеансы и турниры без мест недоступны для выбора',
    ],
    visual: <CalendarVisual />,
  },
  {
    n: '03',
    icon: ClipboardList,
    color: colors.orange,
    dim: colors.orangeDim,
    title: 'Проверь сумму',
    subtitle: 'Итог виден до оплаты',
    desc: 'Сводка справа (на телефоне — внизу) показывает, что ты выбрал и сколько заплатишь. Для бассейна укажи, сколько взрослых и, если у сеанса есть детский билет, сколько детей.',
    bullets: [
      'Бассейн: взрослые и дети (если детский билет предусмотрен)',
      'Покер: стоимость участия в турнире',
      'Сумма пересчитывается сразу',
    ],
    visual: <SummaryVisual />,
  },
  {
    n: '04',
    icon: CheckCircle2,
    color: '#A855F7',
    dim: 'rgba(168,85,247,0.15)',
    title: 'Запишись и оплати',
    subtitle: 'Оплата онлайн',
    desc: 'Нажми «Оплатить» (бассейн) или «Записаться и оплатить» (покер) и заверши оплату онлайн. Если ты ещё не вошёл, сайт предложит зарегистрироваться и вернёт тебя к выбору. У бесплатных турниров кнопка называется «Записаться».',
    bullets: [
      'Регистрация нужна только на этом шаге',
      'Спортивный покер — без денежных ставок: платится только взнос за участие',
      'Записи и брони — в личном кабинете',
    ],
    visual: <ConfirmVisual />,
  },
]

const FAQ = [
  { q: 'Нужна ли регистрация для просмотра площадок?', a: 'Нет. Каталог и страницы площадок открыты без регистрации. Аккаунт нужен, когда оформляешь запись или бронь.' },
  { q: 'Можно ли отменить бронь или вернуть деньги?', a: `Правила отмены и возврата зависят от площадки, а общие условия описаны в оферте (раздел «Отмена, неявка и возврат»). Если нужна помощь, напиши на ${SELLER.email} или позвони по ${SELLER.phoneDisplay}.` },
  { q: 'Что входит в стоимость?', a: 'Цена, которую ты видишь в сводке: сеанс в бассейне или взнос за участие в покерном турнире. Реэнтри в турнире, если он предусмотрен, оплачивается в клубе.' },
  { q: 'Что такое спортивный покер?', a: 'Турниры Friendly Poker без денежных ставок: при записи платится только взнос за участие, который указан в карточке турнира.' },
  { q: 'Что происходит после оплаты?', a: 'Бронь или запись появляется в личном кабинете. Если площадка не может принять тебя, возврат делается по правилам оферты.' },
]

/* ── Visual components ── */

function VisualNote() {
  return (
    <p style={{ margin: '14px 0 0', fontSize: 11, color: colors.muted, lineHeight: 1.4 }}>
      Схематичная иллюстрация шага, не реальное расписание
    </p>
  )
}

function CatalogVisual() {
  const cards = [
    { label: 'Бассейн', hint: 'Живое расписание сеансов', color: colors.blue, soon: false },
    { label: 'Покер-клуб', hint: 'Турниры Friendly Poker', color: '#2E5FFF', soon: false },
    { label: 'Картинг', hint: 'Скоро на BookinGo', color: colors.orange, soon: true },
  ]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
        {['Все', 'Бассейны', 'Покер'].map((t, i) => (
          <motion.div
            key={t}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            style={{
              padding: '6px 14px', borderRadius: 100, fontSize: 12, fontWeight: 600,
              background: i === 0 ? colors.blue : 'rgba(255,255,255,0.06)',
              color: i === 0 ? '#fff' : colors.text2,
              border: `1px solid ${i === 0 ? colors.blue : 'rgba(255,255,255,0.1)'}`,
            }}
          >{t}</motion.div>
        ))}
      </div>
      {cards.map((c, i) => (
        <motion.div
          key={c.label}
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: c.soon ? 0.55 : 1, x: 0 }}
          transition={{ delay: 0.15 + i * 0.1, type: 'spring', stiffness: 200, damping: 20 }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 16px', borderRadius: 16,
            background: 'rgba(255,255,255,0.04)',
            border: `1px solid rgba(255,255,255,0.08)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: `${c.color}22`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <MapPin size={16} color={c.color} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: colors.text }}>{c.label}</div>
              <div style={{ fontSize: 11, color: colors.muted }}>{c.hint}</div>
            </div>
          </div>
          {c.soon && <div style={{ fontSize: 11, fontWeight: 700, color: colors.muted }}>Скоро</div>}
        </motion.div>
      ))}
      <VisualNote />
    </div>
  )
}

function CalendarVisual() {
  const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
  const slots = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00']
  const busy = new Set([1, 3, 5])
  const [selected, setSelected] = useState(2)
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {days.map((d, i) => (
          <motion.div
            key={d}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => setSelected(i)}
            style={{
              flex: 1, textAlign: 'center', padding: '8px 4px', borderRadius: 12, cursor: 'pointer',
              background: selected === i ? colors.green : 'rgba(255,255,255,0.04)',
              border: `1px solid ${selected === i ? colors.green : 'rgba(255,255,255,0.08)'}`,
              fontSize: 11, fontWeight: 600,
              color: selected === i ? '#fff' : colors.text2,
              transition: 'all 0.18s',
            }}
          >
            <div>{d}</div>
          </motion.div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {slots.map((s, i) => (
          <motion.div
            key={s}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 + i * 0.04 }}
            style={{
              padding: '10px 14px', borderRadius: 12, fontSize: 13, fontWeight: 600,
              textAlign: 'center',
              background: busy.has(i) ? 'rgba(255,255,255,0.02)' : i === 4 ? colors.greenDim : 'rgba(255,255,255,0.05)',
              border: `1px solid ${busy.has(i) ? 'rgba(255,255,255,0.04)' : i === 4 ? colors.green : 'rgba(255,255,255,0.1)'}`,
              color: busy.has(i) ? colors.muted : i === 4 ? colors.green : colors.text,
              textDecoration: busy.has(i) ? 'line-through' : 'none',
            }}
          >{s}</motion.div>
        ))}
      </div>
      <VisualNote />
    </div>
  )
}

function SummaryVisual() {
  const rows = [
    { label: 'Площадка', val: 'Название' },
    { label: 'Сеанс или турнир', val: 'Дата и время' },
    { label: 'Взрослые / дети', val: 'Бассейн' },
    { label: 'Бай-ин', val: 'Покер' },
  ]
  return (
    <div style={{ padding: '16px', borderRadius: 16, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
      <div style={{ fontSize: 11, color: colors.muted, marginBottom: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Сводка</div>
      {rows.map(r => (
        <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 13, color: colors.text2 }}>{r.label}</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: colors.text }}>{r.val}</span>
        </div>
      ))}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>Итого</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: colors.green }}>сумма в ₽</span>
      </div>
      <VisualNote />
    </div>
  )
}

function ConfirmVisual() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ padding: '14px', borderRadius: 16, background: colors.green, textAlign: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>Оплатить</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>бассейн</div>
      </div>
      <div style={{ padding: '14px', borderRadius: 16, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', textAlign: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.text }}>Записаться и оплатить</div>
        <div style={{ fontSize: 11, color: colors.muted, marginTop: 2 }}>покер. Бесплатный турнир — «Записаться»</div>
      </div>
      <div style={{ padding: '14px 16px', borderRadius: 16, background: colors.greenDim, border: `1px solid ${colors.green}44`, display: 'flex', gap: 10, alignItems: 'center' }}>
        <CheckCircle2 size={22} color={colors.green} />
        <span style={{ fontSize: 12, color: colors.text2, lineHeight: 1.4 }}>Запись и бронь появятся в личном кабинете</span>
      </div>
      <VisualNote />
    </div>
  )
}

/* ── Step section ── */
function StepSection({ step, index }: { step: typeof STEPS[0]; index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-80px' })
  const isEven = index % 2 === 0

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      animate={inView ? { opacity: 1 } : {}}
      transition={{ duration: 0.4 }}
      className="how-step"
    >
      {/* Text */}
      <motion.div
        initial={{ opacity: 0, x: isEven ? -40 : 40 }}
        animate={inView ? { opacity: 1, x: 0 } : {}}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
        className={isEven ? 'how-step-text' : 'how-step-text how-step-text--right'}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 14,
            background: step.dim,
            border: `1px solid ${step.color}33`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <step.icon size={22} color={step.color} />
          </div>
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
            color: step.color,
          }}>Шаг {step.n}</span>
        </div>

        <h2 style={{
          fontSize: 'clamp(28px, 3.5vw, 44px)', fontWeight: 800, lineHeight: 1.1,
          letterSpacing: '-0.03em', marginBottom: 8, color: colors.text,
        }}>{step.title}</h2>
        <p style={{ fontSize: 14, fontWeight: 600, color: step.color, marginBottom: 20 }}>{step.subtitle}</p>
        <p style={{ fontSize: 16, color: colors.text2, lineHeight: 1.7, marginBottom: 28, maxWidth: 440 }}>{step.desc}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {step.bullets.map((b, i) => (
            <motion.div
              key={b}
              initial={{ opacity: 0, x: -12 }}
              animate={inView ? { opacity: 1, x: 0 } : {}}
              transition={{ delay: 0.3 + i * 0.08, duration: 0.4 }}
              style={{ display: 'flex', alignItems: 'center', gap: 10 }}
            >
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: step.color, flexShrink: 0 }} />
              <span style={{ fontSize: 14, color: colors.text2 }}>{b}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Visual card */}
      <motion.div
        initial={{ opacity: 0, x: isEven ? 40 : -40, scale: 0.96 }}
        animate={inView ? { opacity: 1, x: 0, scale: 1 } : {}}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        className={isEven ? 'how-step-visual' : 'how-step-visual how-step-visual--left'}
      >
        <div style={{
          borderRadius: 28, padding: 28,
          background: 'rgba(255,255,255,0.03)',
          border: `1px solid rgba(255,255,255,0.08)`,
          backdropFilter: 'blur(8px)',
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
            color: colors.muted, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: step.color }} />
            BookinGo · Шаг {step.n}
          </div>
          {step.visual}
        </div>
      </motion.div>
    </motion.div>
  )
}

/* ── FAQ item ── */
function FaqItem({ q, a, index }: { q: string; a: string; index: number }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ delay: index * 0.07, duration: 0.5 }}
      style={{
        borderRadius: 18, overflow: 'hidden',
        border: `1px solid ${open ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)'}`,
        background: open ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)',
        transition: 'border-color 0.2s, background 0.2s',
      }}
    >
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '22px 24px', background: 'transparent', border: 'none', cursor: 'pointer',
          color: colors.text, textAlign: 'left', gap: 16,
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>{q}</span>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25 }} style={{ flexShrink: 0 }}>
          <ChevronDown size={20} color={colors.muted} />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <p style={{ padding: '0 24px 22px', fontSize: 15, color: colors.text2, lineHeight: 1.7, margin: 0 }}>{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ── Perks strip ── */
const PERKS = [
  { icon: Zap, label: 'Живое расписание', color: colors.green },
  { icon: Shield, label: 'Оплата онлайн', color: colors.blue },
  { icon: Star, label: 'Сумма видна до оплаты', color: '#A855F7' },
  { icon: Users, label: 'Поддержка по телефону и почте', color: colors.orange },
]

/* ── Page ── */
export function HowItWorksPage() {
  const { scrollYProgress } = useScroll()
  const progressWidth = useTransform(scrollYProgress, [0, 1], ['0%', '100%'])

  return (
    <div style={{ width: '100%' }}>
      <SeoHead
        title="Как это работает — бронирование площадок"
        description="Как за 4 шага записаться в бассейн или на покерный турнир: выбери площадку, сеанс, проверь сумму и оплати онлайн."
        path="/how-it-works/"
      />

      {/* Scroll progress bar */}
      <motion.div
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, height: 2,
          background: colors.green, scaleX: scrollYProgress,
          transformOrigin: 'left', zIndex: 100,
          width: progressWidth,
        }}
      />

      {/* Hero */}
      <section style={{ position: 'relative', overflow: 'hidden' }}>
        <div className="site-container" style={{ paddingTop: 96, paddingBottom: 80, textAlign: 'center' }}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '8px 18px', borderRadius: 100,
              background: colors.greenDim, border: `1px solid rgba(34,197,94,0.25)`,
              marginBottom: 32,
            }}
          >
            <Zap size={14} color={colors.green} />
            <span style={{ fontSize: 13, fontWeight: 600, color: colors.green }}>4 шага до готовой брони</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            style={{
              fontSize: 'clamp(38px, 5vw, 68px)', fontWeight: 800, lineHeight: 1.05,
              letterSpacing: '-0.03em', marginBottom: 20, color: colors.text,
            }}
          >
            Как это<br />
            <span className="gradient-text">работает</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            style={{ fontSize: 18, color: colors.text2, lineHeight: 1.7, maxWidth: 520, margin: '0 auto 48px' }}
          >
            Выбери сеанс в бассейне или турнир по спортивному покеру и оплати онлайн — без звонков и переписок.
          </motion.p>

          {/* Step numbers overview */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="how-steps-overview"
          >
            {STEPS.map((s, i) => (
              <div key={s.n} style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 14px', borderRadius: 18,
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                    background: s.dim, border: `1px solid ${s.color}33`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <s.icon size={14} color={s.color} />
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: colors.text2 }}>{s.title}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.1)' }} />
                )}
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Steps */}
      <div style={{ position: 'relative' }}>
        {/* Divider lines between steps */}
        {STEPS.map((step, i) => (
          <div key={step.n} style={{ position: 'relative' }}>
            {i > 0 && (
              <div style={{
                position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)',
                width: 1, height: 40, background: `linear-gradient(to bottom, rgba(255,255,255,0.08), transparent)`,
              }} />
            )}
            <div className="site-container">
              <StepSection step={step} index={i} />
            </div>
            {i < STEPS.length - 1 && (
              <div style={{ height: 1, background: 'rgba(255,255,255,0.05)', maxWidth: 900, margin: '0 auto' }} />
            )}
          </div>
        ))}
      </div>

      {/* Perks strip */}
      <section className="site-container" style={{ paddingTop: 24, paddingBottom: 80 }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 16, padding: '32px 40px', borderRadius: 28,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          {PERKS.map((p, i) => (
            <motion.div
              key={p.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              style={{ display: 'flex', alignItems: 'center', gap: 12 }}
            >
              <div style={{
                width: 40, height: 40, borderRadius: 12, flexShrink: 0,
                background: `${p.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <p.icon size={19} color={p.color} />
              </div>
              <span style={{ fontSize: 14, fontWeight: 600, color: colors.text2, lineHeight: 1.4 }}>{p.label}</span>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* FAQ */}
      <section className="site-container" style={{ paddingBottom: 80 }}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="section-heading"
        >
          <h2>Частые вопросы</h2>
          <p>Всё, что нужно знать перед первым бронированием</p>
        </motion.div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 720, margin: '0 auto' }}>
          {FAQ.map((f, i) => <FaqItem key={f.q} q={f.q} a={f.a} index={i} />)}
        </div>
      </section>

      {/* CTA */}
      <section className="site-container" style={{ paddingBottom: 100 }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          style={{
            textAlign: 'center', padding: '72px 48px', borderRadius: 32,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(255,255,255,0.08)',
            position: 'relative', overflow: 'hidden',
          }}
        >
          <motion.div
            style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(34,197,94,0.08) 0%, transparent 65%)' }}
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 4, repeat: Infinity }}
          />
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            style={{ position: 'relative', marginBottom: 24 }}
          >
            <CheckCircle2 size={52} color={colors.green} style={{ margin: '0 auto' }} />
          </motion.div>
          <h2 style={{ fontSize: 'clamp(26px, 3vw, 40px)', fontWeight: 800, marginBottom: 12, position: 'relative', letterSpacing: '-0.02em' }}>
            Готов попробовать?
          </h2>
          <p style={{ color: colors.muted, marginBottom: 36, position: 'relative', fontSize: 17, maxWidth: 400, margin: '0 auto 36px' }}>
            Открой каталог, выбери сеанс в бассейне или турнир и оплати онлайн
          </p>
          <Link to="/catalog/" style={{ position: 'relative' }}>
            <Button size="lg" icon={<ArrowRight size={18} />}>Смотреть площадки</Button>
          </Link>
        </motion.div>
      </section>

    </div>
  )
}
