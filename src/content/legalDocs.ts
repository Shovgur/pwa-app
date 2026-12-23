/** Публичные юридические документы BookinGo — страницы на сайте. */

export const LEGAL_PAGES = [
  {
    href: '/legal/privacy/',
    label: 'Политика конфиденциальности',
  },
  {
    href: '/legal/oferta/',
    label: 'Оферта',
  },
  {
    href: '/legal/reviews/',
    label: 'Правила отзывов',
  },
  {
    href: '/legal/consent/',
    label: 'Согласие на ПДн',
  },
] as const

export const FOOTER_LEGAL_LINKS = [
  ...LEGAL_PAGES.map((doc) => ({
    href: doc.href,
    label: doc.label,
    download: null as string | null,
  })),
  { href: '/requisites/', label: 'Реквизиты', download: null as string | null },
]
