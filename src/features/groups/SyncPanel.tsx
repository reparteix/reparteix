import { useEffect, useState } from 'react'
import {
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Smartphone,
  Share2,
  QrCode,
  LockKeyhole,
  Power,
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
import {
  buildSyncInvitationUrl,
  createSyncInvitation,
  isRelayTestEnabled,
  isSyncInvitationExpired,
  type SyncInvitation,
} from '@/infra/sync/invitation'
import { useStore } from '@/store'
import { shareUrl } from '@/lib/web-share'
import { createQrSvg } from '@/lib/qr'
import type { SyncReport } from '@/domain/services/sync'

interface SyncPanelProps {
  groupId: string
  embedded?: boolean
  onActiveStateChange?: (active: boolean) => void
}

function describeConflictEntity(entity: string, count: number): string {
  switch (entity) {
    case 'group':
      return count > 1 ? 'grups' : 'grup'
    case 'member':
      return count > 1 ? 'membres' : 'membre'
    case 'expense':
      return count > 1 ? 'despeses' : 'despesa'
    case 'payment':
      return count > 1 ? 'pagaments' : 'pagament'
    default:
      return count > 1 ? `${entity}s` : entity
  }
}

function describeRejectReason(reason: string): string {
  if (reason.includes('payerId')) return 'hi havia una despesa amb un pagador que no existeix en aquest grup'
  if (reason.includes('splitAmong member')) return 'hi havia una despesa repartida amb un membre que no existeix en aquest grup'
  if (reason.includes('fromId') || reason.includes('toId')) return 'hi havia un pagament amb membres que no existeixen en aquest grup'
  if (reason.includes('groupId')) return 'hi havia dades que pertanyien a un altre grup'
  return 'algunes dades no complien les comprovacions de consistència'
}

function receivedChangesLabel(report: SyncReport) {
  const count = Object.values(report.created).reduce((sum, n) => sum + n, 0) +
    Object.values(report.updated).reduce((sum, n) => sum + n, 0)
  return count === 0 ? 'Al dia' : count === 1 ? '1 canvi rebut' : `${count} canvis rebuts`
}

function SyncReportDetails({ report }: { report: SyncReport }) {
  const totalCreated = report.created.groups + report.created.expenses + report.created.payments + report.created.members
  const totalUpdated = report.updated.groups + report.updated.expenses + report.updated.payments + report.updated.members
  const totalSkipped = report.skipped.expenses + report.skipped.payments + report.skipped.members
  const totalRejected = report.rejected.length
  const totalConflicts = report.conflicts.length

  const conflictSummary = report.conflicts.reduce<Record<string, number>>((acc, conflict) => {
    acc[conflict.entity] = (acc[conflict.entity] ?? 0) + 1
    return acc
  }, {})

  const rejectedSummary = report.rejected.reduce<Record<string, number>>((acc, item) => {
    const key = describeRejectReason(item.reason)
    acc[key] = (acc[key] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        {totalCreated > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-success" />
            <span>{totalCreated} creat{totalCreated > 1 ? 's' : ''}</span>
          </div>
        )}
        {totalUpdated > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-primary" />
            <span>{totalUpdated} actualitzat{totalUpdated > 1 ? 's' : ''}</span>
          </div>
        )}
        {totalSkipped > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-muted-foreground" />
            <span>{totalSkipped} sense canvis</span>
          </div>
        )}
        {totalRejected > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-destructive" />
            <span>{totalRejected} rebutjat{totalRejected > 1 ? 's' : ''}</span>
          </div>
        )}
        {totalConflicts > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-amber-500" />
            <span>{totalConflicts} conflicte{totalConflicts > 1 ? 's' : ''}</span>
          </div>
        )}
      </div>

      {totalCreated === 0 && totalUpdated === 0 && totalConflicts === 0 && totalRejected === 0 && (
        <p className="text-muted-foreground">Les dades ja estaven al dia.</p>
      )}

      {(report.created.members > 0 || report.created.expenses > 0 || report.created.payments > 0) && (
        <div className="space-y-1 text-muted-foreground">
          {report.created.members > 0 && (
            <p>
              {report.created.members} membre{report.created.members > 1 ? 's' : ''} nou{report.created.members > 1 ? 's' : ''}
            </p>
          )}
          {report.created.expenses > 0 && (
            <p>
              {report.created.expenses} despesa{report.created.expenses > 1 ? 'es' : ''} nova{report.created.expenses > 1 ? 'es' : ''}
            </p>
          )}
          {report.created.payments > 0 && (
            <p>
              {report.created.payments} pagament{report.created.payments > 1 ? 's' : ''} nou{report.created.payments > 1 ? 's' : ''}
            </p>
          )}
        </div>
      )}

      {totalConflicts > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-medium">S'han detectat canvis simultanis</p>
          <p className="mt-1 text-sm text-amber-900/80 dark:text-amber-100/80">
            Reparteix ha mantingut la versió local en els casos dubtosos per evitar sobreescriptures silencioses.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {Object.entries(conflictSummary).map(([entity, count]) => (
              <li key={entity}>• {count} {describeConflictEntity(entity, count)} amb canvis simultanis</li>
            ))}
          </ul>
        </div>
      )}

      {totalRejected > 0 && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-destructive">
          <p className="font-medium">Algunes dades no s'han importat</p>
          <p className="mt-1 text-sm text-destructive/80">
            No s'han aplicat elements que podien deixar el grup en un estat inconsistent.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {Object.entries(rejectedSummary).map(([reason, count]) => (
              <li key={reason}>• {count} cas{count > 1 ? 'os' : ''}: {reason}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function StateIcon({ state }: { state: string }) {
  switch (state) {
    case 'idle':
      return <Wifi className="h-5 w-5 text-muted-foreground" />
    case 'initializing':
    case 'connecting':
    case 'syncing':
      return <Loader2 className="h-5 w-5 text-primary motion-safe:animate-spin" />
    case 'waiting-for-peer':
      return <RefreshCw className="h-5 w-5 text-primary motion-safe:animate-spin" />
    case 'completed':
      return <CheckCircle2 className="h-5 w-5 text-success" />
    case 'error':
      return <AlertCircle className="h-5 w-5 text-destructive" />
    default:
      return <WifiOff className="h-5 w-5 text-muted-foreground" />
  }
}

function formatSyncTimestamp(value: string | null): string | null {
  if (!value) return null

  try {
    return new Date(value).toLocaleString('ca-ES', {
      dateStyle: 'short',
      timeStyle: 'short',
    })
  } catch {
    return value
  }
}

function StateBadge({ state }: { state: string }) {
  const labels: Record<string, string> = {
    'idle': 'Preparat',
    'initializing': 'Inicialitzant…',
    'waiting-for-peer': 'Esperant l’altre dispositiu…',
    'connecting': 'Connectant…',
    'syncing': 'Sincronitzant…',
    'completed': 'Completat',
    'error': 'Error',
  }

  const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    'idle': 'secondary',
    'initializing': 'outline',
    'waiting-for-peer': 'secondary',
    'connecting': 'outline',
    'syncing': 'default',
    'completed': 'secondary',
    'error': 'destructive',
  }

  return (
    <Badge
      variant={variants[state] ?? 'secondary'}
      className={state === 'waiting-for-peer' ? 'bg-success/10 text-success border-success/20 hover:bg-success/10' : undefined}
    >
      {labels[state] ?? state}
    </Badge>
  )
}

