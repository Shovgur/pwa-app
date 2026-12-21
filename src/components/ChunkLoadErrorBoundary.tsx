import { Component, type ReactNode } from 'react'
import {
  hasAttemptedChunkReload,
  isChunkLoadError,
  isChunkReloadInFlight,
  tryReloadOnce,
} from '../lib/chunkLoadRecovery'
import { FullPageLoader } from './ui/Loaders'
import { ChunkLoadErrorScreen } from './ChunkLoadErrorScreen'

type Props = { children: ReactNode }
type State = { error: unknown | null }

export class ChunkLoadErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error }
  }

  componentDidCatch(error: unknown) {
    if (!isChunkLoadError(error)) return
    tryReloadOnce()
  }

  render() {
    const { error } = this.state
    if (error == null) return this.props.children

    if (isChunkLoadError(error)) {
      if (!hasAttemptedChunkReload() || isChunkReloadInFlight()) {
        return <FullPageLoader message="Обновляем страницу..." />
      }
      return <ChunkLoadErrorScreen />
    }

    throw error
  }
}
