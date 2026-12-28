interface Candidate {
  candidateType?: string
  address?: string
  ip?: string
  port?: number
  protocol?: string
  priority?: number
}

/** Format only the network endpoint. Never copy raw SDP, ICE credentials or stats IDs. */
function endpoint(candidate?: Candidate): string {
  if (!candidate) return '—'
  const { candidateType, port, priority } = candidate
  const type = candidateType && ['host', 'srflx', 'prflx', 'relay'].includes(candidateType) ? candidateType : '?'
  const transport = candidate.protocol?.toUpperCase()
  const protocol = transport === 'UDP' || transport === 'TCP' ? transport : '?'
  const address = candidate.address || candidate.ip || ''
  let host = '—'
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(address) || /^[\w.-]+\.local$/i.test(address)) {
    host = address
  } else if (address.includes(':') && /^[\da-f:.]+$/i.test(address)) {
    host = `[${address}]`
  }
  const socket = `${host}:${Number.isInteger(port) ? port : '—'}`
  return `${type} ${protocol} ${socket} · prioritat ${Number.isInteger(priority) ? priority : '—'}`
}

function candidateList(description: RTCSessionDescription | null): string {
  const candidates = new Set<string>()
  for (const line of description?.sdp.split(/\r?\n/) ?? []) {
    if (!line.startsWith('a=candidate:')) continue
    const [, , protocol, priority, address, port, typ, candidateType] = line.split(/\s+/)
    if (typ !== 'typ' || !candidateType) continue
    candidates.add(endpoint({ candidateType, protocol, priority: Number(priority), address, port: Number(port) }))
  }
  return candidates.size ? `\n  ${[...candidates].join('\n  ')}` : ' · —'
}

function pairLines(report: RTCStatsReport): string[] {
  const lines: string[] = []
  report.forEach((pair: RTCIceCandidatePairStats & { priority?: number }) => {
    if (pair.type !== 'candidate-pair') return
    const counts = [pair.requestsSent, pair.requestsReceived, pair.responsesSent, pair.responsesReceived]
      .map(count => typeof count === 'number' ? count : '—')
    const local = endpoint(report.get(pair.localCandidateId))
    const remote = endpoint(report.get(pair.remoteCandidateId))
    const priority = Number.isInteger(pair.priority) ? ` · prioritat ${pair.priority}` : ''
    lines.push(
      `Parell · ${pair.state}${priority}\n` +
      `  Local · ${local}\n  Remot · ${remote}\n` +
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
      `Candidats locals${candidateList(pc.localDescription)}`,
      `Candidats remots${candidateList(pc.remoteDescription)}`,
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
