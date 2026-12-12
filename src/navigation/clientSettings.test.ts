import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')

function source(path: string) {
  return readFileSync(resolve(root, path), 'utf8')
}

describe('client settings entry points', () => {
  it('пункта «Настройки» нет в кабинете и публичном меню', () => {
    const files = [
      'components/Sidebar.tsx',
      'components/DashboardTopbar.tsx',
      'components/layout/PublicLayout.tsx',
      'components/MobileNav.tsx',
    ]
    for (const file of files) {
      expect(source(file)).not.toContain('Настройки')
      expect(source(file)).not.toContain('/dashboard/settings')
    }
  })

  it('/dashboard/settings уводит на профиль', () => {
    const page = source('pages/DashboardPage.tsx')
    expect(page).toContain('path="settings"')
    expect(page).toContain('<Navigate to="/dashboard/profile" replace />')
    expect(page).not.toContain('SettingsTab')
  })
})
