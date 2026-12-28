import { useState } from 'react'
import { Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { requestLanPermission, type LanPermissionResult } from '@/lib/lan-permission'

const messages = {
  pending: 'Esperant la resposta del navegador…',
  granted: 'Permís concedit. Ja pots iniciar o tornar a intentar la sincronització.',
  denied: 'Permís denegat. Pots continuar amb la sincronització habitual.',
  unavailable: 'El micròfon no està disponible. Pots continuar amb la sincronització habitual.',
}

export function LanPermission() {
  const [status, setStatus] = useState<LanPermissionResult | 'pending' | null>(null)

  async function handleRequest() {
    setStatus('pending')
    setStatus(await requestLanPermission())
  }

  return (
    <details className="rounded-xl border px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Millorar la connexió local (opcional)</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          Si la sincronització falla a la mateixa Wi-Fi, el permís de micròfon pot ajudar
          Chrome a compartir la IP local amb el servidor PeerJS i l’altre dispositiu.
        </p>
        <p>
          Si cal, Reparteix activa el micròfon un instant i l’atura immediatament.
          No grava ni envia àudio. Pots revocar el permís als ajustos del lloc web.
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-auto whitespace-normal text-foreground"
          onClick={handleRequest}
          disabled={status === 'pending'}
        >
          <Mic aria-hidden="true" />
          Demanar permís de micròfon
        </Button>
        <p role="status">{status && messages[status]}</p>
      </div>
    </details>
  )
}
