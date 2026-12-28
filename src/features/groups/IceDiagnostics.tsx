import { useState } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function IceDiagnostics({ summary }: { summary: string | null }) {
  const [copied, setCopied] = useState<boolean | null>(null)

  async function copy() {
    if (!summary) return
    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <details className="rounded-xl border px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Diagnòstic WebRTC</summary>
      {summary ? (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-muted-foreground">
            Últim intent en aquest dispositiu. ↑ enviades · ↓ rebudes · — sense dades.
          </p>
          <pre className="max-h-80 select-text overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-muted p-2 text-xs">{summary}</pre>
          <p className="text-xs text-muted-foreground">
            El text copiat inclou les IP locals i públiques i els ports que mostra el navegador.
          </p>
          <Button type="button" variant="outline" onClick={copy}>
            <Copy aria-hidden="true" />
            Copiar diagnòstic
          </Button>
          <p role="status" className="text-xs text-muted-foreground">
            {copied === true && 'Resum copiat al porta-retalls.'}
            {copied === false && 'Selecciona el resum i copia’l manualment.'}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Encara no s’ha iniciat cap connexió WebRTC.</p>
      )}
    </details>
  )
}
