// node --test lib/markdown-parse.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemText, paragraphText, parse } from './markdown-parse.ts';

/** O parser das páginas de confiança. O que não sabe tem de lançar: um bloco que não
 *  percebe e passa em silêncio vira um parágrafo de texto normal e ninguém sabe que o
 *  Markdown está errado. */

test('cabeçalhos, parágrafos e listas', () => {
  assert.deepEqual(parse('# Um\n## Dois\n\nParágrafo\nde duas linhas.\n\n- primeiro\n- segundo'), [
    { kind: 'h1', text: 'Um' },
    { kind: 'h2', text: 'Dois' },
    { kind: 'p', lines: ['Parágrafo', 'de duas linhas.'] },
    { kind: 'ul', items: [{ text: 'primeiro', sub: [] }, { text: 'segundo', sub: [] }] },
  ]);
});

test('um sub-item fica dentro do item que o precede', () => {
  const blocks = parse('- **Alunos** — uma linha\n  e a continuação\n- **Docentes**');
  assert.equal(blocks.length, 1);
  const list = blocks[0];
  assert.equal(list.kind, 'ul');
  assert.equal(list.kind === 'ul' ? list.items[0].sub[0] : '', 'e a continuação');
});

test('as linhas de continuação de um item juntam-se à frase, não viram parágrafos (#963)', () => {
  // A captura de `/contact`: «… de um enunciado» / «antigo. É a forma…» saíam como dois
  // parágrafos, com o espaço de um parágrafo no meio da frase.
  const blocks = parse('- **Quero doar uma prova** — https://exemplo.ao/doar aceita um PDF de um enunciado\n  antigo. É a forma mais concreta de ajudar.\n- **Outro** — uma linha só');
  const list = blocks[0];
  assert.equal(list.kind, 'ul');
  if (list.kind !== 'ul') return;
  assert.equal(
    itemText(list.items[0]),
    '**Quero doar uma prova** — https://exemplo.ao/doar aceita um PDF de um enunciado antigo. É a forma mais concreta de ajudar.',
  );
  assert.equal(itemText(list.items[1]), '**Outro** — uma linha só');
});

test('as linhas de um parágrafo juntam-se com um espaço, e não coladas (#963)', () => {
  // A `/about` mostrava «ITELpara alunos»: o texto quebra a linha a seguir a «ITEL».
  const [bloco] = parse('feita por alunos do ITEL\npara alunos. Resolve um problema\nconcreto.');
  assert.equal(bloco.kind, 'p');
  if (bloco.kind !== 'p') return;
  assert.equal(paragraphText(bloco.lines), 'feita por alunos do ITEL para alunos. Resolve um problema concreto.');
});

test('linhas em branco não criam blocos vazios', () => {
  assert.deepEqual(parse('\n\n# Um\n\n\n'), [{ kind: 'h1', text: 'Um' }]);
  assert.deepEqual(parse(''), []);
});

test('uma lista órfã lança, em vez de virar texto solto', () => {
  assert.throws(() => parse('texto\n  sub-item sem lista'), /sem lista antes/);
});

test('cada bloco do texto real sai lido como se espera', () => {
  // O nome prometia "sem resto" e a asserção só provava que não lançava: um bloco lido
  // errado é uma página errada em produção sem nenhum sinal.
  assert.deepEqual(parse('# Kixi\n\n- **I. OCR** — Fotografa.\n\n## Perguntas\n\ntexto'), [
    { kind: 'h1', text: 'Kixi' },
    { kind: 'ul', items: [{ text: '**I. OCR** — Fotografa.', sub: [] }] },
    { kind: 'h2', text: 'Perguntas' },
    { kind: 'p', lines: ['texto'] },
  ]);
});

test('uma citação ou uma tabela lançam, em vez de virar um parágrafo', () => {
  // Antes eram engolidas num parágrafo: a página saía com a sintaxe Markdown à vista e
  // ninguém via o erro. A asserção antiga não apanhava isto — juntava as linhas com
  // espaços e perguntava se sobrava alguma newline, o que nunca era verdade.
  // Inclui os que vêm a seguir a uma linha de parágrafo, não só os que abrem bloco:
  // um `>` no meio de um parágrafo é uma citação no CommonMark, e um `---` depois de
  // texto é um cabeçalho setext. Só testar o início do bloco deixava a lacuna verde.
  for (const markdown of [
    '> citação\n\ntexto',
    '| a | b |\n| - | - |\n| 1 | 2 |',
    '### um subtitulo',
    '```\ncodigo\n```',
    '---',
    'texto\n> citação',
    'texto\n---',
    'texto\n| a | b |',
  ]) {
    assert.throws(() => parse(markdown), /não lê/, markdown.split('\n')[0]);
  }
});

test('o erro diz o que não foi lido, não só que algo correu mal', () => {
  assert.throws(() => parse('> citação'), /citação/);
  assert.throws(() => parse('| a | b |'), /tabela/);
});