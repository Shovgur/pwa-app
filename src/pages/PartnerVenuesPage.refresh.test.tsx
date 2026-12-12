import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('PartnerVenuesPage → public catalog', () => {
  it('после create/update/toggle/delete/assignManager вызывается notifyVenuesChanged', () => {
    const src = readFileSync(
      resolve(__dirname, 'PartnerVenuesPage.tsx'),
      'utf8',
    )
    const handlers = [
      'handleCreate',
      'handleUpdate',
      'handleToggle',
      'handleDelete',
      'handleAssignManager',
    ]
    for (const name of handlers) {
      const start = src.indexOf(`async function ${name}`)
      expect(start, name).toBeGreaterThanOrEqual(0)
      const chunk = src.slice(start, start + 600)
      expect(chunk, name).toContain('notifyVenuesChanged()')
    }
  })
})
