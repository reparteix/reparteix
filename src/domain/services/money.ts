const supportedCurrencies = new Set(Intl.supportedValuesOf('currency'))
const digitsByCurrency = new Map<string, number>()

/** ISO minor-unit digits; unknown codes in historical data retain the old scale. */
export function moneyDigits(currency = 'EUR'): number {
  const cached = digitsByCurrency.get(currency)
  if (cached !== undefined) return cached
  const digits = supportedCurrencies.has(currency)
    ? new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
    : 2
  digitsByCurrency.set(currency, digits)
  return digits
}

export function assertCurrency(currency: string): void {
  if (!supportedCurrencies.has(currency)) throw new Error('Unsupported currency: ' + currency)
}

/** Extract decimal digits from the exact string representation, including exponent notation. */
export function decimalParts(value: number): { coefficient: bigint; exponent: number } {
  const [mantissa, exponent = '0'] = value.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  return { coefficient: BigInt(whole + fraction), exponent: Number(exponent) - fraction.length }
}

export function toMinorUnits(value: number, currency = 'EUR'): bigint {
  if (!Number.isFinite(value)) return 0n
  const { coefficient, exponent } = decimalParts(Math.abs(value))
  const power = exponent + moneyDigits(currency)
  let units: bigint
  if (power >= 0) units = coefficient * 10n ** BigInt(power)
  else {
    const divisor = 10n ** BigInt(-power)
    // Only legacy values need rounding. Ties go to the even unit; the
    // stored records are unchanged.
    const quotient = coefficient / divisor
    const twiceRemainder = (coefficient % divisor) * 2n
    units = twiceRemainder > divisor || (twiceRemainder === divisor && quotient % 2n === 1n)
      ? quotient + 1n : quotient
  }
  return value < 0 ? -units : units
}

export function fromMinorUnits(units: bigint, currency = 'EUR'): number {
  return Number(units) / 10 ** moneyDigits(currency)
}

export function isMoneyAmount(value: number, currency = 'EUR', allowZero = false): boolean {
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) return false
  const units = toMinorUnits(value, currency)
  return units <= BigInt(Number.MAX_SAFE_INTEGER) && fromMinorUnits(units, currency) === value
}

export function assertMoneyAmount(value: number, currency = 'EUR', allowZero = false): void {
  assertCurrency(currency)
  if (!isMoneyAmount(value, currency, allowZero)) {
    throw new Error(`Invalid amount for ${currency}: use at most ${moneyDigits(currency)} decimal places and a positive amount`)
  }
}

export function moneyStep(currency = 'EUR'): number {
  return 10 ** -moneyDigits(currency)
}
