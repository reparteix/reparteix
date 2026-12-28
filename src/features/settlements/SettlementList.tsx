import { isMoneyAmount, moneyDigits, moneyStep } from '@/domain/services/money'
import { useMemo, useState, useEffect, useRef } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Group, Payment, ActivityEntry } from '../../domain/entities'
import { useStore } from '../../store'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { ItemActivityDialog } from '@/features/groups/ItemActivityDialog'
import { formatDecimalInput, formatMoney, parseLocaleNumber } from '@/lib/number-format'
import { reparteix } from '@/sdk'

interface SettlementListProps {
  group: Group
}

const MotionPaymentCard = motion.create(Card)
const rowTransition = { duration: 0.18, ease: [0.16, 1, 0.3, 1] } as const

export function SettlementList({ group }: SettlementListProps) {
  const { payments, addPayment, updatePayment, deletePayment } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null)
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [amount, setAmount] = useState('')
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([])

  const reduceMotion = useReducedMotion()
  const [paymentToDelete, setPaymentToDelete] = useState<Payment | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [exitId, setExitId] = useState<string | null>(null)
  const [editedId, setEditedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null)
  const deleteLock = useRef(false)
  const deletedSuccessfully = useRef(false)
  const deleteTrigger = useRef<HTMLButtonElement>(null)
  const paymentStatus = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!editedId) return
    const timeout = window.setTimeout(() => setEditedId(null), 3000)
    return () => window.clearTimeout(timeout)
  }, [editedId])

  const confirmDeletion = async () => {
    if (!paymentToDelete || deleteLock.current) return
    deleteLock.current = true
    setDeletingId(paymentToDelete.id)
    setExitId(paymentToDelete.id)
    setFeedback(null)
    try {
      await deletePayment(paymentToDelete.id)
      deletedSuccessfully.current = true
      setFeedback({ text: `Pagament de ${formatMoney(paymentToDelete.amount, group.currency)} eliminat.` })
      setPaymentToDelete(null)
    } catch {
      setExitId(null)
      setFeedback({ text: 'No s’ha pogut eliminar el pagament. Torna-ho a provar.', error: true })
    } finally {
      deleteLock.current = false
      setDeletingId(null)
    }
  }

  const activeMembers = group.members.filter((m) => !m.deleted)

  const getMemberName = (id: string) =>
    group.members.find((m) => m.id === id)?.name ?? 'Desconegut'

  useEffect(() => {
    let cancelled = false
    const loadActivity = async () => {
      const entries = await reparteix.listActivity(group.id)
      if (!cancelled) setActivityEntries(entries)
    }
    void loadActivity()
    return () => {
      cancelled = true
    }
  }, [group.id, payments])

  const resetForm = () => {
    setEditingPaymentId(null)
    setFromId('')
    setToId('')
    setAmount('')
    setShowForm(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fromId || !toId || !amount || fromId === toId) return
    const amountNum = parseLocaleNumber(amount)
    if (!isMoneyAmount(amountNum, group.currency)) return

    if (editingPaymentId) {
      const existing = payments.find((payment) => payment.id === editingPaymentId)
      if (!existing) return
      await updatePayment({
        ...existing,
        fromId,
        toId,
        amount: amountNum,
      })
      setEditedId(existing.id)
    } else {
      await addPayment({
        groupId: group.id,
        fromId,
        toId,
        amount: amountNum,
        date: new Date().toISOString().split('T')[0],
      })
    }

    resetForm()
  }

  const paymentActivity = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>()
    for (const entry of activityEntries) {
      if (entry.entityType !== 'payment' || !entry.action.endsWith('.updated')) continue
      const current = map.get(entry.entityId) ?? []
      current.push(entry)
      map.set(entry.entityId, current)
    }
    return map
  }, [activityEntries])

  const startEditing = (payment: Payment) => {
    setEditingPaymentId(payment.id)
    setFromId(payment.fromId)
    setToId(payment.toId)
    setAmount(formatDecimalInput(payment.amount))
    setShowForm(true)
  }

  return (
    <div>
      <AlertDialog open={paymentToDelete !== null} onOpenChange={(open) => {
        if (!open && !deleteLock.current) {
          setPaymentToDelete(null)
          setFeedback(null)
        }
      }}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (deletedSuccessfully.current) {
            paymentStatus.current?.focus({ preventScroll: true })
            deletedSuccessfully.current = false
          } else {
            deleteTrigger.current?.focus()
          }
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar pagament</AlertDialogTitle>
            <AlertDialogDescription>
              {paymentToDelete && `Estàs segur que vols eliminar aquest pagament de ${getMemberName(paymentToDelete.fromId)} a ${getMemberName(paymentToDelete.toId)}? Aquesta acció no es pot desfer.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {feedback?.error && <p role="alert" className="text-sm text-destructive">{feedback.text}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId !== null}>Cancel·lar</AlertDialogCancel>
            <Button type="button" variant="destructive" aria-disabled={deletingId !== null} onClick={confirmDeletion}>
              {deletingId ? 'Eliminant…' : 'Eliminar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {activeMembers.length < 2 ? (
        <p className="text-muted-foreground text-center py-4">
          Afegeix almenys 2 membres per poder registrar pagaments.
        </p>
      ) : (
        <>
          {!showForm ? (
            !group.archived && (
              <Button
                onClick={() => setShowForm(true)}
                className="mb-4 w-full"
              >
                <Plus className="mr-2 h-4 w-4" />
                Nou pagament
              </Button>
            )
          ) : (
            <MotionPaymentCard
              className="mb-6"
              initial={reduceMotion ? false : { opacity: 0.65, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={rowTransition}
            >
              <CardHeader>
                <CardTitle>{editingPaymentId ? 'Editar pagament' : 'Nou pagament'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="from-member">Qui paga?</Label>
                    <Select value={fromId} onValueChange={setFromId}>
                      <SelectTrigger id="from-member">
                        <SelectValue placeholder="Selecciona..." />
                      </SelectTrigger>
                      <SelectContent>
                        {activeMembers.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="to-member">A qui?</Label>
                    <Select value={toId} onValueChange={setToId}>
                      <SelectTrigger id="to-member">
                        <SelectValue placeholder="Selecciona..." />
                      </SelectTrigger>
                      <SelectContent>
                        {activeMembers
                          .filter((m) => m.id !== fromId)
                          .map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="payment-amount">Import ({group.currency})</Label>
                    <div className="flex gap-2">
                      <Input
                        id="payment-amount"
                        type="text"
                        inputMode="decimal"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0,00"
                        step={moneyStep(group.currency)}
                        min={moneyStep(group.currency)}
                        className="flex-1"
                        required
                      />
                      {amount && !isMoneyAmount(parseLocaleNumber(amount), group.currency) && (
                        <p role="alert" className="text-sm text-destructive">
                          Introdueix un import positiu amb un màxim de {moneyDigits(group.currency)} decimals.
                        </p>
                      )}
                      <span className="flex items-center text-muted-foreground">
                        {group.currency}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      className="flex-1"
                    >
                      {editingPaymentId ? 'Guardar canvis' : 'Registrar pagament'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={resetForm}
                    >
                      Cancel·lar
                    </Button>
                  </div>
                </form>
              </CardContent>
            </MotionPaymentCard>
          )}
        </>
      )}

      <div ref={paymentStatus} tabIndex={-1} aria-label="Estat dels pagaments">
        <p role="status" className={feedback && !feedback.error
          ? 'mb-3 rounded-md bg-muted px-3 py-2 text-sm text-foreground'
          : 'sr-only'}>{feedback && !feedback.error ? feedback.text : ''}</p>
      </div>
      {payments.length === 0 && (
        <p className="text-muted-foreground text-center py-4">
          Encara no hi ha pagaments registrats.
        </p>
      )}
      <div className="relative grid gap-2">
        <AnimatePresence initial={false} mode="popLayout" custom={exitId} onExitComplete={() => setExitId(null)}>
          {[...payments]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((payment) => {
              const updates = paymentActivity.get(payment.id) ?? []
              const isEdited = updates.length > 0
              return (
              <MotionPaymentCard
                key={payment.id}
                layout={reduceMotion ? false : 'position'}
                exit="removed"
                variants={{ removed: (id: string | null) => !reduceMotion && id === payment.id
                  ? { opacity: 0, x: -12, pointerEvents: 'none' }
                  : { transition: { duration: 0 } } }}
                transition={rowTransition}
                className={editedId === payment.id ? 'border-success bg-success/10' : undefined}
              >
                <CardContent className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-3">
                  <div className="min-w-0 flex-1 basis-28">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="flex min-w-0 items-center gap-1 wrap-anywhere">
                        <span className="min-w-0">{getMemberName(payment.fromId)}</span>
                        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">{getMemberName(payment.toId)}</span>
                      </span>
                      {editedId === payment.id && <Badge className="bg-success text-success-foreground">Editat ara</Badge>}
                      {isEdited && editedId !== payment.id && (
                        <ItemActivityDialog
                          group={group}
                          title={`Canvis al pagament de ${getMemberName(payment.fromId)} a ${getMemberName(payment.toId)}`}
                          entries={updates}
                        >
                          <button type="button" className="inline-flex">
                            <Badge variant="secondary" className="cursor-pointer">editat</Badge>
                          </button>
                        </ItemActivityDialog>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {payment.date}
                    </div>
                  </div>
                  <div className="flex max-w-full flex-wrap items-center gap-1">
                    <span className="mr-1 wrap-anywhere font-semibold text-success">
                      {formatMoney(payment.amount, group.currency)}
                    </span>
                    {!group.archived && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={() => startEditing(payment)}
                        title="Editar pagament"
                        aria-label="Editar pagament"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    {!group.archived && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Eliminar pagament"
                        className="size-11 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(event) => {
                          deleteTrigger.current = event.currentTarget
                          setFeedback(null)
                          setPaymentToDelete(payment)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </MotionPaymentCard>
            )})}
        </AnimatePresence>
      </div>
    </div>
  )
}
