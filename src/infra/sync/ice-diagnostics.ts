/** Only return categories, never addresses, ports, credentials or raw SDP. */
function candidateTypes(description: RTCSessionDescription | null): string {
  const types = new Set<string>()
  for (const line of description?.sdp.split(/\r?\n/) ?? []) {
    if (!line.startsWith('a=candidate:')) continue
    const [, , , , address, , , type] = line.split(/\s+/)
    if (type === 'host' && address) {
      types.add(address.endsWith('.local') ? 'mDNS' : address.includes(':') ? 'IPv6' : 'IPv4')
    } else if (type === 'srflx' || type === 'relay' || type === 'prflx') {
      types.add(type)
    }
  }
  return [...types].join(', ') || '—'
}

function pairLines(report: RTCStatsReport): string[] {
  function typeFor(id: string) {
    const type = report.get(id)?.candidateType
    return ['host', 'srflx', 'prflx', 'relay'].includes(type) ? type : '?'
  }

  const lines: string[] = []
  report.forEach((pair: RTCIceCandidatePairStats) => {
    if (pair.type !== 'candidate-pair') return
    const counts = [pair.requestsSent, pair.requestsReceived, pair.responsesSent, pair.responsesReceived]
      .map(count => typeof count === 'number' ? count : '—')
    lines.push(
      `${typeFor(pair.localCandidateId)} → ${typeFor(pair.remoteCandidateId)} · ${pair.state}\n` +
      `  Peticions ↑${counts[0]} ↓${counts[1]} · Respostes ↑${counts[2]} ↓${counts[3]}`,
    )
  })
  return lines
}

/** Capture the last attempt before PeerJS tears down failed connections. */
export function observeIce(
  pc: RTCPeerConnection,
  timeoutMs: number,
  publish: (summary: string) => void,
): () => void {
  const time = new Date().toISOString().slice(11, 19)
  let pairs: string[] = []
  const errors = new Set<number>()
  let stopped = false
  let reading = false

  function emit() {
    if (stopped) return
    const role = pc.localDescription?.type === 'offer' ? 'Oferta' : pc.remoteDescription?.type === 'offer' ? 'Resposta' : 'Inici'
    publish([
      `WebRTC · ${role} · ${time} UTC`,
      `ICE ${pc.iceConnectionState} · Connexió ${pc.connectionState}`,
      `Candidats locals · ${candidateTypes(pc.localDescription)}`,
      `Candidats remots · ${candidateTypes(pc.remoteDescription)}`,
      ...(errors.size ? [`Errors ICE · ${[...errors].join(', ')}`] : []),
      ...(pairs.length ? pairs : ['Cap parell de candidats observat']),
    ].join('\n'))
  }

  async function sample() {
    if (reading || stopped) return
    reading = true
    try {
      const current = pairLines(await pc.getStats())
      // Browsers can drop every pair when the last connectivity check fails.
      if (current.length) pairs = current
    } catch {
      // State and candidate types remain useful if getStats is unavailable.
    } finally {
      reading = false
    }
    emit()
  }

  function onError(event: RTCPeerConnectionIceErrorEvent) {
    if (Number.isInteger(event.errorCode)) errors.add(event.errorCode)
    emit()
  }

  const poll = setInterval(sample, 1000)
  const deadline = setTimeout(stop, timeoutMs)
  function stop() {
    if (stopped) return
    stopped = true
    clearInterval(poll)
    clearTimeout(deadline)
    pc.removeEventListener('icecandidateerror', onError)
    pc.removeEventListener('iceconnectionstatechange', emit)
    pc.removeEventListener('connectionstatechange', emit)
  }
  pc.addEventListener('icecandidateerror', onError)
  pc.addEventListener('iceconnectionstatechange', emit)
  pc.addEventListener('connectionstatechange', emit)
  void sample()
  return stop
}
