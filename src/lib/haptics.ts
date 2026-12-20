const preferenceKey = 'reparteix-settlement-haptics'

export function settlementHapticsEnabled() {
  try {
    return localStorage.getItem(preferenceKey) !== 'off'
  } catch {
    return false
  }
}

export function setSettlementHapticsEnabled(enabled: boolean) {
  try {
    localStorage.setItem(preferenceKey, enabled ? 'on' : 'off')
    return true
  } catch {
    return false
  }
}

export function vibrateSettledGroup() {
  if (typeof navigator.vibrate !== 'function' || !settlementHapticsEnabled()) return
  try {
    navigator.vibrate(25)
  } catch {
    // Haptics are optional, even if a browser exposes the API.
  }
}
