import { useState, useEffect, useCallback, useRef } from 'react'
import { createSyncSession, type SyncSessionStatus } from '../infra/sync/sync-session'
import type { SyncConfigOverrides } from '../infra/sync/config'
import type { SyncInvitation } from '../infra/sync/invitation'
import { loadSyncConfigOverrides } from '../lib/sync-preferences'

export interface UseSyncOptions {
  groupId: string
  configOverrides?: SyncConfigOverrides
}

function idle(groupId: string): SyncSessionStatus {
  return {
    state: 'idle',
    peerId: null,
    remotePeerId: null,
    remotePeerIds: [],
    groupId,
    error: null,
    report: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    message: '',
    transferDirection: null,
    transferCompletedChunks: 0,
    transferTotalChunks: 0,
  }
}

export function useSync({ groupId, configOverrides }: UseSyncOptions) {
  const [status, setStatus] = useState<SyncSessionStatus>(() => idle(groupId))
  const sessionRef = useRef<ReturnType<typeof createSyncSession> | null>(null)

  useEffect(() => () => {
    sessionRef.current?.destroy()
    sessionRef.current = null
  }, [groupId, configOverrides])

  const start = useCallback(async (invitation: SyncInvitation, role: 'host' | 'guest') => {
    if (sessionRef.current) return
    const storedConfig = loadSyncConfigOverrides()
    const effectiveConfig = {
      ...storedConfig,
      ...configOverrides,
      peerJs: { ...storedConfig.peerJs, ...configOverrides?.peerJs },
      iceServers: configOverrides?.iceServers ?? storedConfig.iceServers,
    }
    const session = createSyncSession(groupId, invitation, effectiveConfig)
    sessionRef.current = session
    session.subscribe(setStatus)
    if (role === 'host') await session.startAsHost()
    else await session.joinSession()
  }, [groupId, configOverrides])

  const startAsHost = useCallback((invitation: SyncInvitation) => start(invitation, 'host'), [start])
  const joinSession = useCallback((invitation: SyncInvitation) => start(invitation, 'guest'), [start])

  const reset = useCallback(() => {
    sessionRef.current?.destroy()
    sessionRef.current = null
    setStatus(idle(groupId))
  }, [groupId])

  return { ...status, startAsHost, joinSession, reset }
}
