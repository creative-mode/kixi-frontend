/**
 * Regras da foto de perfil que não precisam de servidor nem de React (para o `node --test` as cobrir).
 *
 * O problema (#foto): uma fotografia de telemóvel pesa 3 a 10 MB. O corpo de uma server action está limitado a
 * 3 MB (`next.config.ts`), por isso o Next recusava o pedido com um 500 («Unexpected end of form») antes de a
 * action correr, e o `FotoDePerfil` não apanhava a falha: o botão ficava preso em «a enviar» e a foto nunca mudava.
 * A solução é reduzir a imagem no dispositivo antes de a enviar.
 */

/** O que o backend aceita (`ProfileImageController`): JPEG, PNG e WebP, até 2 MB. */
export const TIPOS_ACEITES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_BYTES = 2 * 1024 * 1024;
/** Até aqui envia-se o ficheiro tal e qual; acima, reduz-se. Folga para o corpo multipart caber nos 3 MB do Next. */
export const LIMITE_DIRETO = 1536 * 1024;
/** O maior lado da foto reduzida: sobra para o maior avatar (384 px a densidade 2 = 768). */
export const MAIOR_LADO = 1024;

export const MENSAGEM_FALHA_ENVIO = 'Não foi possível enviar a imagem. Escolhe outra foto, mais pequena, e tenta outra vez.';

/** Se o ficheiro tem de ser reduzido antes de ir: é pesado de mais, ou não é um dos tipos que o servidor aceita. */
export function deveReduzir(file: { size: number; type: string }): boolean {
  return file.size > LIMITE_DIRETO || !(TIPOS_ACEITES as readonly string[]).includes(file.type);
}

/** As dimensões depois de reduzir: o maior lado fica em `max` e a proporção mantém-se. Nunca amplia. */
export function ladosReduzidos(largura: number, altura: number, max = MAIOR_LADO): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= max || maior <= 0) return { largura, altura };
  const f = max / maior;
  return { largura: Math.max(1, Math.round(largura * f)), altura: Math.max(1, Math.round(altura * f)) };
}

/** O nome do ficheiro reduzido: o original sem extensão, mais `.jpg`. */
export function nomeJpeg(nome: string): string {
  const base = nome.replace(/\.[^./\\]+$/, '').trim();
  return `${base || 'foto'}.jpg`;
}
