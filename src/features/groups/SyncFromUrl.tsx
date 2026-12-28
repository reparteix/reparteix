import { useCallback, useEffect, useId, useState } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router-dom'
import {
  RefreshCw,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Share2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useSync } from '@/hooks/useSync'
import { useStore } from '@/store'
import {
  isSyncInvitationExpired,
  parseSyncInvitation,
  type SyncInvitation,
} from '@/infra/sync/invitation'
import type { SyncReport } from '@/domain/services/sync'

const LOADING_STATES = new Set(['initializing', 'connecting', 'syncing', 'waiting-for-peer'])
const REQUEST_NEW_INVITATION = 'Demana que creïn una invitació nova al dispositiu d’origen.'

type InvitationProblem = 'invalid' | 'expired'
type InvitationLanding = {
  source: Location
  generation: number
  groupId: string
  invitation: SyncInvitation | null
  problem: InvitationProblem | null
}

function readInvitation(source: Location, generation: number): InvitationLanding {
  const parsed = source.hash ? null : parseSyncInvitation(new URLSearchParams(source.search))
  if (!parsed) return { source, generation, groupId: '', invitation: null, problem: 'invalid' }
  if (isSyncInvitationExpired(parsed.invitation)) {
    return { source, generation, groupId: '', invitation: null, problem: 'expired' }
  }
  return { source, generation, ...parsed, problem: null }
}

function SyncReportSummary({ report }: { report: SyncReport }) {
  const totalCreated =
    report.created.groups +
    report.created.expenses +
    report.created.payments +
    report.created.members
  const totalUpdated =
    report.updated.groups +
    report.updated.expenses +
    report.updated.payments +
    report.updated.members

  const parts: string[] = []
  if (report.created.groups > 0) parts.push('Grup creat')
  if (totalCreated > 0)
    parts.push(`${totalCreated} element${totalCreated !== 1 ? 's nous' : ' nou'}`)
  if (totalUpdated > 0)
    parts.push(`${totalUpdated} actualitzat${totalUpdated !== 1 ? 's' : ''}`)
  if (parts.length === 0) parts.push('Cap canvi — les dades ja estaven al dia')

  return <p className="text-sm text-muted-foreground mt-1">{parts.join(' · ')}</p>
}

export function SyncFromUrl() {
  const location = useLocation()
  const navigate = useNavigate()
  const instanceId = useId()
  const [landing, setLanding] = useState(() => readInvitation(location, 0))
  const needsScrub = Boolean(location.search || location.hash)
  const scrubMarker = `${instanceId}:${landing.generation}`

  if (location !== landing.source) {
    // Preserve the invite only for our own replace navigation. A different
    // link to this route starts a new receiver, even without leaving /sync.
    setLanding(!needsScrub && location.state === scrubMarker
      ? { ...landing, source: location }
      : readInvitation(location, landing.generation + 1))
  }

  useEffect(() => {
    if (needsScrub) {
      // HashRouter rewrites just the hash route, preserving the deployed
      // base path. The marker contains no invitation parameters.
      void navigate({ pathname: location.pathname }, { replace: true, state: scrubMarker })
    }
  }, [needsScrub, navigate, location.pathname, scrubMarker])

  const forgetInvitation = useCallback((generation: number) => {
    setLanding((current) => current.generation === generation ? { ...current, invitation: null } : current)
  }, [])

  return (
    <SyncInvitationReceiver
      key={landing.generation}
      landing={landing}
      canConnect={!needsScrub}
      forgetInvitation={forgetInvitation}
    />
  )
}

