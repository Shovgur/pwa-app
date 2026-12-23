import { NoIndexHead } from './SeoHead'
import { Button } from './ui/Button'
import { colors } from '../theme/tokens'

export function ChunkLoadErrorScreen() {
  return (
    <div className="page-center" role="alert">
      <NoIndexHead title="Не удалось загрузить кабинет" />
      <h1 style={{ fontSize: 28, fontWeight: 800, color: colors.text, marginBottom: 12 }}>
        Не удалось загрузить кабинет
      </h1>
      <p style={{ color: colors.muted, marginBottom: 20, maxWidth: 420 }}>
        Страница не открылась. Обычно так бывает, если сайт обновился, пока вкладка была открыта.
        Обновите страницу, чтобы загрузить новую версию.
      </p>
      <Button type="button" onClick={() => window.location.reload()}>
        Обновить страницу
      </Button>
    </div>
  )
}
