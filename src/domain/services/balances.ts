import type { Expense, Payment } from '../entities'

export interface Balance {
  memberId: string
  total: number
}

export interface Settlement {
  fromId: string
  toId: string
  amount: number
}

/** Total amount to actually transfer, using the same settlement list as the UI. */
export function getSettlementTotal(settlements: readonly Settlement[]): number {
  return settlements.reduce((cents, settlement) => cents + Math.round(settlement.amount * 100), 0) / 100
}

/**
 * Compute the share owed by each member for a given expense.
 * Returns a map of memberId → share amount.
 */
export function computeExpenseShares(expense: Expense): Record<string, number> {
  const { amount, splitAmong, splitType, splitProportions, splitFixedAmounts } =
    expense

  if (splitType === 'proportional' && splitProportions) {
    const totalWeight = splitAmong.reduce(
      (sum, id) => sum + (splitProportions[id] ?? 1),
      0,
    )
    return Object.fromEntries(
      splitAmong.map((id) => {
        const weight = splitProportions[id] ?? 1
        const share = totalWeight > 0 ? amount * (weight / totalWeight) : 0
        return [id, share]
      }),
    )
  }

  if (splitType === 'fixed' && splitFixedAmounts) {
    return Object.fromEntries(
      splitAmong.map((id) => [id, splitFixedAmounts[id] ?? 0]),
    )
  }

  // Default: equal split
  const sharePerPerson = amount / splitAmong.length
  return Object.fromEntries(splitAmong.map((id) => [id, sharePerPerson]))
}

/**
 * Calculate the net balance for each member.
 * Positive = is owed money (creditor), Negative = owes money (debtor).
 */
export function calculateBalances(
  memberIds: string[],
  expenses: Expense[],
  payments: Payment[],
): Balance[] {
  const balanceMap = new Map<string, number>()

  for (const id of memberIds) {
    balanceMap.set(id, 0)
  }

  for (const expense of expenses) {
    if (expense.deleted) continue

    // Payer paid for everyone, so they are owed
    balanceMap.set(
      expense.payerId,
      (balanceMap.get(expense.payerId) ?? 0) + expense.amount,
    )

    // Each person who benefited owes their share
    const shares = computeExpenseShares(expense)
    for (const memberId of expense.splitAmong) {
      balanceMap.set(
        memberId,
        (balanceMap.get(memberId) ?? 0) - (shares[memberId] ?? 0),
      )
    }
  }

  // Payments: from pays to
  for (const payment of payments) {
    if (payment.deleted) continue
    balanceMap.set(
      payment.fromId,
      (balanceMap.get(payment.fromId) ?? 0) + payment.amount,
    )
    balanceMap.set(
      payment.toId,
      (balanceMap.get(payment.toId) ?? 0) - payment.amount,
    )
  }

  return memberIds.map((id) => ({
    memberId: id,
    total: Math.round((balanceMap.get(id) ?? 0) * 100) / 100,
  }))
}

/**
 * Determine whether an expense can be archived.
 * An expense is archivable when all members involved (payer + splitAmong)
 * have a net group balance of 0.
 */
export function isExpenseArchivable(expense: Expense, balances: Balance[]): boolean {
  const involvedIds = new Set([expense.payerId, ...expense.splitAmong])
  return [...involvedIds].every((id) => {
    const balance = balances.find((b) => b.memberId === id)
    return balance === undefined || Math.abs(balance.total) < 0.01
  })
}

/**
 * Minimize settlements using greedy matching.
 * Returns a list of transfers that settle all debts.
 */
export function calculateSettlements(balances: Balance[]): Settlement[] {
  const creditors: { id: string; amount: number }[] = []
  const debtors: { id: string; amount: number }[] = []

  for (const b of balances) {
    if (b.total > 0.01) {
      creditors.push({ id: b.memberId, amount: b.total })
    } else if (b.total < -0.01) {
      debtors.push({ id: b.memberId, amount: -b.total })
    }
  }

  // Sort descending by amount for greedy matching
  creditors.sort((a, b) => b.amount - a.amount)
  debtors.sort((a, b) => b.amount - a.amount)

  const settlements: Settlement[] = []
  let i = 0
  let j = 0

  while (i < creditors.length && j < debtors.length) {
    const amount = Math.min(creditors[i].amount, debtors[j].amount)
    if (amount > 0.01) {
      settlements.push({
        fromId: debtors[j].id,
        toId: creditors[i].id,
        amount: Math.round(amount * 100) / 100,
      })
    }
    creditors[i].amount -= amount
    debtors[j].amount -= amount

    if (creditors[i].amount < 0.01) i++
    if (debtors[j].amount < 0.01) j++
  }

  return settlements
}
