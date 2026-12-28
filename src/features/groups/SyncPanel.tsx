import { useEffect, useMemo, useState } from 'react'
import {
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Eye,
  EyeOff,
  Link2,
  ShieldCheck,
  Smartphone,
  Share2,
  QrCode,
  LockKeyhole,
  Power,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IceDiagnostics } from './IceDiagnostics'
import { LanPermission } from './LanPermission'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useSync } from '@/hooks/useSync'
import { useStore } from '@/store'
import { encodeBase64Url } from '@/lib/base64url'
import { loadStoredSyncPassphrase, saveStoredSyncPassphrase } from '@/lib/sync-passphrase'
import { shareUrl } from '@/lib/web-share'
import { createQrSvg } from '@/lib/qr'
import type { SyncReport } from '@/domain/services/sync'

interface SyncPanelProps {
  groupId: string
  embedded?: boolean
  onActiveStateChange?: (active: boolean) => void
}

/**
 * Build a shareable sync URL that the receiver can open to auto-join the P2P session.
 */
function buildSyncUrl(groupId: string, passphrase: string): string {
  const k = encodeBase64Url(passphrase)
  return `${window.location.origin}${window.location.pathname}#/sync?g=${encodeURIComponent(groupId)}&k=${k}`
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
    'waiting-for-peer': 'Esperant peer…',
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
      description: 'Obrirà un enllaç i entrarà directament al flux de sync d\'aquest grup.',
      active: state === 'idle' || state === 'initializing' || state === 'waiting-for-peer',
      done: state === 'connecting' || state === 'syncing' || state === 'completed',
    },
    {
      key: 'connect',
      title: 'Connexió privada entre dispositius',
      description: 'Els dos dispositius es troben i estableixen la connexió de sync.',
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
  qrMarkup,
  embedded,
  sharedLinkStatus,
  linkCopied,
  syncUrl,
  onShare,
  onCopy,
  onCancel,
}: {
  qrMarkup: string
  embedded: boolean
  sharedLinkStatus: 'idle' | 'shared' | 'copied'
  linkCopied: boolean
  syncUrl: string
  onShare: () => void
  onCopy: () => void
  onCancel: () => void
}) {
  return (
    <div className={`${embedded ? 'rounded-[28px] bg-slate-50 dark:bg-slate-900/40' : 'bg-muted/15'} px-3 py-2 sm:px-4`}>
      <div className="mx-auto flex max-w-[272px] flex-col items-center text-center">
        <div className="mb-2.5 flex items-center gap-2 self-start text-sm font-semibold text-foreground">
          <div className="rounded-full bg-success/10 p-1.5 text-success">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <span>Sincronització activa</span>
        </div>

        <div className="w-full rounded-[32px] bg-white p-2.5 shadow-[0_10px_26px_rgba(15,23,42,0.08)]">
          {qrMarkup ? (
            <div
              className="qr-frame aspect-square w-full overflow-hidden rounded-[28px] bg-white"
              dangerouslySetInnerHTML={{ __html: qrMarkup }}
            />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-[24px] bg-muted px-4 text-center text-xs text-muted-foreground">
              Preparant el QR…
            </div>
          )}
        </div>

        <div className="mt-3 space-y-1">
          <p className="text-[1.7rem] font-semibold leading-none text-foreground">Escaneja el QR</p>
          <p className="text-sm leading-5 text-muted-foreground">Obre aquest grup a l’altre dispositiu amb el QR o amb l’enllaç temporal.</p>
        </div>

        <div className="mt-3 w-full space-y-2">
          <Button onClick={onShare} className="h-10.5 w-full rounded-full shadow-sm">
            {sharedLinkStatus !== 'idle' ? <Check className="mr-2 h-4 w-4" /> : <Share2 className="mr-2 h-4 w-4" />}
            {sharedLinkStatus === 'shared' ? 'Enllaç compartit' : sharedLinkStatus === 'copied' ? 'Enllaç copiat' : 'Compartir enllaç'}
          </Button>

          <Button type="button" variant="outline" onClick={onCopy} className="h-10.5 w-full rounded-full bg-background/90">
            {linkCopied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
            {linkCopied ? 'Enllaç copiat' : 'Copiar enllaç'}
          </Button>
        </div>

        <div className="mt-2.5 w-full text-left">
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{syncUrl.replace(/^https?:\/\//, '')}</span>
          </div>
        </div>

        <div className="mt-3 flex w-full items-start gap-2 text-left text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
          <p className="leading-5">Privat per disseny. Enllaç temporal i dades xifrades amb la contrasenya del grup.</p>
        </div>

        <Button type="button" variant="ghost" onClick={onCancel} className="mt-2 h-8 px-0 text-xs text-muted-foreground hover:bg-transparent">
          Desactivar sincronització
        </Button>
      </div>
    </div>
  )
}

export function SyncPanel({ groupId, embedded = false, onActiveStateChange }: SyncPanelProps) {
  const group = useStore((state) => state.groups.find((item) => item.id === groupId))
  const updateGroup = useStore((state) => state.updateGroup)
  const rememberedPassphrase = useMemo(
    () => group?.syncPassphrase || loadStoredSyncPassphrase(groupId),
    [group?.syncPassphrase, groupId],
  )

  const [passphraseInput, setPassphrase] = useState(rememberedPassphrase)
  const passphrase = passphraseInput.trim()
  const [previousRememberedPassphrase, setPreviousRememberedPassphrase] = useState(rememberedPassphrase)
  if (rememberedPassphrase !== previousRememberedPassphrase) {
    setPreviousRememberedPassphrase(rememberedPassphrase)
    setPassphrase(rememberedPassphrase)
  }
  const [showPassphrase, setShowPassphrase] = useState(false)
  const [mode, setMode] = useState<'idle' | 'host' | 'join'>('idle')
  const [sharedLinkStatus, setSharedLinkStatus] = useState<'idle' | 'shared' | 'copied'>('idle')
  const [linkCopied, setLinkCopied] = useState(false)
  const { loadGroups, loadGroupData } = useStore()

  const sync = useSync({
    groupId,
    passphrase,
    autoRetryEnabled: mode !== 'idle',
  })

  const isActive = sync.state !== 'idle' && sync.state !== 'error' && sync.state !== 'completed'
  const canStart = passphrase.length >= 4
  const showSetupCopy = sync.state === 'idle'
  const showCompactStatusDetails = sync.state !== 'idle' && !sync.error
  const isWaitingForPeer = mode === 'host' && sync.state === 'waiting-for-peer'
  const isEmbeddedWaiting = embedded && isWaitingForPeer
  const hideSetupWhileWaiting = isWaitingForPeer
  const syncUrl = canStart ? buildSyncUrl(groupId, passphrase) : ''
  const transferProgressPercent = sync.transferTotalChunks > 0
    ? Math.max(0, Math.min(100, (sync.transferCompletedChunks / sync.transferTotalChunks) * 100))
    : 0
  const showTransferProgress = sync.transferDirection !== null && sync.transferTotalChunks > 0
  const [qrResult, setQrResult] = useState({ url: '', markup: '' })
  const qrMarkup = qrResult.url === syncUrl ? qrResult.markup : ''

  useEffect(() => {
    let cancelled = false

    if (!syncUrl) {
      return
    }

    createQrSvg(syncUrl, 184)
      .then((svg) => {
        if (!cancelled) setQrResult({ url: syncUrl, markup: svg })
      })
      .catch(() => {
        if (!cancelled) setQrResult({ url: syncUrl, markup: '' })
      })

    return () => {
      cancelled = true
    }
  }, [syncUrl])

  useEffect(() => {
    saveStoredSyncPassphrase(groupId, passphrase)
  }, [groupId, passphrase])

  useEffect(() => {
    onActiveStateChange?.(isActive)
    return () => {
      onActiveStateChange?.(false)
    }
  }, [isActive, onActiveStateChange])

  const persistPassphrase = async (value: string) => {
    const nextValue = value.trim()
    saveStoredSyncPassphrase(groupId, nextValue)

    if (group && group.syncPassphrase !== nextValue) {
      await updateGroup(groupId, { syncPassphrase: nextValue })
    }
  }

  const handleReset = () => {
    sync.reset()
    setMode('idle')
  }

  const handleDone = async () => {
    sync.reset()
    setMode('idle')
    setPassphrase('')
    // Reload data to reflect sync changes
    await loadGroups()
    await loadGroupData(groupId)
  }

  const handleCopySyncLink = async () => {
    const url = syncUrl
    const result = await shareUrl({
      title: `Sync de grup · Reparteix`,
      text: 'Obre aquest enllaç a l\'altre dispositiu per sincronitzar el grup a Reparteix',
      url,
    })
    if (result.method === 'cancelled') return
    setSharedLinkStatus(result.method === 'clipboard' ? 'copied' : 'shared')
    setTimeout(() => setSharedLinkStatus('idle'), 3000)
  }

  const handleCopyRawLink = async () => {
    if (!syncUrl) return
    await navigator.clipboard.writeText(syncUrl)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  const content = (
    <div className="space-y-4">
      {showSetupCopy && !hideSetupWhileWaiting && (
        <div className="space-y-5 px-1">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-primary/10 p-2 text-primary">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <p className="text-[1.05rem] font-semibold">Sincronitzar grup</p>
              <p className="text-sm leading-6 text-muted-foreground">
                Activa la sincronització per mantenir aquest grup actualitzat en tots els dispositius.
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

          <div className="space-y-2">
            <Label htmlFor="sync-passphrase" className="text-base font-semibold">Contrasenya del grup</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="sync-passphrase"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphraseInput}
                  onChange={(e) => setPassphrase(e.target.value)}
                  onBlur={() => {
                    void persistPassphrase(passphrase)
                  }}
                  placeholder="Mínim 4 caràcters"
                  disabled={isActive}
                  autoComplete="new-password"
                  className="h-12 rounded-2xl"
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase(!showPassphrase)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassphrase ? 'Amagar contrasenya' : 'Mostrar contrasenya'}
                >
                  {showPassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              Aquesta contrasenya xifra i protegeix les dades del grup mentre es sincronitzen entre dispositius.
            </p>
          </div>

          <LanPermission />

          <div className="space-y-3">
            <p className="text-base font-semibold">Com funciona?</p>
            <div className="space-y-3 text-sm text-muted-foreground">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">1</span>
                <span>Actives la sincronització</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">2</span>
                <span>Comparteixes el QR o l’enllaç generat</span>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">3</span>
                <span>L’altre dispositiu entra directament al grup</span>
              </div>
            </div>
          </div>

          {sync.state === 'idle' && (
            <Button
              onClick={async () => {
                setMode('host')
                try {
                  await persistPassphrase(passphrase)
                  await sync.startSync()
                } catch {
                  // Error is handled by the sync hook
                }
              }}
              disabled={!canStart}
              className="h-12 w-full rounded-2xl"
            >
              <QrCode className="mr-2 h-4 w-4" />
              Activar sincronització
            </Button>
          )}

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
              {!isWaitingForPeer && <p role="status" className="text-sm font-medium leading-snug">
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
              {sync.error && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Error de sincronització</p>
                      <p>{sync.error}</p>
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
                      <p>Dispositius detectats: {sync.remotePeerIds.join(', ')}</p>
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
            {mode === 'host' && sync.state === 'waiting-for-peer' && (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm text-primary">
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                  <span className="font-medium">Esperant connexió de l’altre dispositiu…</span>
                </div>
                <HandoffCard
                  qrMarkup={qrMarkup}
                  embedded={embedded}
                  sharedLinkStatus={sharedLinkStatus}
                  linkCopied={linkCopied}
                  syncUrl={syncUrl}
                  onShare={() => {
                    void handleCopySyncLink()
                  }}
                  onCopy={() => {
                    void handleCopyRawLink()
                  }}
                  onCancel={handleReset}
                />
              </div>
            )}

            <IceDiagnostics summary={sync.diagnostics} />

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
                  <Button variant="outline" onClick={handleReset} className={sync.state === 'error' ? 'flex-1' : ''}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Tornar a intentar
                  </Button>
                </>
              )}
              {isActive && !isWaitingForPeer && (
                <Button variant="ghost" onClick={handleReset} className="text-muted-foreground">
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
