export function AndroidSyncHelp() {
  // The Android device may be hosting while the other device reports the failure.
  const isAndroid = /Android/i.test(navigator.userAgent)

  return (
    <details open={isAndroid} className="rounded-xl border bg-muted/30 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Sincronitzes per Wi-Fi amb Android?</summary>
      <p className="mt-2">
        Si els dos dispositius són a la mateixa Wi-Fi, obre <strong>Configuració → Aplicacions → Chrome → Permisos</strong> a Android.
        Si fas servir un altre navegador, tria’l en lloc de Chrome.
      </p>
      <p className="mt-2">Si hi apareix <strong>Dispositius propers</strong>, selecciona <strong>Permet</strong> i torna a sincronitzar.</p>
    </details>
  )
}
