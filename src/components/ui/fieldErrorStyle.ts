import type { CSSProperties } from 'react'

export function errorInputStyle(hasError: boolean): CSSProperties {
  return hasError
    ? { borderColor: 'rgba(248,113,113,0.55)', boxShadow: '0 0 0 3px rgba(248,113,113,0.12)' }
    : {}
}
