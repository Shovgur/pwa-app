export interface ShowcaseCard {
  comingSoon: boolean
  to?: string
  badge: string
  title: string
  location: string
  price: string
  pricePrefix?: string
  description: string
  gradient: string
  image?: string
  imageFit?: 'cover' | 'contain'
}

export function poolCountCaption(count: number) {
  const n = Math.abs(count) % 100
  const n1 = n % 10
  const word = n > 10 && n < 20
    ? 'бассейнов'
    : n1 === 1
      ? 'бассейн'
      : n1 >= 2 && n1 <= 4
        ? 'бассейна'
        : 'бассейнов'
  return `${count} ${word} · лофты и залы скоро`
}

export function buildPartnerShowcase(pool: {
  code: string
  name: string
  city: string
  price: string
  image?: string
} | null, poker: {
  id: string
  name: string
  city: string
  image?: string
} | null = null): ShowcaseCard[] {
  return [
    {
      comingSoon: false,
      to: pool ? `/pools/${pool.code}` : '/catalog?type=pool',
      badge: '🏊 Бассейн',
      title: pool?.name || 'Бассейны',
      location: pool?.city || 'Живое расписание',
      price: pool?.price || '',
      description: 'Живое расписание сеансов. Оплата на BookinGo.',
      gradient: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
      image: pool?.image,
    },
    {
      comingSoon: false,
      to: poker ? `/poker/${poker.id}` : '/catalog?type=poker',
      badge: '♠ Покер',
      title: poker?.name || 'Покер-клубы',
      location: poker?.city || 'Турниры Friendly Poker',
      price: 'Запись',
      pricePrefix: '',
      description: 'Запись и оплата на BookinGo.',
      gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
      image: poker?.image,
      imageFit: 'contain',
    },
    {
      comingSoon: true,
      badge: 'Картинг',
      title: 'Картинг',
      location: 'Скоро на BookinGo',
      price: '',
      description: '',
      gradient: 'linear-gradient(145deg, #1e1b4b 0%, #312e81 100%)',
    },
  ]
}
