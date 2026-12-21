# Tema visual de Reparteix

El logotip és el **bitllet amb ales** de `public/favicon.svg`. La landing utilitza el mateix SVG. Les superfícies de treball són neutres, les capçaleres són indi i l’acció principal té sempre un estil comú.

## Paleta de marca compartida

La font és [`src/brand.css`](../src/brand.css). El repo estàtic de la landing en publica una còpia idèntica a `assets/brand.css`; si es modifica, s’actualitzen totes dues còpies. No es carrega CSS des de l’altre domini.

| Token | Valor | Funció |
| --- | --- | --- |
| `--brand` | `#383390` | Acció principal en clar i inici del degradat. |
| `--brand-strong` | `#28236D` | Hover en clar, final del degradat i text en la variant inversa. |
| `--brand-deep` | `#19163F` | Text sobre botó clar en fosc i final del degradat en fosc. |
| `--brand-wash` | `#EFEDFF` | Tints i variant inversa del botó sobre una capçalera índia. |
| `--brand-light` | `#C3BBFF` | Acció principal a l’app en fosc. |
| `--brand-light-hover` | `#D9D5FF` | Hover de l’acció principal a l’app en fosc. |

## Regles d’ús

- **Acció principal:** `Button` per defecte a l’app i `.button` a la landing. Crear, desar, sincronitzar i registrar un pagament són la mateixa mena d’acció, no botons amb colors propis. A la franja índia de la landing s’usa el botó invers (`brand-wash` amb text `brand-strong`), perquè destaqui sobre el fons de marca.
- **Acció secundària:** neutra, de contorn o sense farciment. Cancel·lar, tornar i tancar no competeixen amb l’acció principal.
- **Estats a l’app:** `success` (verd: `#166534` / `#86EFAC`) per a confirmacions i saldos positius; `warning` (ambre: `#854D0E` / `#FDE68A`) per a pendents i avisos; `destructive` (vermell: `#B91C1C` / `#FCA5A5`) per a eliminació, errors i saldos negatius. Els valors són clar / fosc. Els estats també s’expressen amb text, signe o icona. Els colors dels membres identifiquen persones, no estats.
- **Temes:** l’app ofereix clar, fosc i sistema. La landing conserva el tema clar; comparteix accents amb l’app sense replicar la interfície de treball.

En revisar un canvi, verificar el botó per defecte i amb hover (text ≥ 4,5:1), el focus i el contrast dels estats en clar i fosc. Els colors funcionals s’assignen a través de [`src/index.css`](../src/index.css), no amb valors puntuals als botons.
