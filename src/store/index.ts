import { create } from 'zustand'
import type { Group, Expense, Payment } from '../domain/entities'
import { reparteix } from '../sdk'

type PaymentBalanceChange = {
  groupId: string
  memberIds: string[]
}

interface AppState {
  groups: Group[]
  groupTotals: Record<string, number>
  expenses: Expense[]
  payments: Payment[]
  currentGroupId: string | null
  paymentBalanceChange: PaymentBalanceChange | null

  // Actions
  loadGroups: () => Promise<void>
  loadGroupData: (groupId: string) => Promise<void>
  addGroup: (name: string) => Promise<Group>
  duplicateGroup: (sourceGroupId: string, template?: { name?: string; description?: string; icon?: string; currency?: string; members?: Array<{ name: string; color?: string }> }) => Promise<Group>
  updateGroup: (id: string, updates: { name?: string; description?: string; icon?: string; currency?: string; syncPassphrase?: string }) => Promise<void>
  deleteGroup: (id: string) => Promise<void>
  archiveGroup: (id: string) => Promise<void>
  unarchiveGroup: (id: string) => Promise<void>
  addMember: (groupId: string, name: string) => Promise<void>
  removeMember: (groupId: string, memberId: string) => Promise<void>
  renameMember: (groupId: string, memberId: string, newName: string) => Promise<void>
  addExpense: (expense: Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'deleted' | 'archived'>) => Promise<Expense>
  updateExpense: (expense: Expense) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  archiveAllSettledExpenses: (groupId: string) => Promise<number>
  unarchiveExpense: (id: string) => Promise<void>
  addPayment: (payment: Omit<Payment, 'id' | 'createdAt' | 'updatedAt' | 'deleted'>) => Promise<void>
  updatePayment: (payment: Payment) => Promise<void>
  deletePayment: (id: string) => Promise<void>
  setCurrentGroup: (groupId: string | null) => void
  exportGroup: (groupId: string) => Promise<void>
  importGroup: (raw: unknown) => Promise<Group>
}

function highlightPaymentBalances(payment: Pick<Payment, 'groupId' | 'fromId' | 'toId' | 'amount'>) {
  if (payment.fromId === payment.toId || Math.round(payment.amount * 100) === 0) return
  const change = { groupId: payment.groupId, memberIds: [payment.fromId, payment.toId] }
  useStore.setState({ paymentBalanceChange: change })
  setTimeout(() => {
    if (useStore.getState().paymentBalanceChange === change) {
      useStore.setState({ paymentBalanceChange: null })
    }
  }, 6500)
}