function SyncInvitationReceiver({ landing, canConnect, forgetInvitation }: {
  landing: InvitationLanding
  canConnect: boolean
  forgetInvitation: (generation: number) => void
}) {
  const navigate = useNavigate()
  const { loadGroups, loadGroupData } = useStore()
  const { groupId, invitation, problem, generation } = landing
  const [expired, setExpired] = useState(false)
  const [requested, setRequested] = useState(false)
  const [joinFailed, setJoinFailed] = useState(false)
  const sync = useSync({ groupId })

  useEffect(() => {
    if (!invitation) return

    const expire = () => {
      setExpired(true)
      forgetInvitation(generation)
    }
    const timer = window.setTimeout(expire, Math.max(0, invitation.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [invitation, generation, forgetInvitation])

  const handleConnect = () => {
    if (!canConnect || !invitation || requested || sync.state !== 'idle') return
    if (isSyncInvitationExpired(invitation)) {
      setExpired(true)
      forgetInvitation(generation)
      return
    }
    setRequested(true)
    forgetInvitation(generation)
    void sync.joinSession(invitation).catch(() => setJoinFailed(true))
  }

  const handleDone = async () => {
    sync.reset()
    await loadGroups()
    await loadGroupData(groupId)
    void navigate(`/group/${encodeURIComponent(groupId)}`, { replace: true })
  }

  const linkError = expired || problem === 'expired'
    ? 'Aquesta invitació ha caducat.'
    : problem === 'invalid'
      ? 'L’enllaç és antic, invàlid o ja no conté la invitació.'
      : null
  const ready = !requested
  const state = joinFailed ? 'error' : sync.state
  const loading = requested && (state === 'idle' || LOADING_STATES.has(state))
  const transferProgressPercent = sync.transferTotalChunks > 0
    ? Math.max(0, Math.min(100, (sync.transferCompletedChunks / sync.transferTotalChunks) * 100))
    : 0
  const showTransferProgress = sync.transferDirection !== null && sync.transferTotalChunks > 0

  if (linkError) {
    return (
      <div className="min-h-screen bg-muted/50">
        <div className="bg-gradient-to-br from-brand-banner-start to-brand-banner-end text-brand-banner-foreground px-4 pt-10 pb-12">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/')}
              className="text-white hover:bg-white/10 hover:text-white"
              aria-label="Tornar"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">Sincronització P2P</h1>
              <p className="text-brand-banner-muted text-sm">Via invitació</p>
            </div>
          </div>
        </div>
        <div className="max-w-2xl mx-auto px-4 -mt-6 pb-12">
          <Card className="shadow-md border-destructive/30">
            <CardContent className="py-10 flex flex-col items-center gap-4 text-center">
              <AlertCircle className="h-10 w-10 text-destructive" />
              <div>
                <p className="font-semibold text-destructive">Invitació no disponible</p>
                <p className="text-sm text-muted-foreground mt-1">{linkError} {REQUEST_NEW_INVITATION}</p>
              </div>
              <Button variant="outline" onClick={() => navigate('/')}>
                Tornar a l&apos;inici
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/50">
      <div className="bg-gradient-to-br from-brand-banner-start to-brand-banner-end text-brand-banner-foreground px-4 pt-10 pb-12">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
            className="text-white hover:bg-white/10 hover:text-white"
            aria-label="Tornar"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Continuar grup en aquest dispositiu</h1>
            <p className="text-brand-banner-muted text-sm">Via enllaç o QR</p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 -mt-6 pb-12">
        <Card className="shadow-md">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Share2 className="h-4 w-4" />
              {ready ? 'Invitació de sincronització' : 'Sincronització entre dispositius'}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {ready
                ? 'Connecta’t només si reconeixes la persona o el dispositiu que t’ha enviat la invitació.'
                : 'Quan acabi la sincronització, podràs obrir el grup en aquest dispositiu.'}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Status display */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {loading && state !== 'waiting-for-peer' && (
                  <Loader2 className="h-5 w-5 text-primary motion-safe:animate-spin" />
                )}
                {state === 'completed' && (
                  <CheckCircle2 className="h-5 w-5 text-success" />
                )}
                {state === 'error' && (
                  <AlertCircle className="h-5 w-5 text-destructive" />
                )}
                {state === 'waiting-for-peer' && (
                  <RefreshCw className="h-5 w-5 text-primary motion-safe:animate-spin" />
                )}

                <Badge
                  variant={
                    state === 'error'
                      ? 'destructive'
                      : state === 'completed'
                        ? 'secondary'
                        : 'outline'
                  }
                >
                  {state === 'idle' && (ready ? 'Preparat per connectar' : 'Preparant…')}
                  {state === 'initializing' && 'Inicialitzant…'}
                  {state === 'connecting' && 'Connectant…'}
                  {state === 'waiting-for-peer' && 'Esperant l’altre dispositiu…'}
                  {state === 'syncing' && 'Sincronitzant…'}
                  {state === 'completed' && 'Completat'}
                  {state === 'error' && 'Error'}
                </Badge>
              </div>
            </div>

            {ready && (
              <div className="rounded-xl border bg-muted/30 p-3 text-sm text-muted-foreground">
                <p>La invitació és privada i d’un sol ús. Mantén oberta la pantalla de la invitació a l’altre dispositiu.</p>
                {invitation?.transport === 'relay-test' && (
                  <p className="mt-1 font-medium">Prova per relé TURN</p>
                )}
              </div>
            )}

            {loading && (
              <div className="rounded-xl border border-dashed bg-background px-3 py-2 text-xs text-muted-foreground">
                Mantén oberta aquesta pantalla mentre dura la sincronització.
              </div>
            )}

            {!ready && state !== 'error' && (
              <p role="status" className="text-sm font-medium leading-snug">
                {sync.message || 'Connectant amb l’altre dispositiu…'}
              </p>
            )}

            {showTransferProgress && (
              <div className="space-y-1.5">
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out"
                    style={{ width: `${transferProgressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{sync.transferDirection === 'sending' ? 'Enviant dades' : 'Rebent dades'}</span>
                  <span>{Math.round(transferProgressPercent)}%</span>
                </div>
              </div>
            )}

            {/* Error details */}
            {state === 'error' && (
              <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                No s’ha pogut completar la sincronització. {REQUEST_NEW_INVITATION}
              </div>
            )}

            {/* Sync report on success */}
            {state === 'completed' && sync.report && (
              <div className="rounded-md bg-muted p-3">
                <SyncReportSummary report={sync.report} />
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2">
              {ready && (
                <Button className="w-full" onClick={handleConnect} disabled={!canConnect}>
                  Connectar
                </Button>
              )}
              {state === 'completed' && (
                <Button
                  className="w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white"
                  onClick={handleDone}
                >
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Veure el grup
                </Button>
              )}
              {state === 'error' && (
                <Button
                  variant="ghost"
                  className="w-full text-muted-foreground"
                  onClick={() => navigate('/')}
                >
                  Tornar a l&apos;inici
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
