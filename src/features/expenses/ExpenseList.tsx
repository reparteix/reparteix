import { useState, useRef, useEffect, useMemo } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Plus, Trash2, Camera, ImagePlus, X, Archive, ArchiveRestore, Pencil, Sparkles, Users, ArrowRight, Paperclip, MoreHorizontal, Copy } from 'lucide-react'
import type { Group, Expense, ActivityEntry } from '../../domain/entities'
import { computeExpenseShares, calculateBalances, isExpenseArchivable } from '../../domain/services/balances'
import { parseCalendarDate } from '../../domain/services/calendar-date'
import { useStore } from '../../store'
import { cn } from '@/lib/utils'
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
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { reparteix } from '@/sdk'
import { ItemActivityDialog } from '@/features/groups/ItemActivityDialog'
import { formatDecimalInput, formatMoney, formatPercent, parseLocaleNumber } from '@/lib/number-format'

const MAX_RECEIPT_FILE_SIZE_MB = 12
const MAX_RECEIPT_DIMENSION = 1600
const MAX_RECEIPT_SOURCE_PIXELS = 24_000_000
const RECEIPT_OUTPUT_QUALITY = 0.78

function getTodayLocalDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('No s\'ha pogut llegir la imatge optimitzada.'))
    reader.readAsDataURL(blob)
  })
}

async function compressReceiptImage(file: File): Promise<string> {
  const imageUrl = URL.createObjectURL(file)

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('No s\'ha pogut carregar la imatge seleccionada.'))
      img.src = imageUrl
    })

    if (image.width * image.height > MAX_RECEIPT_SOURCE_PIXELS) {
      throw new Error('La imatge és massa gran per processar-la amb seguretat. Prova amb una foto una mica més petita.')
    }

    const scale = Math.min(1, MAX_RECEIPT_DIMENSION / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('El navegador no pot processar la imatge ara mateix.')
    }

    context.drawImage(image, 0, 0, width, height)

    const tryFormats: Array<{ type: string; quality?: number }> = [
      { type: 'image/webp', quality: RECEIPT_OUTPUT_QUALITY },
      { type: 'image/jpeg', quality: RECEIPT_OUTPUT_QUALITY },
    ]

    for (const format of tryFormats) {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), format.type, format.quality)
      })

      if (!blob || blob.type !== format.type) {
        continue
      }

      return await readBlobAsDataUrl(blob)
    }

    throw new Error('No s\'ha pogut optimitzar la imatge.')
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
}

const emptyStateCtas = [
  {
    emoji: '🍽️',
    title: 'Sopar',
    subtitle: 'Restaurant, esmorzar, tapes',
  },
  {
    emoji: '🛒',
    title: 'Compra',
    subtitle: 'Supermercat, subministraments, casa',
  },
  {
    emoji: '🚌',
    title: 'Transport',
    subtitle: 'Taxi, benzina, bitllets',
  },
] as const

interface ExpenseListProps {
  group: Group
}

interface ViewingReceiptState {
  image: string
  description: string
  amount: number
  payerName: string
}

const MotionExpenseCard = motion.create(Card)
const expenseTransition = { duration: 0.18, ease: [0.16, 1, 0.3, 1] } as const

