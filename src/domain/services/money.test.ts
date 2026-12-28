import { describe, expect, it } from 'vitest'
import { assertMoneyAmount, moneyDigits, moneyStep, fromMinorUnits, toMinorUnits } from './money'

describe('money precision', () => {
  it('uses the minor units for recognized currencies and preserves the display scale for legacy codes', () => {
    expect(moneyDigits('ZZZ')).toBe(2)
    expect(moneyStep('JPY')).toBe(1)
    expect(moneyStep('KWD')).toBe(0.001)
    expect(() => assertMoneyAmount(10, 'ZZZ')).toThrow('Unsupported currency')
  })

  it('rejects invalid numbers and decimals at entry; never silently saves them as zero', () => {
    for (const value of [0, -1, 0.001, Infinity, Number.MAX_SAFE_INTEGER]) {
      expect(() => assertMoneyAmount(value, 'EUR')).toThrow('Invalid amount')
    }
    expect(() => assertMoneyAmount(0.5, 'JPY')).toThrow('Invalid amount')
    expect(() => assertMoneyAmount(0.001, 'KWD')).not.toThrow()
    expect(() => assertMoneyAmount(0, 'EUR', true)).not.toThrow()
  })

  it('normalizes legacy values only for calculation and avoids binary rounding errors', () => {
    expect(toMinorUnits(1.005)).toBe(100n)
    expect(toMinorUnits(-1.015)).toBe(-102n)
    expect(toMinorUnits(1e-8)).toBe(0n)
    expect(toMinorUnits(Number.NaN)).toBe(0n)
    expect(fromMinorUnits(114n)).toBe(1.14)
  })
})
