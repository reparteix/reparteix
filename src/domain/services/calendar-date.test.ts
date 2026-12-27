import { describe, expect, it } from 'vitest'
import { parseCalendarDate } from './calendar-date'

describe('parseCalendarDate', () => {
  it('keeps the original calendar day including valid leap days', () => {
    expect(parseCalendarDate('2024-02-29')?.toISOString()).toBe('2024-02-29T00:00:00.000Z')
  })

  it.each(['', 'no-date', '2026-07-18T12:00:00Z', '2026-02-29', '2026-01-00', '2026-13-01'])(
    'returns null for %s',
    (value) => expect(parseCalendarDate(value)).toBeNull(),
  )
})
