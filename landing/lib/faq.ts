/**
 * As perguntas frequentes, para a página `/faq` e para a versão em Markdown (#963).
 *
 * O texto vive em `FAQ` (`content.ts`) e sai daqui por três caminhos: o HTML da página, o
 * Markdown que um agente lê e o JSON-LD `FAQPage` (`structured-data.ts`, que lê `FAQ`
 * directamente). As funções são puras e ficam em `.ts` para se testarem com `node --test`
 * que o HTML, o Markdown e o JSON-LD dizem o mesmo, palavra por palavra.
 */

import { FAQ, SITE_URL } from './content.ts';

export type FaqItem = { q: string; a: string };
export type FaqGroup = { group: string; slug: string; items: FaqItem[] };

/** Um identificador para a âncora de um grupo: minúsculas, sem acentos nem espaços. */
export function groupSlug(group: string): string {
  return group
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** As perguntas agrupadas, pela ordem em que cada grupo e cada pergunta aparecem em `FAQ`. */
export function faqGroups(): FaqGroup[] {
  const groups: FaqGroup[] = [];
  for (const f of FAQ) {
    let group = groups.find((g) => g.group === f.group);
    if (!group) {
      group = { group: f.group, slug: groupSlug(f.group), items: [] };
      groups.push(group);
    }
    group.items.push({ q: f.q, a: f.a });
  }
  return groups;
}

export const FAQ_TITLE = 'Perguntas frequentes';

/** O que a página diz, para o cartão de partilhada e para a introdução. */
export const FAQ_DESCRIPTION =
  'As respostas às dúvidas mais comuns sobre o Kixi, para professores, alunos e escolas: como se cria uma prova, como se corrige e o que a plataforma não faz.';

/**
 * A `/faq` em Markdown, para quem pede `Accept: text/markdown`.
 *
 * Fica dentro do subconjunto que o parser da landing lê: um título, grupos em `##` e cada
 * pergunta como um item de lista, com a resposta na linha de continuação.
 */
export function faqMarkdown(): string {
  const lines: string[] = [
    `# ${FAQ_TITLE}`,
    '',
    FAQ_DESCRIPTION,
    '',
    ...faqGroups().flatMap((g) => [`## ${g.group}`, '', ...g.items.flatMap((i) => [`- **${i.q}**`, `  ${i.a}`]), '']),
    '## Não encontraste a tua pergunta?',
    '',
    `- Contacto: ${SITE_URL}/contact`,
    `- Sobre o Kixi: ${SITE_URL}/about`,
  ];
  return lines.join('\n');
}
