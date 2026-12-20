import { describe, it, expect, beforeEach, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { useStore } from './index'
import { db } from '../infra/db'
import { reparteix } from '../sdk'

beforeEach(async () => {
  await db.groups.clear()
  await db.expenses.clear()
  await db.payments.clear()
  await db.activity.clear()
  useStore.setState({
    groups: [],
    groupTotals: {},
    expenses: [],
    payments: [],
    currentGroupId: null,
  })
})

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function createGroupWithMembers(groupName: string, memberNames: string[]) {
  const { addGroup, addMember } = useStore.getState()
  const group = await addGroup(groupName)
  for (const name of memberNames) {
    await addMember(group.id, name)
  }
  return useStore.getState().groups.find((g) => g.id === group.id)!
}

// ─── Groups ───────────────────────────────────────────────────────────────────

describe('activity log', () => {
  it('registra activitat quan es crea i actualitza una despesa', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const expense = await reparteix.addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
    })

    await reparteix.updateExpense({ ...expense, description: 'Sopar final', amount: 80 })

    const activity = await reparteix.listActivity(group.id)
    expect(activity).toHaveLength(5)

    const updatedEntry = activity.find((entry) => entry.action === 'expense.updated')
    const createdEntry = activity.find((entry) => entry.action === 'expense.created')

    expect(updatedEntry).toBeTruthy()
    expect(updatedEntry?.before).toMatchObject({ description: 'Sopar', amount: 60 })
    expect(updatedEntry?.after).toMatchObject({ description: 'Sopar final', amount: 80 })
    expect(createdEntry).toBeTruthy()
  })

  it('registra activitat quan s’esborra un pagament', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const payment = await reparteix.addPayment({
      groupId: group.id,
      fromId: members[1].id,
      toId: members[0].id,
      amount: 30,
      date: '2024-01-16',
    })

    await reparteix.deletePayment(payment.id)

    const activity = await reparteix.listActivity(group.id)
    const deletedEntry = activity.find((entry) => entry.action === 'payment.deleted')

    expect(deletedEntry).toBeTruthy()
    expect(deletedEntry?.before).toMatchObject({ id: payment.id, amount: 30, deleted: false })
    expect(deletedEntry?.after).toMatchObject({ id: payment.id, amount: 30, deleted: true })
  })
})

describe('groups', () => {
  it("addGroup crea un grup i apareix a l'estat del store", async () => {
    const { addGroup } = useStore.getState()
    const group = await addGroup('Sopar')

    expect(group.name).toBe('Sopar')
    expect(group.id).toBeTruthy()

    const { groups } = useStore.getState()
    expect(groups).toHaveLength(1)
    expect(groups[0].id).toBe(group.id)
    expect(groups[0].name).toBe('Sopar')
  })

  it("updateGroup actualitza les dades del grup a l'estat", async () => {
    const { addGroup, updateGroup } = useStore.getState()
    const group = await addGroup('Original')

    await updateGroup(group.id, { name: 'Actualitzat', description: 'Nova desc', icon: '🏖️', currency: 'USD' })

    const { groups } = useStore.getState()
    const updated = groups.find((g) => g.id === group.id)!
    expect(updated.name).toBe('Actualitzat')
    expect(updated.description).toBe('Nova desc')
    expect(updated.icon).toBe('🏖️')
    expect(updated.currency).toBe('USD')
  })

  it('duplicateGroup crea un grup nou editable a partir d’un existent', async () => {
    const { addGroup, addMember, updateGroup, duplicateGroup } = useStore.getState()
    const source = await addGroup('Casa')
    await updateGroup(source.id, { description: 'Pis compartit', icon: '🏠', currency: 'GBP' })
    await addMember(source.id, 'Anna')
    await addMember(source.id, 'Bernat')

    const duplicate = await duplicateGroup(source.id, {
      name: 'Casa estiu',
      description: 'Vacances',
      icon: '🌴',
      currency: 'EUR',
      members: [{ name: 'Anna' }, { name: 'Clara' }],
    })

    const created = useStore.getState().groups.find((group) => group.id === duplicate.id)
    expect(created).toBeTruthy()
    expect(created?.name).toBe('Casa estiu')
    expect(created?.description).toBe('Vacances')
    expect(created?.icon).toBe('🌴')
    expect(created?.currency).toBe('EUR')
    expect(created?.members.filter((member) => !member.deleted).map((member) => member.name)).toEqual(['Anna', 'Clara'])
  })

  it("deleteGroup elimina el grup de l'estat", async () => {
    const { addGroup, deleteGroup } = useStore.getState()
    const group = await addGroup('Per esborrar')

    await deleteGroup(group.id)

    const { groups } = useStore.getState()
    expect(groups.find((g) => g.id === group.id)).toBeUndefined()
    expect(groups).toHaveLength(0)
  })

  it("setCurrentGroup actualitza currentGroupId a l'estat", async () => {
    const { addGroup, setCurrentGroup } = useStore.getState()
    const group = await addGroup('Grup')

    setCurrentGroup(group.id)
    expect(useStore.getState().currentGroupId).toBe(group.id)

    setCurrentGroup(null)
    expect(useStore.getState().currentGroupId).toBeNull()
  })
})

