/** Синхронизация каталога между вкладками после мутаций партнёра. */
export const VENUES_BROADCAST_CHANNEL = 'bookingo:venues'

export type VenuesBroadcastMessage = { type: 'refresh' }

export function notifyPublicVenuesChanged(): void {
  try {
    const ch = new BroadcastChannel(VENUES_BROADCAST_CHANNEL)
    const msg: VenuesBroadcastMessage = { type: 'refresh' }
    ch.postMessage(msg)
    ch.close()
  } catch {
    /* BroadcastChannel может быть недоступен */
  }
}

export function subscribePublicVenuesChanged(onRefresh: () => void): () => void {
  try {
    const ch = new BroadcastChannel(VENUES_BROADCAST_CHANNEL)
    const handler = (ev: MessageEvent<VenuesBroadcastMessage>) => {
      if (ev?.data?.type === 'refresh') onRefresh()
    }
    ch.addEventListener('message', handler)
    return () => {
      ch.removeEventListener('message', handler)
      ch.close()
    }
  } catch {
    return () => {}
  }
}
