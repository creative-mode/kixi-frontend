import { BASE_PATH } from './base-path.ts';

/** As imagens enviadas vivem no backend, em `/uploads/...`. O browser pede-as ao endereço do aluno, e aí
 *  `/uploads` não existe (o gateway entregava o pedido à landing, 404). Servem-se por `/aluno/uploads/...`
 *  (app/uploads), que as lê do backend; esta função põe o prefixo. Endereços completos ficam como estão. */
/** Com o armazenamento S3 o servidor devolve uma referência estável (`storage://images/avatar/<ficheiro>`) e só resolve
 *  o endereço assinado (que expira em minutos) nas leituras. Guarda-se a referência; não se mostra. */
export const STORAGE_REF = /^storage:\/\/images\/(?:avatar|post)\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/i;
export const isStorageRef = (url: string | null | undefined): boolean => !!url && STORAGE_REF.test(url);

/** Com o S3 o servidor resolve a referência também na resposta do próprio envio: o que chega é um endereço assinado
 *  (centenas de caracteres, expira em minutos), que o perfil recusa por tamanho e que as publicações não aceitam.
 *  Volta-se à referência estável (`storage://images/<tipo>/<ficheiro>`), que é o que se guarda. Qualquer outro
 *  endereço (`/uploads/...` do disco local, ligação externa) fica como veio. */
export function storedImageRef(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url;
  try {
    const m = new URL(url).pathname.match(/(?:^|\/)images\/(avatar|post|logo)\/([A-Za-z0-9][A-Za-z0-9._-]{0,120})$/);
    return m ? `storage://images/${m[1]}/${m[2]}` : url;
  } catch {
    return url;
  }
}

export function assetUrl(url: string | null | undefined, width?: number): string | undefined {
  if (!url || isStorageRef(url)) return undefined;
  if (!url.startsWith('/uploads/')) return url;
  const sized = width && !url.includes('?') ? `${url}?w=${pickWidth(width)}` : url;
  return `${BASE_PATH}${sized}`;
}

/** As larguras que o backend sabe fazer (ImageVariants): fixas, para as variantes ficarem em poucas e a cache do browser as reaproveitar. */
export const IMAGE_WIDTHS = [48, 96, 192, 384, 768, 1280] as const;

/** A menor largura servida que cobre `cssPixels` num ecrã de densidade 2 (a maioria dos telemóveis); acima do máximo, o máximo. */
export function pickWidth(cssPixels: number, density = 2): number {
  const needed = Math.ceil(cssPixels * density);
  return IMAGE_WIDTHS.find((w) => w >= needed) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
}