// ─── Members ──────────────────────────────────────────────────────────────────

describe('members', () => {
  it("addMember afegeix un membre i és visible als grups de l'estat", async () => {
    const { addGroup, addMember } = useStore.getState()
    const group = await addGroup('Grup')

    await addMember(group.id, 'Anna')

    const { groups } = useStore.getState()
    const updated = groups.find((g) => g.id === group.id)!
    expect(updated.members).toHaveLength(1)
    expect(updated.members[0].name).toBe('Anna')
  })

  it('removeMember elimina un membre del grup', async () => {
    const { addGroup, addMember, removeMember } = useStore.getState()
    const group = await addGroup('Grup')
    await addMember(group.id, 'Anna')

    const member = useStore.getState().groups.find((g) => g.id === group.id)!.members[0]
    await removeMember(group.id, member.id)

    const { groups } = useStore.getState()
    const updated = groups.find((g) => g.id === group.id)!
    // removeMember fa un soft-delete: el membre té deleted: true
    const activeMembers = updated.members.filter((m) => !m.deleted)
    expect(activeMembers).toHaveLength(0)
  })

  it("renameMember canvia el nom d'un membre", async () => {
    const { addGroup, addMember, renameMember } = useStore.getState()
    const group = await addGroup('Grup')
    await addMember(group.id, 'Anna')

    const member = useStore.getState().groups.find((g) => g.id === group.id)!.members[0]
    await renameMember(group.id, member.id, 'Anna M.')

    const { groups } = useStore.getState()
    const updated = groups.find((g) => g.id === group.id)!
    expect(updated.members[0].name).toBe('Anna M.')
  })
})

// ─── Expenses ─────────────────────────────────────────────────────────────────

describe('expenses', () => {
  async function seedSettledExpense() {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members
    const { addExpense, addPayment } = useStore.getState()

    await addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
    })

    await addPayment({
      groupId: group.id,
      fromId: members[1].id,
      toId: members[0].id,
      amount: 30,
      date: '2024-01-16',
    })

    return { group, members }
  }

  it('addExpense afegeix una despesa i actualitza expenses i groupTotals', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addExpense } = useStore.getState()
    const createdExpense = await addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
    })

    const { expenses, groupTotals } = useStore.getState()
    expect(createdExpense.id).toBe(expenses[0].id)
    expect(expenses).toHaveLength(1)
    expect(expenses[0].description).toBe('Sopar')
    expect(expenses[0].amount).toBe(60)
    expect(expenses[0].archived).toBe(false)
    expect(groupTotals[group.id]).toBe(60)
  })

  it('loadGroupData ordena les despeses del mateix dia per hora de creació descendent', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members
    const baseExpense = {
      groupId: group.id,
      amount: 10,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
      archived: false,
      deleted: false,
    }

    await db.expenses.bulkAdd([
      {
        ...baseExpense,
        id: 'expense-older',
        description: 'Primera',
        createdAt: '2024-01-15T09:00:00.000Z',
        updatedAt: '2024-01-15T09:00:00.000Z',
      },
      {
        ...baseExpense,
        id: 'expense-newer',
        description: 'Segona',
        createdAt: '2024-01-15T10:00:00.000Z',
        updatedAt: '2024-01-15T10:00:00.000Z',
      },
    ])

    await useStore.getState().loadGroupData(group.id)

    expect(useStore.getState().expenses.map((expense) => expense.id)).toEqual([
      'expense-newer',
      'expense-older',
    ])
  })

  it("updateExpense actualitza les dades de la despesa a l'estat", async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addExpense, updateExpense } = useStore.getState()
    await addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
    })

    const expense = useStore.getState().expenses[0]
    await updateExpense({ ...expense, description: 'Sopar actualitzat', amount: 80 })

    const { expenses } = useStore.getState()
    expect(expenses[0].description).toBe('Sopar actualitzat')
    expect(expenses[0].amount).toBe(80)
  })

  it("deleteExpense elimina la despesa de l'estat", async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addExpense, deleteExpense } = useStore.getState()
    await addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: members[0].id,
      splitAmong: members.map((m) => m.id),
      date: '2024-01-15',
    })

    const expenseId = useStore.getState().expenses[0].id
    await deleteExpense(expenseId)

    expect(useStore.getState().expenses).toHaveLength(0)
  })

  it('archiveAllSettledExpenses arxiva les despeses saldades i refresca la llista', async () => {
    const { group } = await seedSettledExpense()

    const archivedCount = await useStore.getState().archiveAllSettledExpenses(group.id)

    expect(archivedCount).toBe(1)
    expect(useStore.getState().expenses).toHaveLength(1)
    expect(useStore.getState().expenses[0].archived).toBe(true)
  })

  it('unarchiveExpense restaura una despesa arxivada a la vista activa', async () => {
    const { group } = await seedSettledExpense()
    await useStore.getState().archiveAllSettledExpenses(group.id)

    const archivedExpense = useStore.getState().expenses[0]
    await useStore.getState().unarchiveExpense(archivedExpense.id)

    expect(useStore.getState().expenses).toHaveLength(1)
    expect(useStore.getState().expenses[0].archived).toBe(false)
  })
})

