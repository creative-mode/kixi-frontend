// node --test lib/faq.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAQ, SITE_URL, TRUST_LINKS } from './content.ts';
import { faqGroups, faqMarkdown, groupSlug } from './faq.ts';
import { itemText, parse } from './markdown-parse.ts';
import { llmsTxt } from './markdown.ts';
import { faqPageLd } from './structured-data.ts';
import { contactMd } from './trust-pages.ts';

/** A página `/faq` (#963): o HTML, o Markdown e o JSON-LD saem do mesmo `FAQ`, e o que a
 *  página mostra é o que os outros dois dizem. */

test('os grupos têm todas as perguntas de FAQ, cada uma uma só vez e pela mesma ordem', () => {
  const planas = faqGroups().flatMap((g) => g.items);
  assert.equal(planas.length, FAQ.length);
  // Pela ordem de FAQ dentro de cada grupo: agrupar não reescreve o texto nem o troca.
  for (const g of faqGroups()) {
    assert.deepEqual(g.items, FAQ.filter((f) => f.group === g.group).map((f) => ({ q: f.q, a: f.a })));
  }
  assert.equal(new Set(planas.map((i) => i.q)).size, planas.length, 'perguntas repetidas');
});

test('cada grupo aparece uma vez, com uma âncora própria e legível', () => {
  const grupos = faqGroups();
  assert.equal(new Set(grupos.map((g) => g.group)).size, grupos.length);
  assert.equal(new Set(grupos.map((g) => g.slug)).size, grupos.length, 'âncoras repetidas');
  for (const g of grupos) assert.match(g.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.equal(groupSlug('Professores'), 'professores');
  assert.equal(groupSlug('Pais e Encarregados'), 'pais-e-encarregados');
  assert.equal(groupSlug('Direção'), 'direcao');
});

test('o Markdown da /faq diz cada pergunta e cada resposta, palavra por palavra', () => {
  const md = faqMarkdown();
  for (const f of FAQ) {
    assert.ok(md.includes(f.q), `falta a pergunta: ${f.q}`);
    assert.ok(md.includes(f.a), `falta a resposta: ${f.q}`);
  }
});

test('o Markdown da /faq cabe no subconjunto que o parser lê, e junta a resposta à pergunta', () => {
  // `parse` lança em blocos que não conhece: se `faqMarkdown` saísse do subconjunto, a
  // página de confiança que o renderizasse rebentava em vez de mostrar texto errado.
  const blocos = parse(faqMarkdown());
  const itens = blocos.flatMap((b) => (b.kind === 'ul' ? b.items : []));
  for (const f of FAQ) {
    const item = itens.find((i) => i.text === `**${f.q}**`);
    assert.ok(item, `a pergunta não é um item de lista: ${f.q}`);
    assert.equal(itemText(item), `**${f.q}** ${f.a}`);
  }
  assert.equal(blocos.filter((b) => b.kind === 'h1').length, 1, 'um só título');
});

test('o JSON-LD FAQPage da /faq diz o mesmo que a página, e tem o seu próprio nó', () => {
  const ld = faqPageLd('/faq') as { '@id': string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
  assert.deepEqual(ld.mainEntity.map((q) => q.name), FAQ.map((f) => f.q));
  assert.deepEqual(ld.mainEntity.map((q) => q.acceptedAnswer.text), FAQ.map((f) => f.a));
  assert.equal(ld['@id'], `${SITE_URL}/faq#perguntas`);
  // Na página inicial o nó continua a ser o de sempre.
  assert.equal((faqPageLd() as { '@id': string })['@id'], `${SITE_URL}/#perguntas`);
});

test('o contacto manda para a /faq, e não para o llms.txt, que é um ficheiro para agentes', () => {
  assert.ok(contactMd.includes(`${SITE_URL}/faq`));
  assert.ok(!contactMd.includes('llms.txt'), 'uma pessoa não tem de ler o llms.txt');
});

test('o rodapé e o llms.txt levam à /faq', () => {
  assert.ok(TRUST_LINKS.some((l) => l.href === '/faq'));
  assert.ok(llmsTxt().includes(`${SITE_URL}/faq`));
  // O llms.txt continua a trazer as perguntas, para o agente que o lê sem seguir links.
  for (const f of FAQ) assert.ok(llmsTxt().includes(f.q));
});