export const useStore = create<AppState>((set, get) => ({
  groups: [],
  groupTotals: {},
  expenses: [],
  payments: [],
  currentGroupId: null,
  paymentBalanceChange: null,

  loadGroups: async () => {
    const [groups, groupTotals] = await Promise.all([
      reparteix.listGroups(),
      reparteix.listExpenseTotalsByGroup(),
    ])
    set({ groups, groupTotals })
  },

  loadGroupData: async (groupId: string) => {
    const [expenses, payments] = await Promise.all([
      reparteix.listExpenses(groupId),
      reparteix.listPayments(groupId),
    ])
    set({ expenses, payments, currentGroupId: groupId })
  },

  addGroup: async (name: string) => {
    const group = await reparteix.createGroup(name)
    await get().loadGroups()
    return group
  },

  duplicateGroup: async (sourceGroupId: string, template) => {
    const group = await reparteix.duplicateGroup(sourceGroupId, template)
    await get().loadGroups()
    return group
  },

  updateGroup: async (id: string, updates) => {
    await reparteix.updateGroup(id, updates)
    await get().loadGroups()
  },

  deleteGroup: async (id: string) => {
    await reparteix.deleteGroup(id)
    await get().loadGroups()
  },

  archiveGroup: async (id: string) => {
    await reparteix.archiveGroup(id)
    await get().loadGroups()
  },

  unarchiveGroup: async (id: string) => {
    await reparteix.unarchiveGroup(id)
    await get().loadGroups()
  },

  addMember: async (groupId: string, name: string) => {
    await reparteix.addMember(groupId, name)
    await get().loadGroups()
    await get().loadGroupData(groupId)
  },

  removeMember: async (groupId: string, memberId: string) => {
    await reparteix.removeMember(groupId, memberId)
    await get().loadGroups()
    await get().loadGroupData(groupId)
  },

  renameMember: async (groupId: string, memberId: string, newName: string) => {
    await reparteix.renameMember(groupId, memberId, newName)
    await get().loadGroups()
    await get().loadGroupData(groupId)
  },

  addExpense: async (expense) => {
    const newExpense = await reparteix.addExpense(expense)
    await Promise.allSettled([
      get().loadGroupData(expense.groupId).catch(() => {
        // The write committed, even if the group could not be refreshed.
        const current = get()
        if (current.currentGroupId === expense.groupId && !current.expenses.some((e) => e.id === newExpense.id)) {
          set({ expenses: [...current.expenses, newExpense] })
        }
      }),
      get().loadGroups(),
    ])
    return newExpense
  },

  updateExpense: async (expense) => {
    await reparteix.updateExpense(expense)
    await Promise.all([
      get().loadGroupData(expense.groupId),
      get().loadGroups(),
    ])
  },

  deleteExpense: async (id: string) => {
    const expense = get().expenses.find((e) => e.id === id)
    await reparteix.deleteExpense(id)
    if (expense) {
      await Promise.all([
        get().loadGroupData(expense.groupId),
        get().loadGroups(),
      ])
    }
  },

  archiveAllSettledExpenses: async (groupId: string) => {
    const count = await reparteix.archiveAllSettledExpenses(groupId)
    if (count > 0) await get().loadGroupData(groupId)
    return count
  },

  unarchiveExpense: async (id: string) => {
    const expense = get().expenses.find((e) => e.id === id)
    await reparteix.unarchiveExpense(id)
    if (expense) await get().loadGroupData(expense.groupId)
  },

  addPayment: async (payment) => {
    const saved = await reparteix.addPayment(payment)
    try {
      await get().loadGroupData(payment.groupId)
    } catch {
      // The write committed. Keep it visible even if the follow-up read fails.
      const current = get()
      if (current.currentGroupId === payment.groupId && !current.payments.some((p) => p.id === saved.id)) {
        set({ payments: [...current.payments, saved] })
      }
    }
    highlightPaymentBalances(saved)
  },

  updatePayment: async (payment) => {
    await reparteix.updatePayment(payment)
    await get().loadGroupData(payment.groupId)
  },

  deletePayment: async (id: string) => {
    const payment = get().payments.find((p) => p.id === id)
    await reparteix.deletePayment(id)
    if (!payment) return
    try {
      await get().loadGroupData(payment.groupId)
    } catch {
      // The payment was already deleted even if refreshing the view fails.
      if (get().currentGroupId === payment.groupId) {
        set((state) => ({ payments: state.payments.filter((entry) => entry.id !== id) }))
      }
    }
    highlightPaymentBalances(payment)
  },

  setCurrentGroup: (groupId) => {
    set({ currentGroupId: groupId })
  },

  exportGroup: async (groupId: string) => {
    const data = await reparteix.exportGroup(groupId)
    const json = JSON.stringify(data, null, 2)
    const blob = new Blob([json], { type: 'application/vnd.reparteix+json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const groupName = get().groups.find((g) => g.id === groupId)?.name ?? 'grup'
    const slug = groupName.replace(/\s+/g, '-').toLowerCase()
    const date = new Date().toISOString().slice(0, 10)
    a.download = `reparteix-export-${slug}-${date}.reparteix.json`
    a.click()
    URL.revokeObjectURL(url)
  },

  importGroup: async (raw: unknown) => {
    const group = await reparteix.importGroup(raw)
    await get().loadGroups()
    return group
  },
}))
