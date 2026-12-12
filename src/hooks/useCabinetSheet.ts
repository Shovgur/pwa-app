import { useSearchParams } from 'react-router-dom'
import { parseSheetParam, type CabinetItem } from '../lib/cabinetCatalog'

export function useCabinetSheet() {
  const [params, setParams] = useSearchParams()
  const target = parseSheetParam(params.get('sheet'))

  function open(item: Pick<CabinetItem, 'kind' | 'ref'>) {
    if (item.kind !== 'pool' && item.kind !== 'poker') return
    const next = new URLSearchParams(params)
    next.set('sheet', `${item.kind}:${item.ref}`)
    setParams(next)
  }

  function close() {
    const next = new URLSearchParams(params)
    next.delete('sheet')
    setParams(next, { replace: true })
  }

  return { target, open, close }
}
