import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Share2, Wallet, CircleAlert } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Group } from '../../domain/entities'
import type { Settlement } from '../../domain/services/balances'
import { useStore } from '../../store'
import {
  calculateBalances,
  calculateNetting,
} from '../../domain/services'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { formatMoney } from '@/lib/number-format'
import { vibrateSettledGroup } from '@/lib/haptics'
import { shareText } from '@/lib/web-share'
import { SettlementConfetti } from './SettlementConfetti'

interface BalanceViewProps {
  group: Group
}

const MotionCard = motion.create(Card)

function getSettlementKey({ fromId, toId, amount }: Settlement) {
  return `${fromId}:${toId}:${amount.toFixed(2)}`
}

type Recording = {
  settlement: Settlement
  index: number
  phase: 'saving' | 'recorded'
  closesGroup: boolean
}

export function BalanceView({ group }: BalanceViewProps) {
  const { expenses, payments, addPayment, paymentBalanceChange } = useStore()
  const reduceMotion = useReducedMotion()
  const [recording, setRecording] = useState<Recording | null>(null)
  const [paymentFeedback, setPaymentFeedback] = useState<'recorded' | 'balanced' | 'error' | null>(null)
  const [celebrating, setCelebrating] = useState(false)
  const [sharedSettlementKey, setSharedSettlementKey] = useState<string | null>(null)
  const recordButtonRef = useRef<HTMLButtonElement | null>(null)
  const settlementHeadingRef = useRef<HTMLHeadingElement>(null)

  const activeMembers = group.members.filter((m) => !m.deleted)
  const memberIds = activeMembers.map((m) => m.id)

  const balances = calculateBalances(memberIds, expenses, payments)
  const netting = calculateNetting(balances)

  const memberNameById = useMemo(
    () => new Map(group.members.map((member) => [member.id, member.name])),
    [group.members],
  )

  const getMemberName = (id: string) => memberNameById.get(id) ?? 'Desconegut'

  const totalExpenses = expenses
    .filter((e) => !e.deleted)
    .reduce((sum, e) => sum + e.amount, 0)

  const totalToSettle = netting.minimized.reduce((sum, settlement) => sum + settlement.amount, 0)

  const peopleToPay = new Set(netting.minimized.map((settlement) => settlement.fromId)).size

  const peopleToReceive = new Set(netting.minimized.map((settlement) => settlement.toId)).size

  // Keep the paid row in place long enough to show confirmation, even when
  // the store drops it from the suggestions before addPayment resolves.
  const recordingKey = recording && getSettlementKey(recording.settlement)
  const displayedSettlements = [...netting.minimized]
  if (recording && !displayedSettlements.some((s) => getSettlementKey(s) === recordingKey)) {
    displayedSettlements.splice(recording.index, 0, recording.settlement)
  }

  useEffect(() => {
    if (recording?.phase !== 'recorded') return
    const timer = window.setTimeout(() => {
      if (document.activeElement === recordButtonRef.current) {
        settlementHeadingRef.current?.focus({ preventScroll: true })
      }
      recordButtonRef.current = null
      if (recording.closesGroup) vibrateSettledGroup()
      setCelebrating(recording.closesGroup && !reduceMotion)
      setRecording(null)
    }, 360)
    return () => window.clearTimeout(timer)
  }, [recording, reduceMotion])

  useEffect(() => {
    if (!celebrating) return
    const timer = window.setTimeout(() => setCelebrating(false), 560)
    return () => window.clearTimeout(timer)
  }, [celebrating])

  const handleRecordPayment = async (settlement: Settlement, button: HTMLButtonElement) => {
    if (recordButtonRef.current) return
    const current = useStore.getState()
    if (current.currentGroupId !== group.id) return
    const pending = calculateNetting(calculateBalances(memberIds, current.expenses, current.payments)).minimized
    const index = pending.findIndex((s) => getSettlementKey(s) === getSettlementKey(settlement))
    if (index < 0) return

    recordButtonRef.current = button
    setPaymentFeedback(null)
    setCelebrating(false)
    setRecording({ settlement, index, phase: 'saving', closesGroup: false })
    try {
      await addPayment({
        groupId: group.id,
        ...settlement,
        date: new Date().toISOString().split('T')[0],
      })
    } catch {
      recordButtonRef.current = null
      setRecording(null)
      setPaymentFeedback('error')
      return
    }

    const saved = useStore.getState()
    const closesGroup = pending.length === 1 && saved.currentGroupId === group.id &&
      calculateNetting(calculateBalances(memberIds, saved.expenses, saved.payments)).minimized.length === 0
    setRecording({ settlement, index, phase: 'recorded', closesGroup })
    setPaymentFeedback(closesGroup ? 'balanced' : 'recorded')
  }

  const buildShareMessage = (fromId: string, toId: string, amount: number) => {
    const debtor = getMemberName(fromId)
    const creditor = getMemberName(toId)
    return `Hola ${debtor}! Et toca pagar ${formatMoney(amount, group.currency)} a ${creditor} del grup "${group.name}" a Reparteix.`
  }

  const buildSettlementSummaryMessage = () => {
    if (netting.minimized.length === 0) {
      return `Grup "${group.name}": ara mateix no hi ha cap pagament pendent. Tot està equilibrat.`
    }

    const lines = netting.minimized.map((settlement) => {
      const debtor = getMemberName(settlement.fromId)
      const creditor = getMemberName(settlement.toId)
      return `• ${debtor} ha de pagar ${formatMoney(settlement.amount, group.currency)} a ${creditor}`
    })

    return [
      `Liquidació pendent del grup "${group.name}":`,
      '',
      ...lines,
      '',
      `Total a liquidar: ${formatMoney(totalToSettle, group.currency)}`,
    ].join('\n')
  }

  const handleShareReminder = async (fromId: string, toId: string, amount: number) => {
    const result = await shareText({
      title: `Recordatori de pagament · ${group.name}`,
      text: buildShareMessage(fromId, toId, amount),
    })
    if (result.method === 'cancelled') return
    setSharedSettlementKey(getSettlementKey({ fromId, toId, amount }))
    setTimeout(() => setSharedSettlementKey(null), 2000)
  }

  const handleShareSettlementSummary = async () => {
    await shareText({
      title: `Liquidació del grup · ${group.name}`,
      text: buildSettlementSummaryMessage(),
    })
  }

  return (
    <div>
      {/* Summary */}
      <Card className="mb-6 border-indigo-100 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950">
        <CardHeader className="pb-2">
          <CardDescription className="text-indigo-600 dark:text-indigo-400 font-medium">
            Total despeses
          </CardDescription>
          <CardTitle className="text-2xl text-indigo-800 dark:text-indigo-200">
            {formatMoney(totalExpenses, group.currency)}
          </CardTitle>
        </CardHeader>
      </Card>

      {/* Balances */}
      <h3 className="font-semibold mb-3">Balanç per membre</h3>
      {activeMembers.length === 0 ? (
        <p className="text-muted-foreground text-center py-4">No hi ha membres al grup.</p>
      ) : (
        <div className="space-y-2 mb-6">
          {balances.map((balance) => {
            const member = activeMembers.find((m) => m.id === balance.memberId)
            if (!member) return null
            const updated = paymentBalanceChange?.groupId === group.id &&
              paymentBalanceChange.memberIds.includes(balance.memberId)
            return (
              <Card key={balance.memberId} className={cn(
                'motion-safe:transition-colors motion-safe:duration-300',
                updated && 'border-primary/40 bg-primary/10',
              )}>
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: member.color }}
                    />
                    <span className="font-medium">{member.name}</span>
                    {updated && <Badge variant="secondary">Actualitzat</Badge>}
                  </div>
                  <span
                    className={cn(
                      'shrink-0 font-semibold tabular-nums',
                      balance.total > 0 && 'text-green-600 dark:text-green-400',
                      balance.total < 0 && 'text-red-600 dark:text-red-400',
                      balance.total === 0 && 'text-muted-foreground',
                    )}
                  >
                    {balance.total > 0 ? '+' : ''}
                    {formatMoney(balance.total, group.currency)}
                  </span>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Separator className="my-6" />

      {/* Settlements */}
      <div className="mb-4 space-y-3">
        <div className="flex items-start gap-3 rounded-2xl border bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/40">
          <div className="rounded-full bg-amber-100 p-2 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <h3 ref={settlementHeadingRef} tabIndex={-1} className="font-semibold">Liquidació suggerida</h3>
            {netting.minimized.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tot està equilibrat. No cal fer cap pagament ara mateix.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Reparteix ha simplificat els saldos a {netting.minimized.length} pagament{netting.minimized.length === 1 ? '' : 's'} perquè liquidar sigui més ràpid i menys incòmode.
              </p>
            )}
          </div>
        </div>

        {netting.minimized.length > 0 && (
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-muted/40 px-3 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Pagaments</p>
                  <p className="mt-1 text-xl font-semibold">{netting.minimized.length}</p>
                </div>
                <div className="rounded-xl bg-muted/40 px-3 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Paguen</p>
                  <p className="mt-1 text-xl font-semibold">{peopleToPay}</p>
                </div>
                <div className="rounded-xl bg-muted/40 px-3 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Cobren</p>
                  <p className="mt-1 text-xl font-semibold">{peopleToReceive}</p>
                </div>
                <div className="rounded-xl bg-muted/40 px-3 py-3">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
                  <p className="mt-1 text-xl font-semibold">{formatMoney(totalToSettle, group.currency)}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={handleShareSettlementSummary}>
                  <Share2 className="h-4 w-4" />
                  Compartir liquidació completa
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <div role="status" className="sr-only">
        {paymentFeedback === 'recorded' && 'Pagament registrat.'}
        {paymentFeedback === 'balanced' && 'Pagament registrat. Tot està equilibrat!'}
      </div>
      {paymentFeedback === 'error' && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          No s’ha pogut registrar el pagament. Comprova els pendents i torna-ho a provar.
        </p>
      )}

      <div className="relative grid gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {displayedSettlements.length === 0 ? (
            <MotionCard key="balanced" className="relative z-10 border-emerald-100 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950">
                <CardContent className="flex items-center justify-center gap-2 p-4 text-emerald-800 dark:text-emerald-300">
                  <span className="relative shrink-0" aria-hidden="true">
                    <Check className="relative z-10 h-4 w-4" />
                    {celebrating && !reduceMotion && (
                      <SettlementConfetti colors={activeMembers.map((member) => member.color)} />
                    )}
                  </span>
                  <span className="font-medium">Tot està equilibrat!</span>
                </CardContent>
            </MotionCard>
          ) : displayedSettlements.map((s) => {
            const settlementKey = getSettlementKey(s)
            const isRecorded = recordingKey === settlementKey && recording?.phase === 'recorded'
            const isSaving = recordingKey === settlementKey && recording?.phase === 'saving'
            return (
            <MotionCard
              key={settlementKey}
              layout={reduceMotion ? false : 'position'}
              exit={reduceMotion ? undefined : { opacity: 0, y: -4, pointerEvents: 'none' }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className={isRecorded
                ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950'
                : 'border-amber-100 bg-amber-50 dark:border-amber-900 dark:bg-amber-950'}
            >
              <CardContent className="space-y-4 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className={cn('flex items-center gap-2 text-sm text-muted-foreground', isRecorded && 'invisible')}>
                      <CircleAlert aria-hidden="true" className="h-4 w-4" />
                      Acció suggerida
                    </div>
                    <div className="flex items-center gap-2 text-base sm:text-lg">
                      <span className="font-semibold">{getMemberName(s.fromId)}</span>
                      {isRecorded ? (
                        <motion.span
                          aria-hidden="true"
                          initial={reduceMotion ? false : { opacity: 0, scale: 0.7 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.12 }}
                        >
                          <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                        </motion.span>
                      ) : <ArrowRight aria-hidden="true" className="h-4 w-4 text-muted-foreground" />}
                      <span className="font-semibold">{getMemberName(s.toId)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {isRecorded ? 'Aquest pagament s’ha desat.' : (
                        <>{getMemberName(s.fromId)} hauria de pagar <span className="font-medium text-foreground">{formatMoney(s.amount, group.currency)}</span> a {getMemberName(s.toId)}.</>
                      )}
                    </p>
                  </div>

                  <Badge variant="outline" className={cn(
                    'w-fit px-3 py-1 text-sm font-semibold',
                    isRecorded
                      ? 'border-emerald-200 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300'
                      : 'border-amber-300 text-amber-800 dark:border-amber-700 dark:text-amber-300',
                  )}>
                    {formatMoney(s.amount, group.currency)}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2">
                  {sharedSettlementKey === settlementKey ? (
                    <span className="flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
                      <Check className="h-3 w-3" />
                      Recordatori compartit
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleShareReminder(s.fromId, s.toId, s.amount)}
                      disabled={isRecorded}
                      title="Compartir recordatori de pagament"
                      className="h-9"
                    >
                      <Share2 className="h-4 w-4" />
                      Compartir recordatori
                    </Button>
                  )}
                  <Button
                    size="sm"
                    aria-disabled={recording !== null}
                    onClick={(event) => handleRecordPayment(s, event.currentTarget)}
                    title={isRecorded ? undefined : 'Registrar aquest pagament'}
                    className={cn(
                      'h-9 text-xs aria-disabled:cursor-default',
                      isRecorded
                        ? 'border border-emerald-200 bg-transparent text-emerald-800 hover:bg-transparent dark:border-emerald-800 dark:text-emerald-300'
                        : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-800',
                    )}
                  >
                    <Check className="h-4 w-4" />
                    {isRecorded ? 'Pagament registrat' : isSaving ? 'Registrant…' : 'Marcar com pagat'}
                  </Button>
                </div>
              </CardContent>
            </MotionCard>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