// ─── Payments ─────────────────────────────────────────────────────────────────

it('retorna la despesa desada si fallen les lectures posteriors', async () => {
  const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
  const refresh = vi.spyOn(reparteix, 'listPayments').mockRejectedValueOnce(new Error('Read failed'))
  const groups = vi.spyOn(reparteix, 'listGroups').mockRejectedValueOnce(new Error('Read failed'))
  try {
    const saved = await useStore.getState().addExpense({
      groupId: group.id,
      description: 'Sopar',
      amount: 60,
      payerId: group.members[0].id,
      splitAmong: group.members.map((m) => m.id),
      date: '2024-01-15',
    })
    expect(await db.expenses.toArray()).toEqual([saved])
    expect(useStore.getState().expenses).toEqual([saved])
  } finally {
    refresh.mockRestore()
    groups.mockRestore()
  }
})

describe('payments', () => {
  it("addPayment afegeix un pagament visible a l'estat", async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addPayment } = useStore.getState()
    await addPayment({
      groupId: group.id,
      fromId: members[1].id,
      toId: members[0].id,
      amount: 30,
      date: '2024-01-20',
    })

    const { payments } = useStore.getState()
    expect(payments).toHaveLength(1)
    expect(payments[0].amount).toBe(30)
    expect(payments[0].fromId).toBe(members[1].id)
    expect(payments[0].toId).toBe(members[0].id)
  })

  it('manté el pagament desat si falla el refresc posterior', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const refresh = vi.spyOn(reparteix, 'listPayments').mockRejectedValueOnce(new Error('Read failed'))
    try {
      await useStore.getState().addPayment({
        groupId: group.id,
        fromId: group.members[1].id,
        toId: group.members[0].id,
        amount: 30,
        date: '2024-01-20',
      })

      expect(refresh).toHaveBeenCalledWith(group.id)
      const saved = await reparteix.listPayments(group.id)
      expect(saved).toHaveLength(1)
      expect(useStore.getState().payments).toEqual(saved)
    } finally {
      refresh.mockRestore()
    }
  })

  it("updatePayment actualitza el pagament a l'estat", async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addPayment, updatePayment } = useStore.getState()
    await addPayment({
      groupId: group.id,
      fromId: members[1].id,
      toId: members[0].id,
      amount: 30,
      date: '2024-01-20',
    })

    const payment = useStore.getState().payments[0]
    await updatePayment({ ...payment, amount: 42 })

    expect(useStore.getState().payments[0].amount).toBe(42)
  })

  it("deletePayment elimina el pagament de l'estat", async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const members = group.members

    const { addPayment, deletePayment } = useStore.getState()
    await addPayment({
      groupId: group.id,
      fromId: members[1].id,
      toId: members[0].id,
      amount: 30,
      date: '2024-01-20',
    })

    const paymentId = useStore.getState().payments[0].id
    await deletePayment(paymentId)

    expect(useStore.getState().payments).toHaveLength(0)
  })

  it('retira el pagament eliminat si falla el refresc posterior', async () => {
    const group = await createGroupWithMembers('Viatge', ['Anna', 'Bernat'])
    const { addPayment, deletePayment } = useStore.getState()
    await addPayment({
      groupId: group.id,
      fromId: group.members[1].id,
      toId: group.members[0].id,
      amount: 30,
      date: '2024-01-20',
    })
    const { id } = useStore.getState().payments[0]
    const refresh = vi.spyOn(reparteix, 'listPayments').mockRejectedValueOnce(new Error('Read failed'))
    try {
      await deletePayment(id)
      expect(useStore.getState().payments).toEqual([])
      expect(await reparteix.listPayments(group.id)).toEqual([])
    } finally {
      refresh.mockRestore()
    }
  })
})

// ─── Integration flow ─────────────────────────────────────────────────────────

