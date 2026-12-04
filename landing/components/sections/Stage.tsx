import Image from 'next/image';

/**
 * Formas orgânicas da marca: curvas suaves e assimétricas, como as copas do logótipo, num só `path`.
 * Todas partilham a caixa 400x440 e assentam na base (y = 440), para a pessoa se alinhar sempre da mesma maneira.
 * `aberto` é a fração de cima da caixa onde o recorte não é cortado (a cabeça e os braços podem sair da forma).
 */
export const FORMAS = {
  hero: { cor: 'var(--primary)', aberto: 0.52, d: 'M200 440C110 440 40 420 22 340C5 262 28 190 62 140C98 88 150 40 215 22C292 2 362 52 380 130C396 198 372 268 372 330C372 400 300 440 200 440Z' },
  alunos: { cor: 'var(--sand)', aberto: 0.52, d: 'M190 440C100 438 36 408 24 330C12 250 40 176 92 116C140 62 208 30 270 40C340 52 384 112 382 190C380 256 360 300 358 350C354 410 290 442 190 440Z' },
  escolas: { cor: 'var(--primary)', aberto: 0.74, d: 'M210 440C120 440 52 412 34 346C18 286 40 230 36 170C32 100 86 40 168 26C250 12 330 36 366 110C396 172 372 236 374 300C376 380 310 440 210 440Z' },
} as const;

/** A caixa do recorte tem 400x500: a forma ocupa os 440 de baixo e os 60 de cima ficam para a cabeça sair da forma. */
const TOPO = 60;

/**
 * Recorte de uma pessoa sobre uma forma orgânica. A pessoa é cortada pela curva de baixo da forma
 * (por isso assenta nela, sem arestas retas) e a parte de cima fica livre: a cabeça passa do contorno.
 * Fotografia recortada do fundo: ver public/img/CREDITOS.md. Sem sombras: a separação é só de cor.
 * `morfaDe`: a forma de onde o contorno parte quando a animação de scroll a transforma (ver components/Scroll.tsx).
 */
export function Stage({ forma, morfaDe, src, width, height, alt, sizes, priority = false, className = '' }: {
  forma: keyof typeof FORMAS;
  morfaDe?: keyof typeof FORMAS;
  src: string;
  width: number;
  height: number;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const f = FORMAS[forma];
  const id = `recorte-${forma}`;
  return (
    <div className={`stage-par ${className}`.trim()} data-stage-par={forma}>
      <div className="stage">
        <svg className="stage__defs" width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <clipPath id={id} clipPathUnits="objectBoundingBox">
              <rect x="0" y="0" width="1" height={f.aberto} />
              <path transform={`scale(0.0025 0.002) translate(0 ${TOPO})`} d={f.d} />
            </clipPath>
          </defs>
        </svg>
        <svg className="stage__shape" viewBox="0 0 400 440" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d={f.d} fill={f.cor} data-final={f.d} data-from={morfaDe ? FORMAS[morfaDe].d : undefined} />
        </svg>
        <div className="stage__person" style={{ clipPath: `url(#${id})` }}>
          <Image className="stage__cut" src={src} width={width} height={height} sizes={sizes} alt={alt} priority={priority} />
        </div>
      </div>
    </div>
  );
}
