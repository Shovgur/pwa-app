import { Link } from 'react-router-dom'
import { NoIndexHead } from '../components/SeoHead'
import { Button } from '../components/ui/Button'
import { colors } from '../theme/tokens'

interface NotFoundPageProps {
  variant?: 'notFound' | 'soon'
}

export function NotFoundPage({ variant = 'notFound' }: NotFoundPageProps) {
  const soon = variant === 'soon'
  const title = soon ? 'Раздел скоро появится' : 'Страница не найдена'

  return (
    <div className="page-center">
      <NoIndexHead title={title} />
      <h1 style={{ fontSize: 28, fontWeight: 800, color: colors.text, marginBottom: 12 }}>{title}</h1>
      <p style={{ color: colors.muted, marginBottom: 20 }}>
        {soon
          ? 'Эти площадки пока не подключены. Сейчас доступны бассейны и покер-клубы.'
          : 'Такого адреса нет. Возможно, ссылка устарела.'}
      </p>
      <Link to="/catalog/"><Button>К каталогу</Button></Link>
    </div>
  )
}
