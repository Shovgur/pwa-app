import { SITE, catalogCardPath, isSafeCatalogId, publicCatalogPools } from './seo-catalog.mjs'

/** Публичные маршруты, для которых сборка пишет title/description/canonical/h1 в сырой HTML. */
export const SEO_SHELL_ROUTES = [
  {
    path: '/',
    title: 'BookinGo — бронируй площадки за одну минуту',
    description: 'Бассейны и покерные турниры с онлайн-записью и оплатой. Без звонков и переписок в мессенджерах',
    h1: 'Бронируй площадки за одну минуту',
  },
  {
    path: '/pools/',
    title: 'Бассейны онлайн — расписание и билеты | BookinGo',
    description: 'Бронируй сеансы в бассейны онлайн. Расписание, места и оплата на BookinGo.',
    h1: 'Бассейны',
  },
  {
    path: '/poker/',
    title: 'Покер-клубы | BookinGo',
    description: 'Турниры Friendly Poker. Запись и оплата на BookinGo.',
    h1: 'Покер',
  },
  {
    path: '/partners/',
    title: 'Стать партнёром BookinGo',
    description:
      'Разместите свою площадку на BookinGo: онлайн-запись, бронирование и новые клиенты из каталога. Оставьте заявку на подключение.',
    h1: 'Разместите свою площадку на BookinGo',
  },
  {
    path: '/legal/privacy/',
    title: 'Политика конфиденциальности BookinGo',
    description: 'Политика в отношении обработки персональных данных пользователей сервиса BookinGo',
    h1: 'Политика конфиденциальности BookinGo',
  },
  {
    path: '/legal/oferta/',
    title: 'Публичная оферта BookinGo',
    description: 'Договор об использовании сервиса BookinGo и бронировании площадок для досуга',
    h1: 'Публичная оферта BookinGo',
  },
  {
    path: '/legal/reviews/',
    title: 'Правила отзывов BookinGo',
    description: 'Правила размещения отзывов о площадках и оценок клиентов после визита на платформе BookinGo',
    h1: 'Правила отзывов BookinGo',
  },
  {
    path: '/legal/consent/',
    title: 'Согласие на обработку персональных данных | BookinGo',
    description: 'Текст согласия субъекта персональных данных для форм BookinGo',
    h1: 'Согласие на обработку персональных данных',
  },
  {
    path: '/catalog/',
    title: 'Каталог площадок | BookinGo',
    description: 'Бассейны и покер-клубы. Лофты и залы скоро появятся на BookinGo.',
    h1: 'Все площадки',
  },
  {
    path: '/how-it-works/',
    title: 'Как это работает — бронирование площадок | BookinGo',
    description:
      'Как за 4 шага записаться в бассейн или на покерный турнир: выбери площадку, сеанс, проверь сумму и оплати онлайн.',
    h1: 'Как это работает',
  },
  {
    path: '/requisites/',
    title: 'Реквизиты | BookinGo',
    description: 'Индивидуальный предприниматель Новожилов Антон. ИНН 773435479282, ОГРНИП 325774600550880.',
    h1: 'Реквизиты',
  },
]

export function canonicalUrl(path) {
  return path === '/' ? `${SITE}/` : `${SITE}${path}`
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function renderSeoHeadTags(route) {
  const title = escapeHtml(route.title)
  const description = escapeHtml(route.description)
  const url = escapeHtml(canonicalUrl(route.path))
  return [
    `    <title data-seo-shell>${title}</title>`,
    `    <meta data-seo-shell name="description" content="${description}" />`,
    `    <link data-seo-shell rel="canonical" href="${url}" />`,
  ].join('\n')
}

export function renderSeoBody(route) {
  const h1 = escapeHtml(route.h1)
  const description = escapeHtml(route.description)
  const address = route.address ? `<p>${escapeHtml(route.address)}</p>` : ''
  return `<main data-seo-shell><h1>${h1}</h1>${address}<p>${description}</p></main>`
}

function visibleAddress(address, city) {
  const line = String(address ?? '').replace(/\s+/g, ' ').trim()
  const place = String(city ?? '').replace(/\s+/g, ' ').trim()
  if (line && place && !line.toLowerCase().includes(place.toLowerCase())) return `${line}, ${place}`
  return line || place
}

/** Карточки бассейнов и клубов из того же публичного каталога, что sitemap. */
export function catalogCardRoutes(pools, clubs) {
  const routes = []
  for (const pool of publicCatalogPools(pools)) {
    if (!isSafeCatalogId(pool.code) || !pool.name) continue
    const name = String(pool.name).trim()
    const address = visibleAddress(pool.address, pool.city)
    routes.push({
      path: catalogCardPath('pools', pool.code),
      title: `${name} — расписание и билеты онлайн | BookinGo`,
      description: `Сеансы ${name}. ${address}. Оплата на BookinGo.`,
      h1: name,
      address,
    })
  }
  for (const club of clubs ?? []) {
    if (!isSafeCatalogId(club?.id) || !club?.name) continue
    const name = String(club.name).trim()
    const address = visibleAddress(club.address, club.city)
    routes.push({
      path: catalogCardPath('poker', club.id),
      title: `${name} — турниры | BookinGo`,
      description: `Турниры ${name}. Запись и оплата на BookinGo.`,
      h1: name,
      address,
    })
  }
  return routes
}

export function applySeoShell(html, route) {
  if (!html.includes('<!-- seo-shell:start -->') || !html.includes('<!-- seo-shell-body:start -->')) {
    throw new Error('index.html: нет маркеров seo-shell')
  }
  const withHead = html.replace(
    /<!-- seo-shell:start -->[\s\S]*?<!-- seo-shell:end -->/,
    `<!-- seo-shell:start -->\n${renderSeoHeadTags(route)}\n    <!-- seo-shell:end -->`,
  )
  return withHead.replace(
    /<!-- seo-shell-body:start -->[\s\S]*?<!-- seo-shell-body:end -->/,
    `<!-- seo-shell-body:start -->${renderSeoBody(route)}<!-- seo-shell-body:end -->`,
  )
}