export function ExpenseList({ group }: ExpenseListProps) {
  const { expenses, payments, addExpense, updateExpense, deleteExpense, archiveAllSettledExpenses, unarchiveExpense } = useStore()
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [payerId, setPayerId] = useState('')
  const [splitAmong, setSplitAmong] = useState<string[]>([])
  const [splitType, setSplitType] = useState<'equal' | 'proportional' | 'fixed'>('equal')
  const [proportions, setProportions] = useState<Record<string, string>>({})
  const [fixedAmounts, setFixedAmounts] = useState<Record<string, string>>({})
  const [showForm, setShowForm] = useState(false)
  const [expenseDate, setExpenseDate] = useState(() => getTodayLocalDate())
  const [receiptImage, setReceiptImage] = useState<string | null>(null)
  const [viewingReceipt, setViewingReceipt] = useState<ViewingReceiptState | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([])
  const [openExpenseMenuId, setOpenExpenseMenuId] = useState<string | null>(null)
  const [deleteExpenseId, setDeleteExpenseId] = useState<string | null>(null)
  const reduceMotion = useReducedMotion()
  const [highlight, setHighlight] = useState<{ id: string; kind: 'added' | 'edited' } | null>(null)
  const [deletedId, setDeletedId] = useState<string | null>(null)
  const [archiveIds, setArchiveIds] = useState<string[]>([])
  const archivingRef = useRef(false)
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; visible?: boolean } | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const deletingRef = useRef(false)
  const restoreDeleteFocusRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const modalRef = useRef<HTMLDivElement>(null)
  const receiptLoadRequestRef = useRef(0)
  const expenseCardRefs = useRef(new Map<string, HTMLDivElement>())

  useEffect(() => {
    return () => {
      receiptLoadRequestRef.current += 1
    }
  }, [])

  useEffect(() => {
    if (viewingReceipt) {
      modalRef.current?.focus()
    }
  }, [viewingReceipt])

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
  }, [group.id, expenses])

  const activeMembers = group.members.filter((m) => !m.deleted)

  const memberIds = activeMembers.map((m) => m.id)
  const balances = calculateBalances(memberIds, expenses, payments)

  const activeExpenses = expenses.filter((e) => !e.archived)
  const archivedExpenses = expenses.filter((e) => e.archived)
  const visibleExpenses = showArchived ? archivedExpenses : activeExpenses
  const archivableCount = activeExpenses.filter((e) => isExpenseArchivable(e, balances)).length
  const expensePendingDeletion = deleteExpenseId ? expenses.find((expense) => expense.id === deleteExpenseId) : null

  useEffect(() => {
    const handleDocumentClick = () => setOpenExpenseMenuId(null)
    document.addEventListener('click', handleDocumentClick)
    return () => document.removeEventListener('click', handleDocumentClick)
  }, [])

  useEffect(() => {
    if (!highlight) return

    let animation: Animation | undefined
    const frameId = window.requestAnimationFrame(() => {
      const row = expenseCardRefs.current.get(highlight.id)
      row?.scrollIntoView({
        behavior: reduceMotion ? 'instant' : 'smooth',
        block: 'nearest',
      })
      if (!reduceMotion && highlight.kind === 'added') {
        animation = row?.animate(
          [{ opacity: 0.55, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        )
      }
    })
    const timeoutId = window.setTimeout(() => setHighlight(null), 4200)

    return () => {
      animation?.cancel()
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(timeoutId)
    }
  }, [highlight, reduceMotion])

  const handleDeleteExpense = async (expense: Expense) => {
    if (deletingRef.current) return
    deletingRef.current = true
    restoreDeleteFocusRef.current = true
    setFeedback(null)
    setDeletedId(expense.id)
    try {
      await deleteExpense(expense.id)
      setFeedback({ text: `«${expense.description}» eliminada.`, visible: true })
    } catch {
      setDeletedId(null)
      setFeedback({ text: 'No s’ha pogut eliminar la despesa. Actualitza la llista i torna-ho a provar.', error: true })
    } finally {
      deletingRef.current = false
    }
  }

  const handleArchiveSettled = async () => {
    if (archivingRef.current) return
    archivingRef.current = true
    setFeedback(null)
    setArchiveIds(activeExpenses.filter((expense) => isExpenseArchivable(expense, balances)).map((expense) => expense.id))
    try {
      const count = await archiveAllSettledExpenses(group.id)
      if (count > 0) setFeedback({
        text: count === 1 ? '1 despesa moguda a Arxivades.' : `${count} despeses mogudes a Arxivades.`,
        visible: true,
      })
      else setArchiveIds([])
    } catch {
      setArchiveIds([])
      setFeedback({ text: 'No s’han pogut mostrar les despeses arxivades. Torna a obrir el grup per comprovar-ho.', error: true })
    } finally {
      archivingRef.current = false
    }
  }

  const resetForm = () => {
    receiptLoadRequestRef.current += 1
    setEditingExpenseId(null)
    setDescription('')
    setAmount('')
    setPayerId('')
    setSplitAmong([])
    setSplitType('equal')
    setProportions({})
    setFixedAmounts({})
    setExpenseDate(getTodayLocalDate())
    setReceiptImage(null)
    setReceiptError(null)
    setShowForm(false)
  }

  const setExpenseCardRef = (expenseId: string) => (node: HTMLDivElement | null) => {
    if (node) {
      expenseCardRefs.current.set(expenseId, node)
    } else {
      expenseCardRefs.current.delete(expenseId)
    }
  }

  const buildCurrentSplitFields = () => ({
    splitType,
    splitProportions:
      splitType === 'proportional'
        ? Object.fromEntries(
            splitAmong.map((id) => [id, parseLocaleNumber(proportions[id] ?? '1') || 1]),
          )
        : undefined,
    splitFixedAmounts:
      splitType === 'fixed'
        ? Object.fromEntries(
            splitAmong.map((id) => [id, parseLocaleNumber(fixedAmounts[id] ?? '0') || 0]),
          )
        : undefined,
  })

  const startCreate = () => {
    resetForm()
    setShowForm(true)
    setSplitAmong(activeMembers.map((m) => m.id))
  }

  const fillExpenseForm = (expense: Expense, options?: { duplicate?: boolean }) => {
    setEditingExpenseId(options?.duplicate ? null : expense.id)
    setDescription(expense.description)
    setAmount(formatDecimalInput(expense.amount))
    setPayerId(expense.payerId)
    setSplitAmong(expense.splitAmong)
    setSplitType(expense.splitType ?? 'equal')
    setProportions(
      Object.fromEntries(
        expense.splitAmong.map((id) => [id, String(expense.splitProportions?.[id] ?? 1)]),
      ),
    )
    setFixedAmounts(
      Object.fromEntries(
        expense.splitAmong.map((id) => [id, formatDecimalInput(expense.splitFixedAmounts?.[id] ?? Number.NaN)]),
      ),
    )
    setExpenseDate(options?.duplicate ? getTodayLocalDate() : expense.date)
    setReceiptImage(options?.duplicate ? null : expense.receiptImage ?? null)
    setReceiptError(null)
    setShowForm(true)
    setOpenExpenseMenuId(null)
  }

  const startEdit = (expense: Expense) => {
    fillExpenseForm(expense)
  }

  const startDuplicate = (expense: Expense) => {
    fillExpenseForm(expense, { duplicate: true })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim() || !amount || !payerId || splitAmong.length === 0) return
    if (validationError) return

    const numAmount = parseLocaleNumber(amount)
    const splitFields = buildCurrentSplitFields()
    const baseExpense = {
      groupId: group.id,
      description: description.trim(),
      amount: numAmount,
      payerId,
      splitAmong,
      ...splitFields,
      date: expenseDate,
      receiptImage: receiptImage ?? undefined,
    }

    const computedShares = computeExpenseShares({
      ...baseExpense,
      id: editingExpenseId ?? '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      archived: false,
      deleted: false,
    } as Expense)

    try {
      if (editingExpenseId) {
        const existing = expenses.find((expense) => expense.id === editingExpenseId)
        if (!existing) return
        await updateExpense({
          ...existing,
          ...baseExpense,
          computedShares,
        })
        setHighlight({ id: existing.id, kind: 'edited' })
        setFeedback({ text: `«${baseExpense.description}» actualitzada.` })
      } else {
        const newExpense = await addExpense({ ...baseExpense, computedShares })
        setShowArchived(false)
        setHighlight({ id: newExpense.id, kind: 'added' })
        setFeedback({ text: `«${newExpense.description}» afegida.` })
      }
    } catch {
      setFeedback({ text: 'No s’ha pogut desar la despesa. Actualitza la llista i torna-ho a provar.', error: true })
      return
    }

    resetForm()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const input = e.target
    const resetInput = () => { input.value = '' }
    if (!file) return

    setReceiptError(null)

    if (!file.type.startsWith('image/')) {
      setReceiptError('El fitxer seleccionat no és una imatge vàlida.')
      resetInput()
      return
    }

    if (file.size > MAX_RECEIPT_FILE_SIZE_MB * 1024 * 1024) {
      setReceiptError(`La imatge no pot superar ${MAX_RECEIPT_FILE_SIZE_MB} MB.`)
      resetInput()
      return
    }

    const requestId = receiptLoadRequestRef.current + 1
    receiptLoadRequestRef.current = requestId

    void compressReceiptImage(file)
      .then((optimizedImage) => {
        if (receiptLoadRequestRef.current !== requestId) return
        setReceiptImage(optimizedImage)
        resetInput()
      })
      .catch((error: unknown) => {
        if (receiptLoadRequestRef.current !== requestId) return
        setReceiptError(
          error instanceof Error
            ? error.message
            : "No s'ha pogut carregar la imatge. Torna-ho a intentar.",
        )
        resetInput()
      })
  }

  const toggleSplitMember = (memberId: string) => {
    setSplitAmong((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId],
    )
  }

  const getMemberName = (id: string) =>
    group.members.find((m) => m.id === id)?.name ?? 'Desconegut'

  const getMemberColor = (id: string) =>
    group.members.find((m) => m.id === id)?.color ?? '#6366f1'

  let validationError: string | null = null
  if (splitType === 'fixed' && splitAmong.length > 0 && amount) {
    const total = parseLocaleNumber(amount) || 0
    const sum = splitAmong.reduce(
      (s, id) => s + (parseLocaleNumber(fixedAmounts[id] ?? '0') || 0),
      0,
    )
    if (sum > total + 0.01) {
      validationError = `Els imports fixos (${formatMoney(sum, group.currency)}) superen el total (${formatMoney(total, group.currency)}).`
    } else if (Math.abs(sum - total) > 0.01) {
      validationError = `Els imports fixos han de sumar el total (${formatMoney(total, group.currency)}). Ara sumen ${formatMoney(sum, group.currency)}.`
    }
  }

  const numAmountPreview = parseLocaleNumber(amount)
  const previewShares: Record<string, number> | null =
    numAmountPreview > 0 && splitAmong.length > 0
      ? computeExpenseShares({
          id: editingExpenseId ?? '',
          groupId: group.id,
          description: '',
          amount: numAmountPreview,
          payerId: payerId || '',
          splitAmong,
          ...buildCurrentSplitFields(),
          date: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          archived: false,
          deleted: false,
        } as Expense)
      : null

  const getSplitLabel = (expense: Expense) => {
    if (expense.splitType === 'proportional' && expense.splitProportions) {
      const total = expense.splitAmong.reduce(
        (sum, id) => sum + (expense.splitProportions![id] ?? 1),
        0,
      )
      return (
        'Proporcional: ' +
        expense.splitAmong
          .map((id) => {
            const w = expense.splitProportions![id] ?? 1
            const pct = total > 0 ? formatPercent(w / total, 0) : formatPercent(0, 0)
            return `${getMemberName(id)} (${pct})`
          })
          .join(', ')
      )
    }
    if (expense.splitType === 'fixed' && expense.splitFixedAmounts) {
      return (
        'Imports fixos: ' +
        expense.splitAmong
          .map((id) => `${getMemberName(id)} (${formatMoney(expense.splitFixedAmounts![id] ?? 0, group.currency)})`)
          .join(', ')
      )
    }
    return `Repartit entre: ${expense.splitAmong.map(getMemberName).join(', ')}`
  }

  const formatDate = (date: string) => {
    const calendarDate = parseCalendarDate(date)
    if (!calendarDate) return 'Sense data'
    return calendarDate.toLocaleDateString('ca-ES', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  const expenseActivity = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>()
    for (const entry of activityEntries) {
      if (entry.entityType !== 'expense' || !entry.action.endsWith('.updated')) continue
      const current = map.get(entry.entityId) ?? []
      current.push(entry)
      map.set(entry.entityId, current)
    }
    return map
  }, [activityEntries])

  const expensesByDay = (() => {
    const sorted = [...visibleExpenses].sort((a, b) => b.date.localeCompare(a.date))
    const groups: { date: string; items: Expense[] }[] = []
    for (const expense of sorted) {
      const last = groups[groups.length - 1]
      if (last && last.date === expense.date) {
        last.items.push(expense)
      } else {
        groups.push({ date: expense.date, items: [expense] })
      }
    }
    return groups
  })()

  return (
    <div>
      <AlertDialog open={deleteExpenseId !== null} onOpenChange={(open) => !open && setDeleteExpenseId(null)}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          if (!restoreDeleteFocusRef.current) return
          restoreDeleteFocusRef.current = false
          event.preventDefault()
          feedbackRef.current?.focus({ preventScroll: true })
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar despesa</AlertDialogTitle>
            <AlertDialogDescription>
              {expensePendingDeletion
                ? `Estàs segur que vols eliminar la despesa "${expensePendingDeletion.description}"? Aquesta acció no es pot desfer.`
                : 'Estàs segur que vols eliminar aquesta despesa? Aquesta acció no es pot desfer.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel·lar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (expensePendingDeletion) void handleDeleteExpense(expensePendingDeletion)
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {activeMembers.length < 2 ? (
        <Card className="mb-5 border-dashed bg-muted/20 shadow-none">
          <CardContent className="py-7 px-5 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-background shadow-sm">
              <Users className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <p className="text-lg font-semibold">Calen almenys 2 membres</p>
              <p className="text-sm leading-6 text-muted-foreground max-w-md mx-auto">
                Per començar a repartir despeses necessites almenys 2 membres al grup. Afegeix-los i després ja podràs registrar la primera despesa.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {!showForm ? (
            <div className="flex gap-2 mb-4">
              {!group.archived && (
                <Button
                  onClick={startCreate}
                  className="flex-1"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Nova despesa
                </Button>
              )}
              {!group.archived && !showArchived && archivableCount > 0 && (
                <Button
                  variant="outline"
                  onClick={handleArchiveSettled}
                  title="Arxivar totes les despeses saldades"
                >
                  <Archive className="mr-2 h-4 w-4" />
                  Arxivar saldades ({archivableCount})
                </Button>
              )}
              {archivedExpenses.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => { setArchiveIds([]); setShowArchived((v) => !v) }}
                  title={showArchived ? 'Mostrar actives' : 'Mostrar arxivades'}
                >
                  {showArchived ? (
                    <>
                      <ArchiveRestore className="mr-2 h-4 w-4" />
                      Actives
                    </>
                  ) : (
                    <>
                      <ArchiveRestore className="mr-2 h-4 w-4" />
                      Arxivades ({archivedExpenses.length})
                    </>
                  )}
                </Button>
              )}
            </div>
          ) : (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="text-lg">{editingExpenseId ? 'Editar despesa' : 'Nova despesa'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="expense-description">Descripció</Label>
                    <Input
                      id="expense-description"
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="P. ex. Sopar"
                      required
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px]">
                    <div className="space-y-1">
                      <Label htmlFor="expense-amount">Import ({group.currency})</Label>
                      <div className="flex gap-2">
                        <Input
                          id="expense-amount"
                          type="text"
                          inputMode="decimal"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="0,00"
                          step="0.01"
                          min="0.01"
                          className="flex-1"
                          required
                        />
                        <span className="flex items-center text-muted-foreground">
                          {group.currency}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="expense-date">Data</Label>
                      <Input
                        id="expense-date"
                        type="date"
                        aria-label="Data de la despesa"
                        value={expenseDate}
                        onChange={(e) => setExpenseDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="expense-payer">Qui ha pagat?</Label>
                    <Select value={payerId} onValueChange={setPayerId}>
                      <SelectTrigger id="expense-payer" className="w-full">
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
                    <Label>Repartir entre:</Label>
                    <div className="flex flex-wrap gap-2">
                      {activeMembers.map((m) => (
                        <Button
                          key={m.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleSplitMember(m.id)}
                          className={cn(
                            'rounded-full',
                            splitAmong.includes(m.id) &&
                              'bg-primary text-primary-foreground hover:bg-primary/90',
                          )}
                        >
                          {m.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Com es reparteix?</Label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={splitType === 'equal' ? 'default' : 'outline'}
                        onClick={() => setSplitType('equal')}
                      >
                        Per parts iguals
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={splitType === 'proportional' ? 'default' : 'outline'}
                        onClick={() => setSplitType('proportional')}
                      >
                        Proporcional
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={splitType === 'fixed' ? 'default' : 'outline'}
                        onClick={() => setSplitType('fixed')}
                      >
                        Imports fixos
                      </Button>
                    </div>
                  </div>
                  {splitType === 'proportional' && splitAmong.length > 0 && (() => {
                    const totalWeight = splitAmong.reduce(
                      (s, id) => s + (parseLocaleNumber(proportions[id] ?? '1') || 1),
                      0,
                    )
                    return (
                      <div className="space-y-2">
                        <Label className="text-sm text-muted-foreground">
                          Proporcions (parts relatives)
                        </Label>
                        {splitAmong.map((id) => {
                          const w = parseLocaleNumber(proportions[id] ?? '1') || 1
                          const pct = totalWeight > 0 ? formatPercent(w / totalWeight, 1) : formatPercent(0, 1)
                          return (
                            <div key={id} className="flex items-center gap-2">
                              <span className="text-sm w-24 truncate">{getMemberName(id)}</span>
                              <Input
                                type="text"
                                inputMode="decimal"
                                min="0.01"
                                step="0.01"
                                value={proportions[id] ?? '1'}
                                onChange={(e) =>
                                  setProportions((prev) => ({
                                    ...prev,
                                    [id]: e.target.value,
                                  }))
                                }
                                className="w-24"
                              />
                              <span className="text-xs text-muted-foreground w-12 text-right tabular-nums">
                                {pct}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })()}
                  {splitType === 'fixed' && splitAmong.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm text-muted-foreground">
                          Imports fixos ({group.currency})
                        </Label>
                        <span className={cn(
                          'text-xs font-medium',
                          amount && Math.abs(splitAmong.reduce((s, id) => s + (parseLocaleNumber(fixedAmounts[id] ?? '0') || 0), 0) - (parseLocaleNumber(amount) || 0)) <= 0.01
                            ? 'text-success'
                            : 'text-destructive',
                        )}>
                          {formatMoney(splitAmong.reduce((s, id) => s + (parseLocaleNumber(fixedAmounts[id] ?? '0') || 0), 0), group.currency)} / {formatMoney(parseLocaleNumber(amount) || 0, group.currency)}
                        </span>
                      </div>
                      {splitAmong.map((id) => (
                        <div key={id} className="flex items-center gap-2">
                          <span className="text-sm w-24 truncate">{getMemberName(id)}</span>
                          <Input
                            type="text"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={fixedAmounts[id] ?? ''}
                            placeholder="0,00"
                            onChange={(e) =>
                              setFixedAmounts((prev) => ({
                                ...prev,
                                [id]: e.target.value,
                              }))
                            }
                            className="w-28"
                          />
                          <span className="text-sm text-muted-foreground">{group.currency}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {validationError && (
                    <p className="text-xs text-destructive">{validationError}</p>
                  )}
                  {previewShares && splitAmong.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Repartiment per persona</p>
                      <div className="rounded-md border p-2 space-y-1 bg-muted/30">
                        {splitAmong.map((id) => {
                          const share = previewShares[id] ?? 0
                          return (
                            <div key={id} className="space-y-1 py-1">
                              <div className="flex justify-between gap-2 text-sm">
                                <span>{getMemberName(id)}</span>
                                <span className="shrink-0 font-medium tabular-nums">
                                  {formatMoney(share, group.currency)}
                                </span>
                              </div>
                              <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full origin-left rounded-full motion-safe:transition-transform motion-safe:duration-200"
                                  style={{
                                    backgroundColor: getMemberColor(id),
                                    transform: `scaleX(${Math.min(1, Math.max(0, share / numAmountPreview))})`,
                                  }}
                                />
                              </div>
                            </div>
                          )
                        })}
                        <div className="flex justify-between text-xs text-muted-foreground border-t pt-1 mt-1">
                          <span>Total</span>
                          <span className="tabular-nums">
                            {formatMoney(Object.values(previewShares).reduce((s, v) => s + v, 0), group.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>Foto del rebut</Label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    {receiptImage ? (
                      <div className="relative w-fit space-y-2">
                        <img
                          src={receiptImage}
                          alt="Rebut"
                          className="max-h-[200px] rounded-md border object-contain"
                        />
                        <div className="rounded-md border bg-muted/30 px-2 py-1 text-xs text-muted-foreground">
                          El rebut quedarà adjunt a aquesta despesa com a context visual.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            receiptLoadRequestRef.current += 1
                            setReceiptImage(null)
                            setReceiptError(null)
                          }}
                          aria-label="Eliminar foto"
                          className="absolute top-1 right-1 bg-card rounded-full p-0.5 shadow hover:bg-muted"
                        >
                          <X className="h-4 w-4 text-destructive" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <ImagePlus className="mr-2 h-4 w-4" />
                          Afegir foto
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => cameraInputRef.current?.click()}
                        >
                          <Camera className="mr-2 h-4 w-4" />
                          Fer foto
                        </Button>
                      </div>
                    )}
                    {receiptError && (
                      <p className="text-xs text-destructive mt-1">{receiptError}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" className="flex-1" disabled={!!validationError}>
                      {editingExpenseId ? 'Guardar canvis' : 'Afegir despesa'}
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
            </Card>
          )}
        </>
      )}

      <div ref={feedbackRef} tabIndex={-1} aria-label="Estat de les despeses">
        <p role="status" className={feedback?.visible && !feedback.error
          ? 'mt-3 rounded-md bg-muted px-3 py-2 text-sm text-foreground'
          : 'sr-only'}>{feedback && !feedback.error ? feedback.text : ''}</p>
        {feedback?.error && <p role="alert" className="my-3 text-sm text-destructive">{feedback.text}</p>}
      </div>
      {visibleExpenses.length === 0 && (
        showArchived ? (
          <p className="text-muted-foreground text-center py-4">
            No hi ha despeses arxivades.
          </p>
        ) : (
          <Card className="mt-5 overflow-hidden border-0 bg-gradient-to-b from-primary/5 via-background to-background shadow-sm">
            <CardContent className="space-y-6 px-5 py-7 sm:px-6">
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div className="space-y-2">
                  <p className="text-xl font-semibold">Aquest grup encara està buit</p>
                  <p className="text-sm leading-6 text-muted-foreground max-w-md mx-auto">
                    El primer valor arriba quan afegiu les primeres despeses reals. Comença amb alguna cosa simple i en un moment ja veureu qui deu què.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {emptyStateCtas.map((cta) => (
                  <Button
                    key={cta.title}
                    type="button"
                    variant="outline"
                    className="h-auto min-h-20 flex-col gap-1.5 rounded-xl border bg-background px-4 py-4 text-center shadow-sm hover:bg-accent"
                    onClick={startCreate}
                    disabled={group.archived}
                  >
                    <span className="text-lg">{cta.emoji}</span>
                    <span className="font-semibold">{cta.title}</span>
                    <span className="text-xs text-muted-foreground">{cta.subtitle}</span>
                  </Button>
                ))}
              </div>

              <div className="rounded-2xl border bg-background/80 p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-full bg-primary/10 p-2 text-primary">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-medium text-foreground">Què passarà després?</p>
                    <p className="text-sm leading-6 text-muted-foreground">
                      Quan hi hagi moviment, Reparteix et calcularà automàticament qui deu què i com liquidar-ho amb menys fricció.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      )}
        <div className="relative grid gap-4">
          <AnimatePresence initial={false} mode="popLayout" custom={{ deletedId, archiveIds }}>
          {expensesByDay.map(({ date, items }) => (
            <motion.div
              key={date}
              layout={reduceMotion ? false : 'position'}
              exit="removed"
              variants={{ removed: (change: { deletedId: string | null; archiveIds: string[] }) => {
                if (!reduceMotion && items.some((item) => change.archiveIds.includes(item.id))) {
                  return { opacity: 0, scaleY: 0.65, originY: 0, pointerEvents: 'none' }
                }
                return !reduceMotion && items.some((item) => item.id === change.deletedId)
                  ? { opacity: 0, x: -12, pointerEvents: 'none' }
                  : { transition: { duration: 0 } }
              } }}
              transition={expenseTransition}
            >
              <div className="sticky top-0 z-10 bg-background flex items-center justify-between px-1 pb-1 pt-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground capitalize">
                  {formatDate(date)}
                </div>
                <div className="text-xs font-semibold text-muted-foreground">
                  {formatMoney(items.reduce((s, e) => s + e.amount, 0), group.currency)}
                </div>
              </div>
              <div className="relative grid gap-2">
                <AnimatePresence initial={false} mode="popLayout" custom={{ deletedId, archiveIds }}>
                {items.map((expense) => {
                  const splitLabel = getSplitLabel(expense)
                  const updates = expenseActivity.get(expense.id) ?? []
                  const isEdited = updates.length > 0
                  return (
                    <MotionExpenseCard
                      key={expense.id}
                      ref={setExpenseCardRef(expense.id)}
                      layout={reduceMotion ? false : 'position'}
                      exit="removed"
                      variants={{ removed: (change: { deletedId: string | null; archiveIds: string[] }) => {
                        if (!reduceMotion && change.archiveIds.includes(expense.id)) {
                          return { opacity: 0, scaleY: 0.65, originY: 0, pointerEvents: 'none' }
                        }
                        return !reduceMotion && change.deletedId === expense.id
                          ? { opacity: 0, x: -12, pointerEvents: 'none' }
                          : { transition: { duration: 0 } }
                      } }}
                      transition={expenseTransition}
                      className={cn(
                        'scroll-mt-20 motion-safe:transition-colors motion-safe:duration-300',
                        showArchived && 'opacity-75',
                        highlight?.id === expense.id && 'border-success bg-success/10 shadow-sm',
                      )}
                    >
                      <CardContent className="flex items-center justify-between p-3">
                        <div className="flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium">{expense.description}</div>
                            {highlight?.id === expense.id && (
                              <Badge className="bg-success text-success-foreground">{highlight.kind === 'added' ? 'Afegida ara' : 'Editada ara'}</Badge>
                            )}
                            {isEdited && (
                              <ItemActivityDialog
                                group={group}
                                title={`Canvis a ${expense.description}`}
                                entries={updates}
                              >
                                <button type="button" className="inline-flex">
                                  <Badge variant="secondary" className="cursor-pointer">editat</Badge>
                                </button>
                              </ItemActivityDialog>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground flex items-center gap-1.5">
                            <span
                              className="inline-block h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: getMemberColor(expense.payerId) }}
                            />
                            {getMemberName(expense.payerId)} ha pagat
                          </div>
                          <div className="text-xs text-muted-foreground/70">
                            {splitLabel}
                          </div>
                        </div>
                        <div className="text-right ml-4 flex flex-col items-end gap-1">
                          <div className="font-semibold">
                            {formatMoney(expense.amount, group.currency)}
                          </div>
                          <div className="flex items-center gap-1">
                            {expense.receiptImage && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setViewingReceipt({
                                  image: expense.receiptImage ?? '',
                                  description: expense.description,
                                  amount: expense.amount,
                                  payerName: getMemberName(expense.payerId),
                                })}
                                aria-label="Veure rebut adjunt"
                                className="h-auto px-1 py-0 text-xs text-muted-foreground hover:text-foreground"
                                title="Veure rebut adjunt"
                              >
                                <Paperclip className="mr-1 h-3.5 w-3.5" />
                                Adjunt
                              </Button>
                            )}
                            {showArchived ? (
                              !group.archived && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => unarchiveExpense(expense.id)}
                                  className="h-auto px-1 py-0 text-xs text-muted-foreground hover:text-foreground"
                                >
                                  <ArchiveRestore className="mr-1 h-3 w-3" />
                                  Desarxivar
                                </Button>
                              )
                            ) : (
                              !group.archived && (
                                <div className="relative">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setOpenExpenseMenuId((current) => current === expense.id ? null : expense.id)
                                    }}
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                    aria-label="Més accions"
                                    aria-haspopup="menu"
                                    aria-expanded={openExpenseMenuId === expense.id}
                                    aria-controls={`expense-actions-${expense.id}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                  {openExpenseMenuId === expense.id && (
                                    <div
                                      id={`expense-actions-${expense.id}`}
                                      role="menu"
                                      aria-label={`Accions per a ${expense.description}`}
                                      className="absolute right-0 top-8 z-20 min-w-[10rem] rounded-xl border bg-popover p-1 shadow-lg"
                                      onClick={(e) => e.stopPropagation()}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                          e.stopPropagation()
                                          setOpenExpenseMenuId(null)
                                        }
                                      }}
                                    >
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => startEdit(expense)}
                                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                                      >
                                        <Pencil className="h-4 w-4" />
                                        Editar
                                      </button>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => startDuplicate(expense)}
                                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-muted"
                                      >
                                        <Copy className="h-4 w-4" />
                                        Duplicar
                                      </button>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenExpenseMenuId(null)
                                          setDeleteExpenseId(expense.id)
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-muted"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                        Eliminar
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </MotionExpenseCard>
                  )
                })}
                </AnimatePresence>
              </div>
            </motion.div>
          ))}
          </AnimatePresence>
          {visibleExpenses.length > 0 && (
            <div className="flex items-center justify-between px-3 pt-1 text-sm font-medium text-muted-foreground">
              <span>Total ({visibleExpenses.length} despeses)</span>
              <span>
                {formatMoney(visibleExpenses.reduce((s, e) => s + e.amount, 0), group.currency)}
              </span>
            </div>
          )}
        </div>

      {viewingReceipt && (
        <div
          ref={modalRef}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-label="Visor del rebut"
          tabIndex={-1}
          onClick={() => setViewingReceipt(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setViewingReceipt(null)
            }
          }}
        >
          <div
            className="relative max-w-[90vw] max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={viewingReceipt.image}
              alt="Rebut"
              className="max-w-full max-h-[85vh] rounded-lg object-contain shadow-lg"
            />
            <div className="absolute left-2 top-2 max-w-[70vw] rounded-lg bg-card/95 px-3 py-2 shadow">
              <p className="text-sm font-medium">{viewingReceipt.description}</p>
              <p className="text-xs text-muted-foreground">
                {viewingReceipt.payerName} ha pagat · {formatMoney(viewingReceipt.amount, group.currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewingReceipt(null)}
              aria-label="Tancar"
              className="absolute top-2 right-2 bg-card rounded-full p-1 shadow hover:bg-muted"
            >
              <X className="h-5 w-5 text-muted-foreground" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
