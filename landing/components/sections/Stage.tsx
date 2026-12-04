import Image from 'next/image';

/**
 * Recorte de uma pessoa sobre uma forma simples da marca. A forma é sólida (verde da marca ou o
 * verde-claro do accent); a pessoa assenta na base e a cabeça passa do topo da forma (`--pop`).
 * A fotografia foi recortada do fundo: ver public/img/CREDITOS.md.
 */
export function Stage({ shape, src, width, height, alt, sizes, priority = false, className = '' }: {
  shape: 'arch' | 'block' | 'block-soft';
  src: string;
  width: number;
  height: number;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={`stage stage--${shape} ${className}`.trim()}>
      <span className="stage__shape" aria-hidden="true" />
      <Image className="stage__cut" src={src} width={width} height={height} sizes={sizes} alt={alt} priority={priority} />
    </div>
  );
}
