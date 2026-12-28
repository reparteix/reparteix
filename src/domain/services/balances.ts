import type { Expense, Payment } from '../entities'
import { assertMoneyAmount, decimalParts, fromMinorUnits, toMinorUnits } from './money'

export interface Balance {
  memberId: string
  total: number
}

export interface Settlement {
  fromId: string
  toId: string
  amount: number
}

/** Allocate exact units by largest remainder; ties follow the recorded participant order. */
function allocate(total: bigint, weights: bigint[]): bigint[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0n)
  if (sum === 0n) return allocate(total, weights.map(() => 1n))
  const products = weights.map(weight => total * weight)
  const shares = products.map(product => product / sum)
  let remaining = total - shares.reduce((acc, share) => acc + share, 0n)
  const order = products.map((product, index) => ({ index, remainder: product % sum }))
    .sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)
  for (const { index } of order) {
    if (remaining === 0n) break
    shares[index]++
    remaining--
  }
  return shares
}

function expenseShareUnits(expense: Expense, currency: string) {
  const { splitType, splitProportions, splitFixedAmounts } = expense
  const ids = [...new Set(expense.splitAmong)]
  if (ids.length === 0) return new Map<string, bigint>()
  const total = toMinorUnits(expense.amount, currency)
  let weights = ids.map(() => 1n)
  if (splitType === 'proportional' && splitProportions) {
    const parts = ids.map(id => {
      const weight = splitProportions[id] ?? 1
      return decimalParts(Number.isFinite(weight) && weight > 0 ? weight : 1)
    })
    const minExponent = Math.min(...parts.map(part => part.exponent))
    weights = parts.map(({ coefficient, exponent }) => coefficient * 10n ** BigInt(exponent - minExponent))
  } else if (splitType === 'fixed' && splitFixedAmounts) {
    // When the fixed amounts sum to the total (mandatory for new records)
    // these weights produce those amounts exactly. Legacy mismatches are
    // normalized proportionally for calculation, without modifying storage.
    weights = ids.map(id => toMinorUnits(Math.max(0, splitFixedAmounts[id] ?? 0), currency))
  }
  const shares = allocate(total, weights)
  return new Map(ids.map((id, index) => [id, shares[index]]))
}

export function validateExpenseMoney(expense: Pick<Expense, 'amount' | 'splitType' | 'splitAmong' | 'splitFixedAmounts'>, currency = 'EUR') {
  assertMoneyAmount(expense.amount, currency)
  if (expense.splitType !== 'fixed') return
  const total = expense.splitAmong.reduce((sum, id) => {
    const amount = expense.splitFixedAmounts?.[id] ?? Number.NaN
    assertMoneyAmount(amount, currency, true)
    return sum + toMinorUnits(amount, currency)
  }, 0n)
  if (total !== toMinorUnits(expense.amount, currency)) throw new Error('Fixed shares must match the expense amount.')
}

export function computeExpenseShares(expense: Expense, currency = 'EUR'): Record<string, number> {
  return Object.fromEntries([...expenseShareUnits(expense, currency)].map(([id, units]) => [id, fromMinorUnits(units, currency)]))
}

/** Positive balances are creditors; negative balances owe money. */
export function calculateBalances(
  memberIds: string[],
  expenses: Expense[],
  payments: Payment[],
  currency = 'EUR',
): Balance[] {
  const balanceMap = new Map(memberIds.map(id => [id, 0n]))
  function add(id: string, units: bigint) {
    balanceMap.set(id, (balanceMap.get(id) ?? 0n) + units)
  }

  for (const expense of expenses) {
    if (expense.deleted) continue
    const shares = expenseShareUnits(expense, currency)
    if (shares.size === 0) continue
    add(expense.payerId, toMinorUnits(expense.amount, currency))
    for (const [memberId, units] of shares) add(memberId, -units)
  }
  for (const payment of payments) {
    if (payment.deleted) continue
    const amount = toMinorUnits(payment.amount, currency)
    add(payment.fromId, amount)
    add(payment.toId, -amount)
  }
  return memberIds.map(memberId => ({ memberId, total: fromMinorUnits(balanceMap.get(memberId)!, currency) }))
}

export function isExpenseArchivable(expense: Expense, balances: Balance[], currency = 'EUR'): boolean {
  const involvedIds = new Set([expense.payerId, ...expense.splitAmong])
  return balances.every(balance => !involvedIds.has(balance.memberId) || toMinorUnits(balance.total, currency) === 0n)
}

export function settlementSides(balances: Balance[], currency: string) {
  const creditors: { id: string; units: bigint }[] = []
  const debtors: { id: string; units: bigint }[] = []
  for (const { memberId, total } of balances) {
    const units = toMinorUnits(total, currency)
    if (units > 0n) creditors.push({ id: memberId, units })
    else if (units < 0n) debtors.push({ id: memberId, units: -units })
  }
  return { creditors, debtors }
}

/** Suggested settlement by greedy matching, not a global minimum guarantee. */
export function calculateSettlements(balances: Balance[], currency = 'EUR'): Settlement[] {
  const { creditors, debtors } = settlementSides(balances, currency)
  creditors.sort((a, b) => a.units > b.units ? -1 : a.units < b.units ? 1 : 0)
  debtors.sort((a, b) => a.units > b.units ? -1 : a.units < b.units ? 1 : 0)
  const settlements: Settlement[] = []
  let i = 0, j = 0
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i], debtor = debtors[j]
    const units = creditor.units < debtor.units ? creditor.units : debtor.units
    settlements.push({ fromId: debtor.id, toId: creditor.id, amount: fromMinorUnits(units, currency) })
    creditor.units -= units
    debtor.units -= units
    if (creditor.units === 0n) i++
    if (debtor.units === 0n) j++
  }
  return settlements
}
