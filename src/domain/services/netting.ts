import type { Balance } from './balances'
import { calculateSettlements, settlementSides, type Settlement } from './balances'
import { fromMinorUnits } from './money'

export interface NettingResult {
  /** Naive settlements: each debtor pays each creditor proportionally. */
  naive: Settlement[]
  /** Minimized settlements using greedy matching. */
  minimized: Settlement[]
  /** Number of naive transfers. */
  naiveCount: number
  /** Number of minimized transfers. */
  minimizedCount: number
  /** Absolute reduction in number of transfers. */
  savedTransfers: number
  /** Percentage reduction (0–100). */
  reductionPercent: number
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Proportional baseline, clamped to the remaining credit and debit of each party. */
export function naiveSettlements(balances: Balance[], currency = 'EUR'): Settlement[] {
  const { creditors, debtors } = settlementSides(balances, currency)
  const settlements: Settlement[] = []
  let remainingCredit = creditors.reduce((sum, creditor) => sum + creditor.units, 0n)
  for (const debtor of debtors) {
    let remainingDebit = debtor.units
    let rowCredit = remainingCredit
    for (const creditor of creditors) {
      if (remainingDebit === 0n || rowCredit === 0n) break
      const available = creditor.units
      const proportional = remainingDebit * available / rowCredit
      rowCredit -= available
      if (proportional === 0n) continue
      const units = proportional < available ? proportional : available
      settlements.push({ fromId: debtor.id, toId: creditor.id, amount: fromMinorUnits(units, currency) })
      creditor.units -= units
      remainingDebit -= units
      remainingCredit -= units
    }
  }
  return settlements
}

/**
 * Calculate netting result: compare naive vs minimized settlements.
 * Pure function — no side effects.
 */
export function calculateNetting(balances: Balance[], currency = 'EUR'): NettingResult {
  const naive = naiveSettlements(balances, currency)
  const minimized = calculateSettlements(balances, currency)

  const naiveCount = naive.length
  const minimizedCount = minimized.length
  const savedTransfers = Math.max(0, naiveCount - minimizedCount)
  const reductionPercent =
    naiveCount > 0
      ? Math.min(100, Math.max(0, round2((savedTransfers / naiveCount) * 100)))
      : 0

  return {
    naive,
    minimized,
    naiveCount,
    minimizedCount,
    savedTransfers,
    reductionPercent,
  }
}