function SyncStepList({ state, compact = false }: { state: string, compact?: boolean }) {
  const steps = [
    {
      key: 'prepare',
      title: 'Prepara l\'altre dispositiu',
      description: 'Obrirà la invitació i confirmarà la connexió.',
      active: state === 'idle' || state === 'initializing' || state === 'waiting-for-peer',
      done: state === 'connecting' || state === 'syncing' || state === 'completed',
    },
    {
      key: 'connect',
      title: 'Connexió privada entre dispositius',
      description: 'Els dos dispositius verifiquen la invitació abans d’intercanviar dades.',
      active: state === 'connecting',
      done: state === 'syncing' || state === 'completed',
    },
    {
      key: 'finish',
      title: 'Intercanvi i actualització de dades',
      description: 'Reparteix envia només les dades del grup i després et mostra el resultat.',
      active: state === 'syncing',
      done: state === 'completed',
    },
  ]

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {steps.map((step, index) => (
        <div key={step.key} className={`flex items-start gap-3 rounded-xl bg-muted/40 ${compact ? 'px-3 py-2.5' : 'px-3 py-3'}`}>
          <div className="mt-0.5 flex items-center gap-2">
            <div className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${step.done ? 'bg-success/15 text-success' : step.active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'}`}>
              {step.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </div>
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-medium">{step.title}</p>
            {!compact && <p className="text-xs leading-5 text-muted-foreground">{step.description}</p>}
          </div>
        </div>
      ))}
    </div>
  )
}

function HandoffCard({
  invitation,
  groupId,
  embedded,
  onCancel,
}: {
  invitation: SyncInvitation
  groupId: string
  embedded: boolean
  onCancel: () => void
}) {
  const syncUrl = buildSyncInvitationUrl(groupId, invitation)
  const [qr, setQr] = useState<{ markup: string } | { error: true } | null>(null)
  const [shareStatus, setShareStatus] = useState<
    'idle' | 'shared' | 'copied' | 'error'
  >('idle')

  useEffect(() => {
    let cancelled = false
    createQrSvg(syncUrl, 184).then(
      (markup) => { if (!cancelled) setQr({ markup }) },
      () => { if (!cancelled) setQr({ error: true }) },
    )
    return () => { cancelled = true }
  }, [syncUrl])

  async function handleShare(copyOnly: boolean) {
    if (isSyncInvitationExpired(invitation)) return
    try {
      if (copyOnly) {
        await navigator.clipboard.writeText(syncUrl)
        setShareStatus('copied')
      } else {
        const result = await shareUrl({
          title: 'Invitació de sincronització · Reparteix',
          text: 'Obre aquesta invitació privada a l’altre dispositiu per sincronitzar amb Reparteix.',
          url: syncUrl,
        })
        if (result.method !== 'cancelled') {
          setShareStatus(result.method === 'clipboard' ? 'copied' : 'shared')
        }
      }
    } catch {
      setShareStatus('error')
    }
  }

  return (
    <div className={`${embedded ? 'rounded-[28px] bg-slate-50 dark:bg-slate-900/40' : 'bg-muted/15'} px-3 py-2 sm:px-4`}>
      <div className="mx-auto flex max-w-[272px] flex-col items-center text-center">
        <div className="mb-2.5 flex items-center gap-2 self-start text-sm font-semibold text-foreground">
          <div className="rounded-full bg-success/10 p-1.5 text-success">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <span>Invitació activa</span>
        </div>

        <div className="w-full rounded-[32px] bg-white p-2.5 shadow-[0_10px_26px_rgba(15,23,42,0.08)]">
          {qr && 'markup' in qr ? (
            <div
              role="img"
              aria-label="Codi QR de la invitació"
              className="qr-frame aspect-square w-full overflow-hidden rounded-[28px] bg-white"
              dangerouslySetInnerHTML={{ __html: qr.markup }}
            />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-[24px] bg-muted px-4 text-center text-xs text-muted-foreground">
              {qr ? 'No s’ha pogut preparar el QR. Fes servir l’enllaç.' : 'Preparant el QR…'}
            </div>
          )}
        </div>

        <div className="mt-3 space-y-1">
          <p className="text-[1.7rem] font-semibold leading-none text-foreground">Escaneja el QR</p>
          <p className="text-sm leading-5 text-muted-foreground">Obre la invitació a l’altre dispositiu amb el QR o amb l’enllaç.</p>
        </div>

        <div className="mt-3 w-full space-y-2">
          <Button type="button" onClick={() => void handleShare(false)} className="h-10.5 w-full rounded-full shadow-sm">
            <Share2 className="mr-2 h-4 w-4" />
            Compartir enllaç
          </Button>

          <Button type="button" variant="outline" onClick={() => void handleShare(true)} className="h-10.5 w-full rounded-full bg-background/90">
            <Copy className="mr-2 h-4 w-4" />
            Copiar enllaç
          </Button>
        </div>

        <p role="status" className="text-xs text-muted-foreground">
          {shareStatus === 'shared' && 'Enllaç compartit'}
          {shareStatus === 'copied' && 'Enllaç copiat'}
          {shareStatus === 'error' && 'No s’ha pogut compartir o copiar l’enllaç. Pots escanejar el QR.'}
        </p>

        <div className="mt-3 flex w-full items-start gap-2 text-left text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
          <p className="leading-5">
            Comparteix-la en privat amb un sol dispositiu. És d’un sol ús i caduca a les{' '}
            <time dateTime={new Date(invitation.expiresAt).toISOString()}>
              {new Date(invitation.expiresAt).toLocaleTimeString('ca-ES')}
            </time>.
          </p>
        </div>

        {invitation.transport === 'relay-test' && (
          <p className="mt-2 text-xs font-medium text-muted-foreground">Prova per relé TURN</p>
        )}

        <Button type="button" variant="ghost" onClick={onCancel} className="mt-2 h-8 px-0 text-xs text-muted-foreground hover:bg-transparent">
          Cancel·lar invitació
        </Button>
      </div>
    </div>
  )
}

export function SyncPanel(props: SyncPanelProps) {
  return <GroupSyncPanel key={props.groupId} {...props} />
}

function GroupSyncPanel({ groupId, embedded = false, onActiveStateChange }: SyncPanelProps) {
  const [invitation, setInvitation] = useState<SyncInvitation | null>(null)
  const [relayTest, setRelayTest] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const relayTestAvailable = isRelayTestEnabled()
  const { loadGroups, loadGroupData } = useStore()

  const sync = useSync({ groupId })
  const { reset } = sync

  const isActive = sync.state !== 'idle' && sync.state !== 'error' && sync.state !== 'completed'
  const isWaitingForPeer = sync.state === 'waiting-for-peer'
  const isEmbeddedWaiting = embedded && isWaitingForPeer
  const canShareInvitation = invitation !== null && isWaitingForPeer
  const showCompactStatusDetails = sync.state !== 'idle' && sync.state !== 'error'
  const transferProgressPercent = sync.transferTotalChunks > 0
    ? Math.max(0, Math.min(100, (sync.transferCompletedChunks / sync.transferTotalChunks) * 100))
    : 0
  const showTransferProgress = sync.transferDirection !== null && sync.transferTotalChunks > 0

  if (invitation && sync.state !== 'idle' && sync.state !== 'initializing' && !isWaitingForPeer) {
    setInvitation(null)
  }

  useEffect(() => {
    if (!invitation) return

    const expire = () => {
      reset()
      setInvitation(null)
      setStartError('La invitació ha caducat. Crea’n una de nova per sincronitzar.')
    }
    const timer = window.setTimeout(expire, Math.max(0, invitation.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [invitation, reset])

  useEffect(() => {
    onActiveStateChange?.(isActive)
    return () => {
      onActiveStateChange?.(false)
    }
  }, [isActive, onActiveStateChange])

  const handleReset = () => {
    reset()
    setInvitation(null)
    setStartError(null)
  }

  const handleCancel = () => {
    handleReset()
    setRelayTest(false)
  }

  const handleDone = async () => {
    handleCancel()
    // Reload data to reflect sync changes
    await loadGroups()
    await loadGroupData(groupId)
  }

  const handleStart = async () => {
    handleReset()
    let nextInvitation: SyncInvitation
    try {
      nextInvitation = createSyncInvitation(relayTestAvailable && relayTest ? 'relay-test' : 'direct')
    } catch {
      setStartError('No s’ha pogut crear la invitació. Torna-ho a provar.')
      return
    }
    setInvitation(nextInvitation)
    try {
      await sync.startAsHost(nextInvitation)
    } catch {
      // The sync hook reports connection errors.
    }
  }

  const content = (
    <div className="space-y-4">
      {sync.state === 'idle' && (
        <div className="space-y-5 px-1">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-primary/10 p-2 text-primary">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <p className="text-[1.05rem] font-semibold">Sincronitzar grup</p>
              <p className="text-sm leading-6 text-muted-foreground">
                Crea una invitació per sincronitzar aquest grup amb un altre dispositiu.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 px-1 py-1">
            <div className="rounded-full bg-muted p-2 text-muted-foreground">
              <Power className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <p className="text-[1.05rem] font-semibold">Sincronització desactivada</p>
              <p className="text-sm text-muted-foreground">Cap dispositiu connectat.</p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-base font-semibold">Com funciona?</p>
            <div className="space-y-3 text-sm text-muted-foreground">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">1</span>
                <span>Crees una invitació temporal</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">2</span>
                <span>Comparteixes el QR o l’enllaç generat</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">3</span>
                <span>Confirmes la connexió a l’altre dispositiu</span>
              </div>
            </div>
          </div>

          {relayTestAvailable && (
            <label className="flex items-start gap-3 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                checked={relayTest}
                onChange={(event) => setRelayTest(event.target.checked)}
                className="mt-1 accent-primary"
              />
              <span>
                <span className="block font-medium">Prova per relé TURN</span>
                <span className="block text-xs text-muted-foreground">Opció de proves: força el pas de la connexió per un relé, en lloc de fer-la directa.</span>
              </span>
            </label>
          )}

          {startError && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {startError}
            </p>
          )}

          <Button
            onClick={() => void handleStart()}
            disabled={invitation !== null}
            className="h-12 w-full rounded-2xl"
          >
            <QrCode className="mr-2 h-4 w-4" />
            Crear invitació
          </Button>

          <div className="flex items-center justify-center gap-2 pt-1 text-xs text-muted-foreground">
            <LockKeyhole className="h-3.5 w-3.5" />
            <span>Privat per disseny. Sense núvol, sense comptes.</span>
          </div>
        </div>
      )}

        {/* Active sync status */}
        {sync.state !== 'idle' && (
          <div className="space-y-3">
            {/* Status header */}
            {!isWaitingForPeer && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StateIcon state={sync.state} />
                  <StateBadge state={sync.state} />
                </div>
              </div>
            )}

            {/* Status message */}
            <div className="space-y-3">
              {!isWaitingForPeer && sync.state !== 'error' && <p role="status" className="text-sm font-medium leading-snug">
                {sync.state === 'completed' && sync.report && !sync.report.conflicts.length && !sync.report.rejected.length
                  ? receivedChangesLabel(sync.report)
                  : sync.message}
              </p>}
              {!isWaitingForPeer && showTransferProgress && (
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
              {!isWaitingForPeer && <SyncStepList state={sync.state} compact={embedded} />}
              {sync.state === 'error' && (
                <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Error de sincronització</p>
                      <p>No s’ha pogut completar la sincronització. Crea una invitació nova per tornar-ho a provar.</p>
                    </div>
                  </div>
                </div>
              )}
              {isWaitingForPeer && !isEmbeddedWaiting && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin text-primary" />
                  <p>Esperant que l’altre dispositiu entri…</p>
                </div>
              )}
              {showCompactStatusDetails && !isWaitingForPeer && (sync.remotePeerIds.length > 0 || sync.lastAttemptAt || sync.lastSuccessAt) && (
                <details className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                  <summary className="cursor-pointer select-none font-medium text-foreground/80">
                    Detalls
                  </summary>
                  <div className="mt-2 space-y-1">
                    {sync.remotePeerIds.length > 0 && (
                      <p>Dispositius detectats: {sync.remotePeerIds.length}</p>
                    )}
                    {sync.lastAttemptAt && (
                      <p>Últim intent: {formatSyncTimestamp(sync.lastAttemptAt)}</p>
                    )}
                    {sync.lastSuccessAt && (
                      <p>Última sincronització correcta: {formatSyncTimestamp(sync.lastSuccessAt)}</p>
                    )}
                  </div>
                </details>
              )}
            </div>

            {/* Instructions for host + share link */}
            {canShareInvitation && (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm text-primary">
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                  <span className="font-medium">Esperant connexió de l’altre dispositiu…</span>
                </div>
                <HandoffCard
                  invitation={invitation}
                  groupId={groupId}
                  embedded={embedded}
                  onCancel={handleCancel}
                />
              </div>
            )}

            {/* Sync report */}
            {sync.state === 'completed' && sync.report && (
              <div className={`rounded-lg border p-3 ${sync.report.conflicts.length > 0 || sync.report.rejected.length > 0 ? 'border-warning-border bg-warning-surface' : 'bg-success/5'}`}>
                <div className={`mb-2 flex items-center gap-2 text-sm font-medium ${sync.report.conflicts.length > 0 || sync.report.rejected.length > 0 ? 'text-warning' : 'text-success'}`}>
                  {sync.report.conflicts.length > 0 || sync.report.rejected.length > 0 ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  {sync.report.conflicts.length > 0
                    ? 'Sincronització completada amb revisió recomanada'
                    : sync.report.rejected.length > 0
                      ? 'Sincronització completada amb algunes dades descartades'
                      : 'Grup sincronitzat'}
                </div>
                <SyncReportDetails report={sync.report} />
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              {(sync.state === 'completed' || sync.state === 'error') && (
                <>
                  {sync.state === 'completed' && (
                    <Button onClick={handleDone} className="flex-1">
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Tancar
                    </Button>
                  )}
                  {sync.state === 'error' && (
                    <Button variant="outline" onClick={() => void handleStart()} className="flex-1">
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Crear una invitació nova
                    </Button>
                  )}
                </>
              )}
              {isActive && !isWaitingForPeer && (
                <Button variant="ghost" onClick={handleCancel} className="text-muted-foreground">
                  Cancel·lar
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
  )

  if (embedded) {
    return content
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          Sincronitzar grup
        </CardTitle>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  )
}