describe('integration flow', () => {
  it('flux complet: crear grup → afegir despesa → veure balanços', async () => {
    // 1. Crear grup i membres
    const { addGroup, addMember, addExpense, loadGroupData } = useStore.getState()
    const group = await addGroup('Viatge BCN')

    await addMember(group.id, 'Anna')
    await addMember(group.id, 'Bernat')
    await addMember(group.id, 'Clara')

    const updatedGroup = useStore.getState().groups.find((g) => g.id === group.id)!
    const members = updatedGroup.members
    const anna = members.find((m) => m.name === 'Anna')!
    const bernat = members.find((m) => m.name === 'Bernat')!
    const allIds = members.map((m) => m.id)

    // 2. Carregar dades del grup
    await loadGroupData(group.id)

    // 3. Afegir despeses
    await addExpense({
      groupId: group.id,
      description: 'Hotel',
      amount: 90,
      payerId: anna.id,
      splitAmong: allIds,
      date: '2024-06-01',
    })

    await addExpense({
      groupId: group.id,
      description: 'Restaurant',
      amount: 60,
      payerId: bernat.id,
      splitAmong: allIds,
      date: '2024-06-02',
    })

    // 4. Verificar despeses a l'estat
    const { expenses, groupTotals } = useStore.getState()
    expect(expenses).toHaveLength(2)
    expect(groupTotals[group.id]).toBe(150)

    // 5. Verificar balanços via SDK
    const balances = await reparteix.getBalances(group.id)
    expect(balances).toHaveLength(3)

    const totalBalance = balances.reduce((sum, b) => sum + b.total, 0)
    expect(Math.abs(totalBalance)).toBeLessThan(0.01) // allow floating-point rounding errors

    // Anna ha pagat 90, part proporcional 50 → balanç positiu
    const annaBalance = balances.find((b) => b.memberId === anna.id)!
    expect(annaBalance.total).toBeGreaterThan(0)

    // 6. Verificar liquidacions via SDK
    const settlements = await reparteix.getSettlements(group.id)
    expect(settlements.length).toBeGreaterThan(0)
  })
})

// ─── Archive / Unarchive ──────────────────────────────────────────────────────

describe('arxivat de grups', () => {
  it('archiveGroup marca el grup com arxivat', async () => {
    const { addGroup, archiveGroup } = useStore.getState()
    const group = await addGroup('Grup a arxivar')

    await archiveGroup(group.id)

    const { groups } = useStore.getState()
    const archived = groups.find((g) => g.id === group.id)!
    expect(archived.archived).toBe(true)
  })

  it('unarchiveGroup torna a activar el grup', async () => {
    const { addGroup, archiveGroup, unarchiveGroup } = useStore.getState()
    const group = await addGroup('Grup arxivat')

    await archiveGroup(group.id)
    await unarchiveGroup(group.id)

    const { groups } = useStore.getState()
    const unarchived = groups.find((g) => g.id === group.id)!
    expect(unarchived.archived).toBe(false)
  })

  it('addExpense llança error si el grup és arxivat', async () => {
    const group = await createGroupWithMembers('Grup arxivat', ['Anna', 'Bernat'])
    const members = group.members

    const { archiveGroup, addExpense } = useStore.getState()
    await archiveGroup(group.id)

    await expect(
      addExpense({
        groupId: group.id,
        description: 'Sopar',
        amount: 60,
        payerId: members[0].id,
        splitAmong: members.map((m) => m.id),
        date: '2024-01-15',
      }),
    ).rejects.toThrow('Cannot modify an archived group')
  })

  it('addMember llança error si el grup és arxivat', async () => {
    const { addGroup, archiveGroup, addMember } = useStore.getState()
    const group = await addGroup('Grup arxivat')
    await archiveGroup(group.id)

    await expect(addMember(group.id, 'Anna')).rejects.toThrow(
      'Cannot modify an archived group',
    )
  })

  it('updateGroup llança error si el grup és arxivat', async () => {
    const { addGroup, archiveGroup, updateGroup } = useStore.getState()
    const group = await addGroup('Grup arxivat')
    await archiveGroup(group.id)

    await expect(updateGroup(group.id, { name: 'Nou nom' })).rejects.toThrow(
      'Cannot modify an archived group',
    )
  })

  it('grups arxivats es separen dels actius a la llista', async () => {
    const { addGroup, archiveGroup } = useStore.getState()
    const active = await addGroup('Actiu')
    const toArchive = await addGroup('Per arxivar')

    await archiveGroup(toArchive.id)

    const { groups } = useStore.getState()
    const activeGroups = groups.filter((g) => !g.archived)
    const archivedGroups = groups.filter((g) => g.archived)

    expect(activeGroups.some((g) => g.id === active.id)).toBe(true)
    expect(archivedGroups.some((g) => g.id === toArchive.id)).toBe(true)
    expect(activeGroups.some((g) => g.id === toArchive.id)).toBe(false)
  })
})
