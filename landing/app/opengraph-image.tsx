import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { RETRO_MARK } from '@/components/kixi';

export const alt = 'Kixi: simulações de provas reais da escola, correção com explicação e salas de prova.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/* Cores do design system (design-system/tokens.css). A imagem é gerada fora do browser,
   por isso não lê as variáveis CSS: os valores ficam aqui, iguais aos tokens. */
const PRIMARY = '#1f5a2c';
const FOREGROUND = '#121c15';
const MUTED_FOREGROUND = '#617066';

/** Cartão para partilhas: texto à esquerda e, à direita, o recorte da aluna sobre o verde da marca.
 *  Foto: Daniel Banks, Pexels (Pexels License), fundo removido. Ver public/img/CREDITOS.md. */
export default async function Image() {
  const sans = await readFile(join(process.cwd(), 'assets/og/plus-jakarta-sans-700.ttf'));
  const foto = await readFile(join(process.cwd(), 'assets/og/aluno-recorte.png'));
  const src = `data:image/png;base64,${foto.toString('base64')}`;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: 'white', color: FOREGROUND, fontFamily: 'Jakarta' }}>
        <div style={{ width: 600, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 64 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 40, color: FOREGROUND }}>
            <svg viewBox="0 0 24 20" width={60} height={50} style={{ color: PRIMARY }} shapeRendering="crispEdges">
              <path fill={PRIMARY} d={RETRO_MARK} />
            </svg>
            Kixi
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ display: 'flex', fontSize: 64, lineHeight: 1.08, letterSpacing: -2 }}>Treina com as provas reais da tua escola.</div>
            <div style={{ display: 'flex', fontSize: 28, color: MUTED_FOREGROUND }}>Simulações, correção com explicação e salas de prova.</div>
          </div>
        </div>
        <div style={{ width: 600, height: 630, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: PRIMARY }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} width={379} height={630} alt="" style={{ width: 379, height: 630 }} />
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: 'Jakarta', data: sans, weight: 700, style: 'normal' }],
    },
  );
}
