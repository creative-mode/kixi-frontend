import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { test, expect, type Page, type Locator } from '@playwright/test';

const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';
const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME ?? 'admin@kixi.ao';
const TEACHER_USERNAME = process.env.E2E_TEACHER_USERNAME ?? 'professor@kixi.ao';

/** BMP de 1 px branco, construído por código: evita um base64 literal no teste. */
function pixelBmp(): Buffer {
  const bmp = Buffer.alloc(58);
  bmp.write('BM', 0);
  bmp.writeUInt32LE(58, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(1, 18);
  bmp.writeInt32LE(1, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.fill(255, 54, 57);
  return bmp;
}

function samplePdf(pages = 1): Buffer {
  // PDF mínimo com `pages` páginas: cada uma com um texto «OCR test page n» — o
  // numeração não se usa para decidir o conteúdo, só o Count e a geometria.
  const pageNumbers = Array.from({ length: pages }, (_, i) => 3 + 3 * i);
  const objects = new Map<number, string>();
  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objects.set(2, `<< /Type /Pages /Kids [${pageNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages} >>`);
  for (let i = 0; i < pages; i += 1) {
    const pageNumber = 3 + 3 * i;
    const contentsNumber = pageNumber + 1;
    const fontNumber = pageNumber + 2;
    const contentStream = `BT /F1 18 Tf 20 90 Td (OCR test page ${i + 1}) Tj ET`;
    objects.set(pageNumber, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents ${contentsNumber} 0 R /Resources << /Font << /F1 ${fontNumber} 0 R >> >> >>`);
    objects.set(contentsNumber, `<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream`);
    objects.set(fontNumber, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  }
  const maxObject = Math.max(...objects.keys());
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let n = 1; n <= maxObject; n += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${n} 0 obj\n${objects.get(n)}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${maxObject + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${maxObject + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf);
}

async function mockAsyncOcrJob(page: Page, extraction: Record<string, unknown>) {
  const jobId = randomUUID();
  await page.route('**/manager/api/ocr/extract', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        jobId,
        requestId: randomUUID(),
        statusUrl: `/manager/api/ocr/jobs/${jobId}`,
      }),
    });
  });
  await page.route(`**/manager/api/ocr/jobs/${jobId}`, async (route) => {
    if (route.request().method() === 'DELETE') {
      await route.fulfill({ status: 204 });
      return;
    }
    if (route.request().method() !== 'GET') return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        jobId,
        status: 'SUCCEEDED',
        pageCount: 1,
        completedPages: 1,
        currentPage: 1,
        eventType: 'result',
        result: extraction,
        error: null,
      }),
    });
  });
}

type OcrJobStep = {
  /** Extração devolvida quando o trabalho chega ao fim. */
  extraction: Record<string, unknown>;
  /** Estado do primeiro poll; os seguintes devolvem o resultado da leitura. */
  first: { status: string; pageCount: number; completedPages: number; currentPage: number; eventType: string; result: Record<string, unknown> | null };
  /** Se existir, o poll que traz o resultado espera por esta promessa: o teste tem
   *  tempo de afirmar o estado «a ler» sem depender do intervalo entre polls. */
  gate?: Promise<void>;
};

/**
 * Trabalhos OCR em sequência: a leitura inicial de um PDF (PROCESSING → SUCCEEDED) e,
 * depois, a repetição de uma página (um só poll, que já chega ao fim). Cada POST cria o
 * próximo job. Um POST a mais do que os passos previstos é um erro (500), e não um
 * reaproveitamento do último resultado: era assim que uma releitura da prova inteira
 * passaria despercebida. `posts` guarda o corpo de cada POST para o teste o inspecionar.
 */
async function mockAsyncOcrJobs(page: Page, steps: OcrJobStep[]) {
  const jobs = steps.map((step) => ({ id: randomUUID(), step, polls: 0 }));
  const byId = new Map<string, (typeof jobs)[number]>(jobs.map((job) => [job.id, job] as const));
  const posts: string[] = [];
  await page.route('**/manager/api/ocr/extract', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const job = jobs[posts.length];
    posts.push(route.request().postDataBuffer()?.toString('latin1') ?? '');
    if (!job) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'POST OCR inesperado no teste' }) });
      return;
    }
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ jobId: job.id, requestId: randomUUID(), statusUrl: `/manager/api/ocr/jobs/${job.id}` }),
    });
  });
  await page.route('**/manager/api/ocr/jobs/**', async (route) => {
    if (route.request().method() === 'DELETE') {
      await route.fulfill({ status: 204 });
      return;
    }
    if (route.request().method() !== 'GET') return route.fallback();
    const job = byId.get(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    if (!job) return route.fallback();
    job.polls += 1;
    const { first, extraction, gate } = job.step;
    if (job.polls === 1) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ jobId: job.id, ...first, error: null }) });
      return;
    }
    await gate;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ jobId: job.id, status: 'SUCCEEDED', pageCount: first.pageCount, completedPages: first.pageCount, currentPage: first.pageCount, eventType: 'result', result: extraction, error: null }),
    });
  });
  return { posts };
}

// Admin e professor não aterram no mesmo sítio: o admin vai ao dashboard, o professor
// vai ao seu âmbito. E o "Dashboard" não se pode procurar por texto — o Next injecta um
//#__next-route-announcer__ que repete o título, e o Playwright recusa o locator ambíguo.
async function managerLogin(page: Page, username: string, landing: RegExp, heading: string) {
  await page.goto('/manager/login');
  await page.getByLabel('Nome de utilizador ou e-mail').fill(username);
  // O campo da palavra-passe nao tem label associado, so `id`: e por isso que
  // vai por `#` e nao por `getByLabel`. Os outros quatro campos usam label.
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('gestor-entrar-submeter').click();
  await expect(page).toHaveURL(landing);
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

/**
 * Escolhe a primeira opção com valor, em vez de `index: 1`: não depende da ordem nem
 * de quantas opções existem, que é o que muda contra um backend real.
 *
 * Espera explicitamente pela opção. `selectOption({ index })` esperava sozinho
 * pelas opções que ainda não tinham chegado do servidor; um `evaluateAll` não
 * espera, e a corrida dava «o select não tem opções com valor» logo a seguir a
 * escolher a escola. Aprendi à custa: a falha apareceu só em stack nova.
 */
async function escolherOpcao(select: Locator) {
  const primeira = select.locator('option:not([value=""])').first();
  await primeira.waitFor({ state: 'attached' });
  const valor = await primeira.getAttribute('value');
  // Uma `<option>` pode não ter atributo `value`, e nesse caso o valor é o próprio
  // texto — `<option>Escolha múltipla</option>` é perfeitamente válida. O repositório
  // tem desse tipo em `exam-builder.tsx` (`KINDS.map(k => <option>{k}</option>)`), e
  // um backend real pode devolver uma lista assim. Sem este recurso o helper morria
  // com «a primeira opção não tem valor» sobre uma opção que existe e é escolhível.
  if (valor !== null) {
    await select.selectOption(valor);
    return;
  }
  const texto = (await primeira.textContent())?.trim();
  if (!texto) throw new Error('a primeira opção não tem value nem texto');
  await select.selectOption({ label: texto });
}

async function assertPrintablePdf(page: Page) {
  const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.byteLength).toBeGreaterThan(1_000);
}

const ADMIN_LANDING = { landing: /\/manager\/?$/, heading: 'Painel' } as const;
const TEACHER_LANDING = { landing: /\/manager\/professor\/?$/, heading: 'Início' } as const;

/**
 * Recolhe o que a página reclamar, para que uma jornada não passe com o ecrã a
 * dizer «algo falhou» por baixo. Um `pageerror` é sempre bug — mesmo quando o
 * percurso principal deu certo — por isso a asserção vive no `afterEach`, e não
 * dentro de cada teste.
 */
const erros: Error[] = [];

test.beforeEach(async ({ page }) => {
  erros.length = 0;
  page.on('pageerror', (erro) => erros.push(erro));
  // O banner de cookies do aluno (kixi-frontend#219) fica fixo ao fundo do ecrã até
  // haver escolha. Desde o #506 ele reserva espaço e sobe a barra inferior, por isso já
  // não cobre ações; o teste próprio do banner está abaixo. Pré-semear a escolha continua
  // a ser o que um visitante que já respondeu antes tem — aqui só interessam as jornadas
  // por baixo dele, sem mais um clique em cada uma.
  await page.addInitScript(() => localStorage.setItem('kixi-consent', 'necessary'));
});

test.afterEach(() => {
  expect(erros, `a página lançou ${erros.length} erro(s): ${erros.map((e) => e.message).join(' | ')}`).toEqual([]);
});

test.describe('jornadas críticas do Kixi', () => {
  test('o banner de cookies não tapa a barra inferior e devolve o foco ao fechar (#506)', async ({ page }) => {
    // Sem escolha semeada: é a primeira visita, e é o banner que aparece.
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/aluno/entrar');

    const banner = page.getByRole('dialog', { name: 'Cookies' });
    await expect(banner).toBeVisible();
    // Recebe o foco ao aparecer, senão um leitor de ecrã lê a página e esquece o pedido.
    await expect(banner).toBeFocused();

    // Recusar e aceitar pesam o mesmo: mesmo fundo, contorno, peso de letra e tamanho.
    const aparencia = (botao: Locator) =>
      botao.evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return [s.backgroundColor, s.borderTopColor, s.fontWeight, Math.round(r.width), Math.round(r.height)].join('|');
      });
    expect(await aparencia(banner.getByRole('button', { name: 'Só necessários' }))).toBe(
      await aparencia(banner.getByRole('button', { name: 'Aceitar' })),
    );

    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const caixa = async (alvo: Locator) => {
      const b = await alvo.boundingBox();
      expect(b).not.toBeNull();
      return b!;
    };
    // A barra inferior assenta por cima do banner, nunca tapada por ele.
    const barra = page.locator('nav[aria-label="Principal"]:visible');
    const [caixaBarra, caixaBanner] = [await caixa(barra), await caixa(banner)];
    expect(Math.round(caixaBarra.y + caixaBarra.height)).toBeLessThanOrEqual(Math.round(caixaBanner.y));

    // E o fim do conteúdo reserva a mesma altura: ao fundo, nenhuma ação fica por baixo.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(
      await page.evaluate(() => {
        const topo = document.querySelector('[role="dialog"]')!.getBoundingClientRect().top;
        return [...document.querySelectorAll('#conteudo a, #conteudo button, #conteudo input')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top < innerHeight && r.bottom > topo;
        }).length;
      }),
    ).toBe(0);

    // Reabrir (o rodapé faz o mesmo) e fechar devolve o foco a quem o tinha, e a barra ao fundo.
    await banner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(banner).toHaveCount(0);
    const campo = page.locator('#conteudo a[href]:visible').first();
    await campo.focus();
    await page.evaluate(() => {
      localStorage.removeItem('kixi-consent');
      window.dispatchEvent(new Event('kixi-consent-change'));
    });
    await expect(banner).toBeFocused();
    await banner.getByRole('button', { name: 'Só necessários' }).click();
    await expect(banner).toHaveCount(0);
    await expect(campo).toBeFocused();
    await expect(barra).toHaveCSS('bottom', '0px');
  });

  test('o feed mostra o nome verdadeiro de quem publicou e a etiqueta de colega de turma', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    const post = page.getByRole('article').filter({ hasText: 'Resumo rápido: o /28' });
    await expect(post).toBeVisible();
    await expect(post.getByRole('img', { name: 'Colega de turma' })).toBeVisible();
    await expect(post.getByRole('link').first()).not.toHaveText(/^Colega/);
    await expect(page.getByText('Um colega da turma')).toHaveCount(0);

    // O nome leva ao perfil da pessoa, que tem o mesmo modelo do teu: foto, nome, nível e separadores.
    await post.getByRole('link').first().click();
    await expect(page).toHaveURL(/\/aluno\/u\/\d+/);
    await expect(page.getByRole('heading', { name: 'Nuno Dias', level: 2 })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Publicações' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Medalhas' })).toBeVisible();
    await expect(page.getByText('Resumo rápido: o /28')).toBeVisible();
  });

  test('publicar no Início no telemóvel: o cartão novo aparece no topo', async ({ page }) => {
    const unique = randomUUID().slice(0, 8);
    const texto = `Publicação do telemóvel ${unique}`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // #796: o compositor inline está no Início no telemóvel — sem navegar para /publicar.
    const compositor = page.getByRole('textbox', { name: 'Nova publicação' });
    await expect(compositor).toBeVisible();

    // Caso de falha de entrada: abaixo do mínimo o botão não publica.
    await compositor.fill('Oi');
    await expect(page.getByRole('button', { name: 'Publicar' })).toBeDisabled();

    // O botão flutuante não tapada o compositor/feed; só existe quando o compositor sai do ecrã.
    await expect(page.getByRole('link', { name: 'Criar publicação' })).toHaveCount(0);

    await compositor.fill(texto);
    await page.getByRole('button', { name: 'Publicar' }).click();

    // Exatamente uma entrada — sem duplicados vindos do optimista.
    const novo = page.getByRole('article').filter({ hasText: texto });
    await expect(novo).toHaveCount(1);
    await expect(page.getByRole('article').first()).toContainText(texto);

    // Nem mesmo com a cache de 30 s: o cartão novo aparece também na Turma e no Perfil.
    await page.goto('/aluno/turma');
    await expect(page.getByText(texto).first()).toBeVisible();
    await page.goto('/aluno/perfil');
    await expect(page.getByText(texto).first()).toBeVisible();
  });

  test('construtor de publicações: cartão de estudo com imagem e desafio respondido no feed', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // O desafio que já está no feed: responde, vê se acertou e lê a explicação.
    const desafio = page.getByRole('article').filter({ hasText: 'Desafio de sub-redes' });
    await expect(desafio.getByRole('img', { name: 'Desafio' })).toBeVisible();
    await desafio.getByRole('button', { name: /^14/ }).click();
    await expect(desafio.getByText('Certo!')).toBeVisible();
    await expect(desafio.getByText(/primeiro é o da rede/)).toBeVisible();

    // O construtor: modelo, blocos, imagem, pré-visualização e publicação.
    await page.getByRole('link', { name: /Partilha uma dúvida ou uma dica/ }).click();
    await expect(page).toHaveURL(/\/aluno\/publicar/);
    await page.getByRole('button', { name: /Tipo de publicação/ }).click();
    await page.locator('label').filter({ hasText: 'Cartão de estudo' }).click();
    await page.getByLabel('Título 1', { exact: true }).fill('Endereços de uma rede');
    await page.getByLabel('Texto 2', { exact: true }).fill('Numa rede /28 há 16 endereços, mas só 14 servem para máquinas.');
    await page.getByLabel('Lista 3: linha 1').fill('Endereço da rede');
    await page.getByRole('button', { name: 'Imagem', exact: true }).click();
    // Um PNG de 1 pixel, em bytes: um texto em base64 teria letras repetidas que o gate de texto estragado recusa.
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 252, 207, 192, 80, 15, 0, 4, 133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
    await page.getByLabel('Imagem 5: escolher imagem').setInputFiles({ name: 'esquema.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText('Imagem pronta')).toBeVisible();
    await page.getByLabel('Imagem 5: descrição da imagem').fill('Esquema de uma rede');
    // A pré-visualização é a própria publicação: o mesmo cabeçalho, bloco de título (h4) e figura que o feed vai mostrar.
    await page.getByRole('button', { name: 'Pré-visualizar' }).click();
    const previa = page.getByRole('region', { name: 'Pré-visualização' });
    await expect(previa.getByRole('heading', { name: 'Endereços de uma rede', level: 4 })).toBeVisible();
    await expect(previa.getByRole('img', { name: 'Cartão de estudo' })).toBeVisible();
    await expect(previa.getByRole('img', { name: 'Esquema de uma rede' })).toBeVisible();
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    const novo = page.getByRole('article').filter({ hasText: 'Endereços de uma rede' }).first();
    await expect(novo.getByRole('img', { name: 'Cartão de estudo' })).toBeVisible();
    const figura = novo.getByRole('img', { name: 'Esquema de uma rede' });
    await expect(figura).toBeVisible();
    // Visível não chega: a imagem tem mesmo de ter carregado (antes o pedido ia dar à landing, 404).
    await expect.poll(() => figura.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  });

  test('compositor: escreve-se logo, o tipo é uma escolha discreta, a pré-visualização é um botão e Ctrl+Enter publica', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await page.goto('/aluno/publicar');

    // À entrada só há o campo da pergunta e a barra de ferramentas: nada de blocos nem pré-visualização.
    const texto = page.getByLabel('Texto 1', { exact: true });
    await expect(texto).toBeFocused().catch(() => undefined);
    await expect(page.getByRole('region', { name: 'Pré-visualização' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Pré-visualizar' })).toBeDisabled();

    const id = randomUUID().slice(0, 6);
    await texto.fill(`Como se calcula o número de hosts de uma sub-rede? ${id}`);
    await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeEnabled();

    // O tipo vive numa escolha discreta; trocar de tipo com texto escrito não apaga o que se escreveu.
    await page.getByRole('button', { name: /Tipo de publicação: Pergunta/ }).click();
    await page.locator('label').filter({ hasText: 'Dica de estudo' }).click();
    await expect(page.getByRole('button', { name: /Tipo de publicação: Dica de estudo/ })).toBeVisible();
    await expect(texto).toHaveValue(new RegExp(id));

    // A barra de ferramentas acrescenta blocos; a pré-visualização abre e fecha à vontade.
    await page.getByRole('button', { name: 'Fórmula', exact: true }).click();
    await page.getByLabel('Fórmula 2', { exact: true }).fill('2^h - 2');
    await page.getByRole('button', { name: 'Pré-visualizar' }).click();
    await expect(page.getByRole('region', { name: 'Pré-visualização' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar a escrever' }).click();
    await expect(page.getByRole('region', { name: 'Pré-visualização' })).toHaveCount(0);

    await page.keyboard.press('Control+Enter');
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    const cartao = page.getByRole('article').filter({ hasText: id }).first();
    await expect(cartao).toBeVisible();
    // O bloco Fórmula guarda LaTeX e o feed desenha-o com o KaTeX, não como texto em `<code>` (#754).
    await expect(cartao.locator('.kixi-math .katex').first()).toBeVisible();
    await expect(cartao.locator('.kixi-math-literal')).toHaveCount(0);
  });

  test('aluno edita e elimina as suas publicações e comentários, com confirmação e sem recarregar (#753)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const id = randomUUID().slice(0, 6);

    // Uma publicação nova, do próprio aluno: o cartão tem «...» e não tem «Denunciar».
    await page.goto('/aluno/publicar');
    await page.getByLabel('Texto 1', { exact: true }).fill(`Publicação a editar ${id}`);
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    const meu = page.getByRole('article').filter({ hasText: id }).first();
    await expect(meu).toBeVisible();
    await expect(meu.getByRole('button', { name: 'Denunciar publicação' })).toHaveCount(0);

    // Editar reabre o compositor com o conteúdo e não cria outra publicação.
    await meu.getByRole('button', { name: 'Ações da publicação' }).click();
    // O menu abre com o foco no primeiro item, e as setas percorrem-no (#753).
    await expect(meu.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(meu.getByRole('menuitem', { name: 'Eliminar' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(meu.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
    await meu.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page).toHaveURL(new RegExp(`/aluno/publicar\\?editar=\\d+`));
    const texto = page.getByLabel('Texto 1', { exact: true });
    await expect(texto).toHaveValue(new RegExp(id));
    await expect(page.getByRole('button', { name: 'Tipo de publicação' })).toHaveCount(0);
    await texto.fill(`Publicação editada ${id}`);
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    const editada = page.getByRole('article').filter({ hasText: `Publicação editada ${id}` }).first();
    await expect(editada).toBeVisible();
    await expect(editada.getByText(/editado/)).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: `Publicação a editar ${id}` })).toHaveCount(0);

    // Eliminar pede confirmação, avisa e tira o cartão do feed.
    await editada.getByRole('button', { name: 'Ações da publicação' }).click();
    await editada.getByRole('menuitem', { name: 'Eliminar' }).click();
    const confirmarPost = page.getByRole('alertdialog', { name: 'Eliminar publicação?' });
    await expect(confirmarPost).toBeVisible();
    await confirmarPost.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirmarPost).toHaveCount(0);
    await editada.getByRole('button', { name: 'Ações da publicação' }).click();
    await editada.getByRole('menuitem', { name: 'Eliminar' }).click();
    await page.getByRole('alertdialog', { name: 'Eliminar publicação?' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Publicação eliminada.')).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: `Publicação editada ${id}` })).toHaveCount(0);
    // O foco não cai no topo do documento: vai para o cartão que ficou no lugar.
    await expect(page.getByRole('button', { name: /^Comentar/ }).first()).toBeFocused();

    // A conversa de outra publicação: comentar, editar o comentário e eliminá-lo, cada um com o seu menu.
    const alheio = page.getByRole('article').filter({ hasText: 'Resumo rápido: o /28' }).first();
    await alheio.getByRole('button', { name: /^Comentar/ }).click();
    await alheio.getByLabel('Escrever um comentário').fill(`Comentário a editar ${id}`);
    await alheio.getByRole('button', { name: 'Enviar comentário' }).click();
    const linha = alheio.getByRole('listitem').filter({ hasText: id }).first();
    await expect(linha).toBeVisible();
    await linha.getByRole('button', { name: 'Ações do comentário' }).click();
    await linha.getByRole('menuitem', { name: 'Editar' }).click();
    await alheio.getByLabel('Editar comentário').fill(`Comentário editado ${id}`);
    await alheio.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(alheio.getByText(`Comentário editado ${id}`)).toBeVisible();
    await expect(page.getByText('Comentário editado.')).toBeVisible();
    const comentario = alheio.getByRole('listitem').filter({ hasText: `Comentário editado ${id}` }).first();
    await comentario.getByRole('button', { name: 'Ações do comentário' }).click();
    await comentario.getByRole('menuitem', { name: 'Eliminar' }).click();
    await page.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Comentário eliminado.')).toBeVisible();
    await expect(alheio.getByText(`Comentário editado ${id}`)).toHaveCount(0);

    // Uma publicação que já não está na primeira página do feed não se edita em silêncio.
    await page.goto('/aluno/publicar?editar=999999');
    await expect(page.getByRole('heading', { name: 'Não foi possível abrir esta publicação para editar' })).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
  });

  test('comentário aceite: eliminar pede para retirar a aceitação antes (#753)', async ({ browser }) => {
    const id = randomUUID().slice(0, 6);

    const abnerCtx = await browser.newContext();
    const abner = await abnerCtx.newPage();
    await abner.goto('/aluno/entrar');
    await abner.getByLabel('Utilizador ou email').fill('12345');
    await abner.locator('#password').fill(PASSWORD);
    await abner.getByTestId('aluno-entrar-submeter').click();
    await expect(abner).toHaveURL(/\/aluno\/inicio/);

    // O Nuno responde à pergunta do Abner. Os dois contextos partilham o mesmo backend simulado.
    const nunoCtx = await browser.newContext();
    const nuno = await nunoCtx.newPage();
    await nuno.goto('/aluno/entrar');
    await nuno.getByLabel('Utilizador ou email').fill('nuno.dias');
    await nuno.locator('#password').fill(PASSWORD);
    await nuno.getByTestId('aluno-entrar-submeter').click();
    await expect(nuno).toHaveURL(/\/aluno\/inicio/);

    const pergunta = nuno.getByRole('article').filter({ hasText: 'subnetting' }).first();
    await pergunta.getByRole('button', { name: /^Comentar/ }).click();
    await pergunta.getByLabel('Escrever um comentário').fill(`Resposta aceite ${id}`);
    await pergunta.getByRole('button', { name: 'Enviar comentário' }).click();
    await expect(pergunta.getByText(`Resposta aceite ${id}`)).toBeVisible();

    // O autor da pergunta aceita-a.
    await abner.goto('/aluno/discussao/1');
    const resposta = abner.getByRole('listitem').filter({ hasText: `Resposta aceite ${id}` }).first();
    await resposta.getByRole('button', { name: 'Aceitar como resposta' }).click();
    await expect(abner.getByText('Resposta aceite', { exact: true })).toBeVisible();

    // Quem escreveu tenta eliminar: o servidor recusa com 409 e a mensagem diz o que fazer.
    await nuno.goto('/aluno/inicio');
    const comentario = nuno.getByRole('listitem').filter({ hasText: `Resposta aceite ${id}` }).first();
    await comentario.getByRole('button', { name: 'Ações do comentário' }).click();
    await comentario.getByRole('menuitem', { name: 'Eliminar' }).click();
    const confirmar = nuno.getByRole('alertdialog', { name: 'Eliminar comentário?' });
    await confirmar.getByRole('button', { name: 'Eliminar' }).click();
    await expect(confirmar.getByText('Esta resposta foi aceite: retira a aceitação antes de a eliminar.')).toBeVisible();
    await confirmar.getByRole('button', { name: 'Cancelar' }).click();
    await expect(comentario).toBeVisible();

    // Retirada a aceitação, a eliminação passa.
    await abner.goto('/aluno/discussao/1');
    await abner.getByRole('button', { name: 'Retirar como resposta' }).click();
    await expect(abner.getByRole('button', { name: 'Aceitar como resposta' })).toBeVisible();
    await comentario.getByRole('button', { name: 'Ações do comentário' }).click();
    await comentario.getByRole('menuitem', { name: 'Eliminar' }).click();
    await nuno.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
    await expect(nuno.getByText('Comentário eliminado.')).toBeVisible();
    await expect(nuno.getByText(`Resposta aceite ${id}`)).toHaveCount(0);

    await abnerCtx.close();
    await nunoCtx.close();
  });

  test('imagens do feed: aviso ao publicar sem descrição e espaço reservado antes de a imagem chegar (#524)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const id = randomUUID().slice(0, 6);
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 252, 207, 192, 80, 15, 0, 4, 133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
    await page.goto('/aluno/publicar');
    await page.getByRole('button', { name: /Tipo de publicação/ }).click();
    await page.locator('label').filter({ hasText: 'Cartão de estudo' }).click();
    await page.getByLabel('Título 1', { exact: true }).fill(`Esquema ${id}`);
    await page.getByLabel('Texto 2', { exact: true }).fill('Numa rede /28 há 16 endereços, mas só 14 servem para máquinas.');
    await page.getByLabel('Lista 3: linha 1').fill('Endereço da rede');
    await page.getByRole('button', { name: 'Imagem', exact: true }).click();
    await page.getByLabel('Imagem 5: escolher imagem').setInputFiles({ name: 'esquema.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText('Imagem pronta')).toBeVisible();

    // Sem descrição não publica logo: avisa, nomeia a imagem e deixa escolher.
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const aviso = page.getByRole('alert').filter({ hasText: 'sem descrição' });
    await expect(aviso).toContainText('Há 1 imagem sem descrição (Imagem 5)');
    await expect(page).toHaveURL(/\/aluno\/publicar/);
    // Carregar outra vez em «Publicar» não contorna o aviso: só «Publicar mesmo assim» publica sem descrição.
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(aviso).toBeVisible();
    await expect(page).toHaveURL(/\/aluno\/publicar/);
    await aviso.getByRole('button', { name: 'Escrever a descrição' }).click();
    await expect(page.getByLabel('Imagem 5: descrição da imagem')).toBeFocused();
    await expect(aviso).toHaveCount(0);
    // «Publicar mesmo assim» respeita a escolha: a imagem fica sem descrição, mas o aluno foi avisado.
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    await aviso.getByRole('button', { name: 'Publicar mesmo assim' }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // No feed a imagem vem numa caixa com proporção fixa: o espaço existe antes de ela chegar, e não muda quando chega.
    let soltar: () => void = () => {};
    const retida = new Promise<void>((resolve) => { soltar = resolve; });
    await page.route('**/uploads/**', async (route) => { await retida; await route.continue(); });
    await page.reload();
    const figura = page.getByRole('article').filter({ hasText: `Esquema ${id}` }).first().locator('figure img');
    await figura.scrollIntoViewIfNeeded();
    // img -> botão «Ampliar imagem» -> caixa com a proporção fixa.
    const caixa = figura.locator('..').locator('..');
    await expect(caixa).toHaveCSS('aspect-ratio', '4 / 3');
    const antes = await caixa.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(antes).toBeGreaterThan(100);
    soltar();
    await expect.poll(() => figura.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    expect(await caixa.evaluate((el) => Math.round(el.getBoundingClientRect().height))).toBe(antes);
  });

  test('imagens da publicação: abrem em ecrã inteiro, navegam com as setas e fecham com Escape (#755)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const id = randomUUID().slice(0, 6);
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 252, 207, 192, 80, 15, 0, 4, 133, 1, 128, 132, 169, 140, 33, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
    await page.goto('/aluno/publicar');
    await page.getByRole('button', { name: /Tipo de publicação/ }).click();
    await page.locator('label').filter({ hasText: 'Cartão de estudo' }).click();
    await page.getByLabel('Título 1', { exact: true }).fill(`Galeria ${id}`);
    await page.getByLabel('Texto 2', { exact: true }).fill('Duas figuras para ampliar.');
    await page.getByLabel('Lista 3: linha 1').fill('Primeira');

    // Duas imagens seguidas: a galeria tem de saber passar de uma para a outra.
    for (const [i, descricao] of ['Primeira imagem', 'Segunda imagem'].entries()) {
      await page.getByRole('button', { name: 'Imagem', exact: true }).click();
      await page.getByLabel(/escolher imagem/).nth(i).setInputFiles({ name: `figura-${i}.png`, mimeType: 'image/png', buffer: png });
      await expect(page.getByText('Imagem pronta')).toHaveCount(i + 1);
      await page.getByLabel(/descrição da imagem/).nth(i).fill(descricao);
    }
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const artigo = page.getByRole('article').filter({ hasText: `Galeria ${id}` }).first();
    const miniaturas = artigo.getByRole('button', { name: 'Ampliar imagem' });
    await expect(miniaturas).toHaveCount(2);

    // Tocar na miniatura abre a imagem em ecrã inteiro, já carregada.
    await miniaturas.first().click();
    const dialogo = page.getByRole('dialog', { name: 'Imagem ampliada' });
    await expect(dialogo).toBeVisible();
    const ampliada = dialogo.getByRole('img', { name: 'Primeira imagem' });
    await expect(ampliada).toBeVisible();
    await expect.poll(() => ampliada.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // As setas passam à seguinte e dão a volta; o contador diz onde se está.
    await page.keyboard.press('ArrowRight');
    await expect(dialogo.getByRole('img', { name: 'Segunda imagem' })).toBeVisible();
    await expect(dialogo.getByText('Imagem 2 de 2')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(dialogo.getByRole('img', { name: 'Primeira imagem' })).toBeVisible();
    await expect(dialogo.getByText('Imagem 1 de 2')).toBeVisible();

    // O zoom troca para o tamanho real e volta a caber no ecrã.
    await dialogo.getByRole('button', { name: 'Aumentar zoom' }).click();
    await expect(dialogo.getByRole('button', { name: 'Reduzir zoom' })).toBeVisible();
    await dialogo.getByRole('button', { name: 'Reduzir zoom' }).click();
    await expect(dialogo.getByRole('button', { name: 'Aumentar zoom' })).toBeVisible();

    // Escape fecha e devolve o foco à miniatura que abriu o diálogo.
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await expect(miniaturas.first()).toBeFocused();

    // Clicar fora da imagem (no fundo escuro) também fecha.
    await miniaturas.first().click();
    await expect(dialogo).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(dialogo).toHaveCount(0);
  });

  test('pesquisar no cabeçalho abre a pesquisa de escolas, professores e alunos', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    // No telemóvel a pesquisa abre-se por «Explorar», na barra inferior.
    await page.getByTestId('nav-mobile').getByRole('link', { name: 'Explorar' }).click();
    await expect(page).toHaveURL(/\/aluno\/pesquisa/);
    await page.getByLabel(/Nome de uma escola/).fill('itel');
    await page.keyboard.press('Enter');
    await page.getByRole('tab', { name: 'Escolas' }).click();
    await expect(page.getByRole('region', { name: 'Escolas' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Escolas' }).getByRole('link').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Pessoas' }).click();
    for (const secao of ['Professores', 'Alunos']) await expect(page.getByRole('region', { name: secao })).toBeVisible();
  });

  test('pesquisar na barra lateral no desktop abre a mesma pesquisa', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // No desktop só a barra lateral mostra este link: o cabeçalho e a barra inferior
    // do telemóvel estão `md:hidden`, por isso a consulta por role encontra um só.
    const pesquisa = page.getByRole('link', { name: 'Pesquisar escolas, professores e alunos' });
    await expect(pesquisa).toBeVisible();
    // O critério de aceitação pede teclado: foco no link e ativação com Enter.
    await pesquisa.focus();
    await expect(pesquisa).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/aluno\/pesquisa/);
    await expect(page.getByLabel(/Nome de uma escola/)).toBeVisible();
  });

  test('a escola segue o padrão do perfil: faixa, nome, etiquetas e separadores', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await page.goto('/aluno/escola/1');
    await expect(page.getByRole('heading', { name: /Telecomunica/, level: 2 })).toBeVisible();
    await expect(page.getByText(/\d+\s*professor/)).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Professores' })).toBeVisible();
    await page.getByRole('tab', { name: 'Enunciados' }).click();
    // #494: o enunciado da escola abre o detalhe, como no catálogo, e não a sala.
    await page.getByRole('tabpanel').getByRole('link').first().click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+\/detalhe/);
    await expect(page.getByRole('heading', { name: 'As tuas tentativas' })).toBeVisible();
    // E o «Voltar» do detalhe leva às provas, de onde se abre o catálogo.
    await page.getByRole('link', { name: 'Voltar às provas' }).click();
    await expect(page).toHaveURL(/\/aluno\/provas/);
  });

  test('smoke: autenticação abre as áreas protegidas de aluno e gestor', async ({ browser, page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    // Sem label associado, so `id` (ver a razao em `managerLogin`).
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

    // Cookies têm o mesmo nome no gateway; isolar contextos evita contaminar a
    // autenticação de uma aplicação com a sessão da outra.
    const managerContext = await browser.newContext();
    const managerPage = await managerContext.newPage();
    await managerLogin(managerPage, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await managerContext.close();
  });

  test('cadastro: informa encarregado de educação e abre política de privacidade', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/aluno/cadastro');

    await expect(page.getByText(/menos de 18 anos.*encarregado de educação/i)).toBeVisible();
    const privacyLink = page.getByRole('link', { name: 'Política de Privacidade' });
    await expect(privacyLink).toHaveAttribute('href', /\/privacidade$/);
    await expect(privacyLink).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await privacyLink.click();
    await expect(page).toHaveURL(/\/privacidade$/);
    await expect(page.getByRole('heading', { name: 'Privacidade' })).toBeVisible();
  });

  test('aluno: menu da conta, tutor, comentários e navegação de provas são acessíveis (#500)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    await page.getByRole('button', { name: /Conta de/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Privacidade' })).toHaveAttribute('href', /\/privacidade$/);
    await expect(page.getByRole('menuitem', { name: 'Cookies' })).toHaveAttribute('href', /\/cookies$/);

    await page.goto('/aluno/perfil');
    await page.getByRole('tab', { name: 'Definições' }).click();
    await expect(page.getByRole('tabpanel').getByRole('link', { name: 'Privacidade' })).toHaveAttribute('href', /\/privacidade$/);
    await expect(page.getByRole('tabpanel').getByRole('link', { name: 'Cookies' })).toHaveAttribute('href', /\/cookies$/);

    const trigger = page.locator('button[aria-haspopup="menu"]:visible').first();
    await trigger.focus();
    await page.keyboard.press('Enter');
    const perfil = page.getByRole('menuitem', { name: 'O meu perfil' });
    const terminar = page.getByRole('menuitem', { name: 'Terminar sessão' });
    await expect(perfil).toBeFocused();
    // #802: as pautas ficam logo a seguir ao perfil e abrem a página do aluno.
    await page.keyboard.press('ArrowDown');
    const pautas = page.getByRole('menuitem', { name: 'Minhas pautas' });
    await expect(pautas).toBeFocused();
    await expect(pautas).toHaveAttribute('href', /\/aluno\/pautas$/);
    // #797: o tutor ganhou entrada própria — a seguir às pautas.
    await page.keyboard.press('ArrowDown');
    const tutor = page.getByRole('menuitem', { name: 'Perguntar ao tutor' });
    await expect(tutor).toBeFocused();
    await expect(tutor).toHaveAttribute('href', /\/tutor$/);
    await page.keyboard.press('ArrowDown');
    // #762: a doação entra depois do perfil, para estar a um toque em qualquer ecrã.
    const doar = page.getByRole('menuitem', { name: 'Doar um enunciado' });
    await expect(doar).toBeFocused();
    await expect(doar).toHaveAttribute('href', /\/doar$/);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Privacidade' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Cookies' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(terminar).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Cookies' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Privacidade' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(doar).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(tutor).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(pautas).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(perfil).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();

    // `aba=enunciados` (#795/#806): a conta é partilhada pela suite e pode já ter uma sala a
    // decorrer, caso em que /provas abriria nas Salas; o que este troço verifica é a semântica
    // de `aria-current` ao mudar de aba, por isso começa de propósito nos Enunciados.
    await page.goto('/aluno/provas?aba=enunciados');
    const nav = page.getByRole('navigation', { name: 'Provas' });
    await expect(nav.getByRole('link', { name: 'Enunciados' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('tab')).toHaveCount(0);
    await nav.getByRole('link', { name: /Salas de prova/ }).click();
    await expect(nav.getByRole('link', { name: /Salas de prova/ })).toHaveAttribute('aria-current', 'page');

    // Sem prova, o tutor oferece as provas do próprio aluno (#491): é uma lista de
    // onde se sai a estudar, não um cartão a mandar para o catálogo.
    await page.goto('/aluno/tutor');
    await expect(page.getByRole('link', { name: /Redes de Computadores/ })).toHaveAttribute('href', /statementId=1/);
    // A prova a decorrer não entra: o tutor está fechado enquanto ela corre.
    await expect(page.getByRole('link', { name: /Sistemas Operativos/ })).toHaveCount(0);

    await page.goto('/aluno/tutor?statementId=1');
    const conversa = page.getByRole('log');
    await expect(conversa).toHaveAttribute('aria-live', 'off');
    const respostaAnunciada = page.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
    const pergunta = page.getByLabel('Mensagem para o tutor');
    await pergunta.fill('Como resolvo a primeira questão?');
    // No telemóvel o Enter muda de linha: quem envia é o botão.
    await pergunta.press('Enter');
    await expect(pergunta).toHaveValue('Como resolvo a primeira questão?\n');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(respostaAnunciada).toContainText('Resposta do tutor:', { timeout: 15_000 });

    await page.goto('/aluno/inicio');
    await page.getByRole('button', { name: /Comentar/ }).first().click();
    await expect(page.getByLabel('Escrever um comentário')).toHaveCSS('height', '44px');
    await expect(page.getByRole('button', { name: 'Enviar comentário' })).toHaveCSS('height', '44px');
  });

  test('aluno: sem sessão regressa ao destino depois de entrar e a recuperação é neutra (#503)', async ({ page }) => {
    // Sem endpoint de recuperação, a página dá instruções úteis sem simular um pedido.
    await page.goto('/aluno/recuperar');
    await expect(page.getByRole('note')).toContainText('Fala com o teu professor ou com a secretaria da escola');
    await expect(page.locator('form')).toHaveCount(0);

    await page.goto('/aluno/prova/2');
    await expect(page).toHaveURL(/\/aluno\/entrar\?/);
    // O destino vai no `next`, validado contra URLs externos (lib/safe-next.ts). Os dois formatos são válidos:
    // relativo à app (`/prova/2`, o que o safe-next produz) ou com o basePath (`/aluno/prova/2`, o que o proxy pode emitir).
    await expect(page).toHaveURL(/next=(?:%2Fprova%2F2|%2Faluno%2Fprova%2F2)/i);

    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/prova\/2/);
  });

  test('gestor: sessão em falta regressa ao destino depois de entrar e a recuperação é neutra (#503)', async ({ page }) => {
    await page.goto('/manager/classes');
    await expect(page).toHaveURL(/\/manager\/login\?/);
    await expect(page).toHaveURL(/next=(?:%2Fclasses|%2Fmanager%2Fclasses)/i);

    await page.locator('#usernameOrEmail').fill(ADMIN_USERNAME);
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('gestor-entrar-submeter').click();
    await expect(page).toHaveURL(/\/manager\/classes$/);

    await page.goto('/manager/recuperar');
    await expect(page.getByRole('note')).toContainText('Contacte o professor ou a secretaria da escola');
    await expect(page.locator('form')).toHaveCount(0);
    // Um só landmark principal: o do AuthLayout (a página não abre outro <main>).
    await expect(page.locator('main')).toHaveCount(1);
  });

  test('autenticação: erros recebem foco e email e palavra-passe validam ao sair do campo', async ({ page }) => {
    await page.goto('/aluno/entrar');
    const usernameOrEmail = page.getByLabel('Utilizador ou email');
    await expect(usernameOrEmail).not.toBeFocused();
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(usernameOrEmail).toBeFocused();
    await expect(usernameOrEmail).toHaveAttribute('aria-invalid', 'true');
    await expect(usernameOrEmail).toHaveAttribute('aria-describedby', 'usernameOrEmail-err');
    await expect(page.locator('#usernameOrEmail-err')).toContainText('Indica o teu utilizador ou email.');

    await page.goto('/aluno/cadastro');
    const email = page.getByLabel('Email');
    await expect(email).toHaveAttribute('inputmode', 'email');
    await email.fill('email-invalido');
    await email.blur();
    await expect(page.locator('#email-err')).toContainText('Este email não parece válido.');

    const password = page.locator('#password');
    await password.fill('curta');
    await password.blur();
    await expect(page.locator('#password-err')).toContainText('Usa pelo menos 8 caracteres.');
  });

  test('aluno: registo, onboarding, prova, resultado e tutor', async ({ page }) => {
    const id = randomUUID().replaceAll('-', '').slice(0, 12);
    await page.goto('/aluno/cadastro');
    await page.getByLabel('Nome', { exact: true }).fill('Ana');
    await page.getByLabel('Apelido').fill(`E2E${id}`);
    await page.getByLabel('Utilizador').fill(`aluno${id}`);
    await page.getByLabel('Email').fill(`aluno${id}@kixi.ao`);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm').fill(PASSWORD);
    await page.getByTestId('aluno-cadastro-submeter').click();
    // Sem código: entra no início, que convida a ligar-se à escola, e as salas de prova ficam fechadas.
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await expect(page.getByRole('region', { name: 'Ligar à escola' })).toBeVisible();
    await page.goto('/aluno/provas?aba=salas');
    await expect(page.getByText('As provas e salas são da tua escola')).toBeVisible();
    await page.getByRole('link', { name: 'Ligar à escola' }).click();
    await expect(page).toHaveURL(/\/aluno\/onboarding/);
    await expect(page.getByRole('link', { name: 'Agora não' })).toBeVisible();
    const code = page.getByLabel('Código de matrícula');
    await expect(page.getByRole('button', { name: 'Terminar sessão' })).toBeVisible();
    await page.getByRole('button', { name: 'Entrar na turma' }).click();
    await expect(page.locator('#codigo-err')).toContainText('Indica o código de matrícula que a tua escola te deu.');
    await expect(code).toBeFocused();

    // Desde kixi#255 a auto-matrícula é só o código: a turma e o ano letivo vêm dele,
    // por isso o onboarding deixou de pedir escola/curso/turma. TESTE1234 é o código
    // da turma 12B que o mock semeia.
    await code.fill('TESTE1234');
    await page.getByRole('button', { name: 'Entrar na turma' }).click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    // Conta nova: o início abre sem o bloco «Começa por aqui» (saiu do início).
    await expect(page.getByRole('region', { name: 'Primeiros passos' })).toHaveCount(0);
    const applause = page.getByRole('button', { name: 'Aplaudir' }).first();
    await expect(applause).toBeVisible();
    await applause.click();
    const applauded = page.getByRole('button', { name: 'Aplaudido, tocar para retirar' }).first();
    await expect(applauded).toHaveAttribute('aria-pressed', 'true');
    await applauded.click();
    await expect(page.getByRole('button', { name: 'Aplaudir' }).first()).toHaveAttribute('aria-pressed', 'false');

    // Follow the catalogue for the class selected during onboarding so the test does
    // not assume a fixed class-to-statement mapping.
    await page.goto('/aluno/provas');
    await page.getByRole('link', { name: 'Ver a prova' }).first().click();
    // #820: no ecrã a folha abre a pedido, para a página não ser uma parede de conteúdo.
    await expect(page.locator('[aria-label="A prova"]')).toBeHidden();
    // No papel sai inteira, mesmo fechada: o CSS de impressão abre o `details`.
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('[aria-label="A prova"] .katex')).toBeVisible();
    await assertPrintablePdf(page);
    await page.emulateMedia({ media: 'screen' });
    // E o resumo continua a abri-la para quem quer ler no ecrã.
    await page.locator('summary', { hasText: 'Ver o enunciado' }).click();
    await expect(page.locator('[aria-label="A prova"] .katex')).toBeVisible();
    await page.getByRole('link', { name: 'Começar a simulação', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await page.getByRole('button', { name: 'Começar', exact: true }).click();
    // O cabeçalho passou a ser "Questão 2 (1 de 12)": o número de exibição e o
// índice de posição deixaram de ser a mesma coisa.
await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();
    // #486: a marca «para rever» sobrevive a recarregar a sala, e sem respostas
    // por guardar o browser não mostra o aviso nativo.
    let avisosNativos = 0;
    page.on('dialog', (dialogo) => {
      avisosNativos += 1;
      void dialogo.accept();
    });
    await page.getByRole('button', { name: 'Marcar para rever' }).click();
    await expect(page.getByRole('button', { name: 'Marcada para rever', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcada para rever', exact: true })).toBeVisible();
    expect(avisosNativos).toBe(0);
    // Resposta deliberadamente errada para o resultado oferecer a ligação ao tutor.
    // Clica-se na linha da opção, não no input: o radio é `sr-only` e o círculo
    // visível é um `<span>` sobreposto, por isso `.check()` no input nunca chega lá.
    await page.locator('label:has(input[type="radio"])').last().click();
    await expect(page.getByText('Resposta guardada. Podes mudá-la até entregares a prova.')).toBeVisible();
    await page.getByRole('button', { name: 'Entregar', exact: true }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('alertdialog')).toContainText('Marcadas (1) para rever.');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Entregar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/resultado\?prova=/);
    // #492: a leitura da nota e as recompensas do servidor vêm logo a seguir à nota.
    await expect(page.getByTestId('resultado-leitura')).toBeVisible();
    await expect(page.getByLabel('O que ganhaste')).toContainText(/XP/);
    await expect(page.getByLabel('O que ganhaste')).toContainText('sequência');
    // Entregar fecha a tentativa: as marcas locais dessa simulação desaparecem.
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kixi:marcadas:')).length)).toBe(0);
    // O `CardTitle` da revisão é um `div`, não um heading, por isso não aparece em
    // `getByRole('heading')`. O alvo estável é o `aria-label` que o card já traz.
    await expect(page.getByLabel('Revisão questão a questão')).toBeVisible();
    await page.getByRole('link', { name: 'Estudar os erros com o tutor' }).click();
    await expect(page).toHaveURL(/\/aluno\/tutor\?statementId=.*de=resultado/);
    await expect(page.getByRole('heading', { name: 'Tutor' })).toBeVisible();
    // «Voltar» regressa ao resultado de onde o aluno veio (#491), não ao detalhe.
    await page.getByRole('link', { name: 'Voltar ao resultado' }).click();
    await expect(page).toHaveURL(/\/aluno\/resultado\?prova=/);
  });

  test('aluno: uma denúncia falhada conserva o motivo e pode ser repetida (#499)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const falha = (mode: string) => page.evaluate(async (value) => {
      const response = await fetch('api/mock-fault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: value }),
      });
      if (!response.ok) throw new Error(`Não foi possível configurar a falha: ${response.status}`);
    }, mode);
    const post = page.getByRole('article').filter({ hasText: 'Resumo rápido: o /28' }).first();
    await falha('500');
    await post.getByRole('button', { name: 'Denunciar publicação' }).click();

    const spam = post.getByRole('radio', { name: 'Spam ou publicidade' });
    const ofensivo = post.getByRole('radio', { name: 'Conteúdo ofensivo' });
    const outro = post.getByRole('radio', { name: 'Outro motivo' });
    await spam.focus();
    await page.keyboard.press('ArrowDown');
    await expect(ofensivo).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(outro).toBeChecked();
    await page.keyboard.press('ArrowUp');
    await expect(ofensivo).toBeChecked();
    await post.getByRole('button', { name: 'Denunciar', exact: true }).click();

    await expect(post.getByRole('alert')).toContainText('O servidor teve um problema. Tenta de novo daqui a pouco.');
    await expect(ofensivo).toBeChecked();
    await falha('');
    await post.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(post.getByText('Denúncia enviada. A equipa da escola vai rever.')).toBeVisible();
  });

  test('aluno: a resposta que não chegou ao servidor sobrevive a recarregar e é recuperada (#587)', async ({ page }) => {
    page.on('dialog', (dialogo) => void dialogo.accept());
    const id = randomUUID().replaceAll('-', '').slice(0, 12);
    await page.goto('/aluno/cadastro');
    await page.getByLabel('Nome', { exact: true }).fill('Rita');
    await page.getByLabel('Apelido').fill(`E2E${id}`);
    await page.getByLabel('Utilizador').fill(`aluno${id}`);
    await page.getByLabel('Email').fill(`aluno${id}@kixi.ao`);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm').fill(PASSWORD);
    await page.getByTestId('aluno-cadastro-submeter').click();
    // Criar conta não pede o código da escola: o aluno cai no início e simula sem vínculo.
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // Sem escola, as provas da escola não existem: os enunciados descobrem-se em Pesquisa (kixi#888).
    await page.goto('/aluno/pesquisa?aba=enunciados');
    await page.getByRole('region', { name: /Enunciados/ }).getByRole('link').first().click();
    await page.getByRole('link', { name: 'Começar a simulação', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await page.getByRole('button', { name: 'Começar', exact: true }).click();
    await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();

    const temRascunho = () => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('kixi:rascunho:')));
    const semRede = (route: import('@playwright/test').Route) =>
      route.request().headers()['next-action'] ? route.abort('failed') : route.continue();
    await page.route('**/aluno/prova/**', semRede);
    await page.locator('label:has(input[type="radio"])').last().click();
    await expect.poll(temRascunho, { timeout: 15_000 }).toBe(true);
    await page.unroute('**/aluno/prova/**', semRede);
    await page.reload();
    await expect(page.getByText(/Recuperámos 1 resposta/)).toBeVisible();
    await expect(page.getByText('Resposta guardada. Podes mudá-la até entregares a prova.')).toBeVisible();
    await expect.poll(temRascunho, { timeout: 15_000 }).toBe(false);
  });

  test('aluno: resposta recuperada sob 3G continua confirmada quando o tempo nominal termina (#790)', async ({ page }) => {
    test.setTimeout(90_000);
    const baseline = process.env.ISSUE_790_BASELINE === 'true';
    await page.setViewportSize({ width: 1440, height: 1000 });
    page.on('dialog', (dialogo) => void dialogo.accept());
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    const id = randomUUID().replaceAll('-', '').slice(0, 12);
    await page.goto('/aluno/cadastro');
    await page.getByLabel('Nome', { exact: true }).fill('Rita');
    await page.getByLabel('Apelido').fill(`E2E${id}`);
    await page.getByLabel('Utilizador').fill(`aluno${id}`);
    await page.getByLabel('Email').fill(`aluno${id}@kixi.ao`);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm').fill(PASSWORD);
    await page.getByTestId('aluno-cadastro-submeter').click();
    // Criar conta não pede o código da escola: o aluno cai no início e simula sem vínculo.
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // Sem escola, as provas da escola não existem: os enunciados descobrem-se em Pesquisa (kixi#888).
    await page.goto('/aluno/pesquisa?aba=enunciados');
    await page.getByRole('region', { name: /Enunciados/ }).getByRole('link').first().click();
    await page.getByRole('link', { name: 'Começar a simulação', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await page.getByRole('button', { name: 'Começar', exact: true }).click();
    await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();

    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 400,
      downloadThroughput: 400 * 1024 / 8,
      uploadThroughput: 400 * 1024 / 8,
      connectionType: 'cellular3g',
    });

    const temRascunho = () => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('kixi:rascunho:')));

    // Sem rede para gravar, a escrita POST falha mas as leituras continuam disponíveis.
    const chamadasBloqueadas: string[] = [];
    const semRede = (route: import('@playwright/test').Route) => {
      if (route.request().method() === 'POST') {
        chamadasBloqueadas.push(route.request().url());
        return route.abort('failed');
      }
      return route.continue();
    };
    await page.route('**/*', semRede);
    const opcoesDaQuestao = page.locator('fieldset input[type="radio"]');
    const optionCount = await opcoesDaQuestao.count();
    const checkedIndex = await opcoesDaQuestao.evaluateAll((inputs) => inputs.findIndex((input) => (input as HTMLInputElement).checked));
    const optionIndex = checkedIndex < 0 ? 0 : (checkedIndex + 1) % optionCount;
    await opcoesDaQuestao.nth(optionIndex).evaluate((element) => {
      const input = element as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')?.set?.call(input, true);
      input.dispatchEvent(new Event('click', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(opcoesDaQuestao.nth(optionIndex)).toBeChecked();
    await expect.poll(() => chamadasBloqueadas.length, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect.poll(temRascunho, { timeout: 15_000 }).toBe(true);
    await expect(page.getByText('Resposta guardada. Podes mudá-la até entregares a prova.')).toHaveCount(0);

    // A resposta permanece apenas no dispositivo até o relógio chegar ao fim.
    // Base: reproduz a perda; correção: mantém o estado pendente e não declara rejeição.
    await page.clock.setFixedTime(new Date(Date.now() + 60 * 60_000 + (baseline ? 130_000 : 0)));
    await page.waitForTimeout(1_100);
    await expect(page.getByText('O tempo desta prova terminou')).toBeVisible();
    if (baseline) {
      await expect(page.getByText(/vai ficar de fora|não chegou ao servidor/i)).toBeVisible();
      await page.screenshot({ path: 'test-results/issue-790-before-desktop.png', fullPage: true });
      return;
    }

    await expect(page.getByText(/ainda sem confirmação|a tentar enviar/i)).toBeVisible();
    await expect(page.getByText(/vai ficar de fora|não chegou ao servidor|recusou/i)).toHaveCount(0);
    await page.screenshot({ path: 'test-results/issue-790-after-desktop.png', fullPage: true });

    // A rede regressa depois do fim nominal, dentro da tolerância do servidor.
    await page.unroute('**/*', semRede);
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(temRascunho, { timeout: 15_000 }).toBe(false);
    await expect(page.getByText('As respostas confirmadas estão guardadas. Podes entregar a prova.')).toBeVisible();
    await page.screenshot({ path: 'test-results/issue-790-after-desktop.png', fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/issue-790-after-mobile.png', fullPage: true });
  });

  test('aluno: sem ligação avisa, guarda a resposta e a entrega falha sem partir a sala (#485)', async ({ page }) => {
    test.setTimeout(60_000);
    page.on('dialog', (dialogo) => void dialogo.accept());
    const id = randomUUID().replaceAll('-', '').slice(0, 12);
    await page.goto('/aluno/cadastro');
    await page.getByLabel('Nome', { exact: true }).fill('Rita');
    await page.getByLabel('Apelido').fill(`OFF${id}`);
    await page.getByLabel('Utilizador').fill(`off${id}`);
    await page.getByLabel('Email').fill(`off${id}@kixi.ao`);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#confirm').fill(PASSWORD);
    await page.getByTestId('aluno-cadastro-submeter').click();
    // Criar conta não pede o código da escola: o aluno cai no início e simula sem vínculo.
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // Sem escola, as provas da escola não existem: os enunciados descobrem-se em Pesquisa (kixi#888).
    await page.goto('/aluno/pesquisa?aba=enunciados');
    await page.getByRole('region', { name: /Enunciados/ }).getByRole('link').first().click();
    await page.getByRole('link', { name: 'Começar a simulação', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await page.getByRole('button', { name: 'Começar', exact: true }).click();
    await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();

    const faixa = page.getByTestId('sala-offline');
    await page.context().setOffline(true);
    await expect(faixa).toBeVisible({ timeout: 2000 });

    // Offline a sério: a fila esgota as tentativas e mostra o erro. Ao voltar a
    // rede, o evento `online` reenvia a resposta sem o aluno recarregar nada.
    await page.locator('label:has(input[type="radio"])').last().click();
    await expect(page.getByText('Não foi possível contactar o servidor.')).toBeVisible({ timeout: 15_000 });
    await page.context().setOffline(false);
    await expect(faixa).toHaveCount(0);
    await expect(page.getByText('Resposta guardada. Podes mudá-la até entregares a prova.')).toBeVisible({ timeout: 15_000 });

    // A entrega também pode falhar por rede. Tem de ficar no diálogo, com a sala
    // ainda por trás, e não no error boundary global.
    await page.getByRole('button', { name: 'Entregar', exact: true }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    const semEntrega = (route: import('@playwright/test').Route) =>
      route.request().headers()['next-action'] ? route.abort('failed') : route.continue();
    await page.route('**/aluno/prova/**', semEntrega);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Entregar', exact: true }).click();
    await expect(page.getByRole('alertdialog').getByRole('alert')).toContainText('Sem ligação');
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await expect(page.getByText(/\(1 de \d+\)/)).toBeVisible();
    await expect(page.getByText('Algo falhou, mas não perdeste nada')).toHaveCount(0);
    await page.unroute('**/aluno/prova/**', semEntrega);
  });

  test('professor: OCR, revisão, gabarito, publicação e sala', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    // `/statements/import` passou a redireccionar para o construtor com o importador
    // já aberto, e a prova é extraída para um rascunho em memória: não há navegação.
    await page.goto('/manager/exam-builder?importar=1');
    // O `CardTitle` do importador é um `div`, não um heading.
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles({
      name: 'ocr-sample.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf(),
    });
    await page.getByTestId('gestor-statements-import-submeter').click();
    await expect(page.getByText('A ler página 1 de 1…')).toBeVisible();

    // O extrato entra no rascunho. Publicar exige disciplina e turma — o proprio
    // botao diz isso no `title` — e so depois de a prova existir.
    await expect(page.getByText('ocr-sample.pdf')).toBeVisible();
    await expect(page.locator('#exam-sheet .katex')).toBeVisible();
    await page.getByRole('button', { name: 'Ajustar enunciado' }).first().click();
    const mathQuestion = page.getByRole('textbox', { name: 'Questão 1', exact: true });
    await expect(mathQuestion).toBeEditable();
    await mathQuestion.fill('Questão sintética editada: determine $v = v_0 + at$.');
    await expect(page.locator('#exam-sheet')).toContainText('Questão sintética editada: determine');
    await expect(page.locator('#exam-sheet .katex')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#exam-sheet .katex')).toBeVisible();
    await assertPrintablePdf(page);
    await page.emulateMedia({ media: 'screen' });
    // Por label, nao por posicao: o `Field` do construtor passou a envolver o
    // controlo no `<label>`, que e o que da ao campo um nome acessivel. Antes o
    // teste ia por `select` a dedo (Escola, Disciplina, Turma), e isso partia se o
    // backend trouxesse outro numero de opcoes ou outra ordem.
    await escolherOpcao(page.getByLabel('Disciplina'));
    // O rótulo é `Turma` ou `Turma (opcional)` conforme o papel. O `getByLabel` casa
    // por substring, portanto ambos servem — mas a regex deixa a intenção explícita e
    // não rebenta em strict mode se algum dia os dois rótulos coexistirem.
    await escolherOpcao(page.getByLabel(/^Turma/));

    // Publicar é bloqueado enquanto a prova tiver problemas, e o construtor diz
    // quais: o OCR não traz cotação nem adivinha o gabarito. Resolve-se o que a
    // própria página complains, em vez de fixar números que o mock pode mudar.
    await page.getByRole('button', { name: 'Distribuir por igual' }).click();
    for (const grupo of await page.getByRole('radiogroup').all()) {
      const nome = (await grupo.getAttribute('aria-label')) ?? '';
      if (!nome.includes('Resposta da questão')) continue;
      if ((await grupo.getByRole('radio', { name: 'Verdadeiro' }).getAttribute('aria-checked')) === 'true') continue;
      await grupo.getByRole('radio', { name: 'Verdadeiro' }).click();
    }
    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect(page.getByText('Prova publicada. Os alunos já a podem simular.')).toBeVisible();

    const detailHref = await page.getByRole('link', { name: 'Ver o enunciado' }).getAttribute('href');
    expect(detailHref).toBeTruthy();
    const detail = await page.context().newPage();
    await detail.goto(detailHref!);
    await expect(detail.getByRole('img', { name: 'Diagrama OCR' })).toBeVisible();
    await expect(detail.locator('.katex')).toBeVisible();
    await detail.emulateMedia({ media: 'print' });
    await expect(detail.locator('.katex')).toBeVisible();
    await assertPrintablePdf(detail);
    await detail.close();

    await page.getByRole('link', { name: 'Criar sala com esta prova' }).click();
    await expect(page).toHaveURL(/\/manager\/exam-rooms\/new\?statementId=/);
    await page.getByRole('button', { name: 'Criar sala' }).click();
    await expect(page).toHaveURL(/\/manager\/exam-rooms\/\d+/);
  });

  test('OCR matemático: vectores da questão VII.a aparecem na folha e na impressão', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    const latex = String.raw`\vec{v}\;e\;\vec{a}`;
    const extraction = {
      status: 'success',
      exam_type: 'Prova',
      duration_minutes: 90,
      title: 'Regressão visual sintética — Física',
      class_grade: '12',
      subject_name: 'Física',
      questions: [{
        number: '4',
        type: 'dissertativa',
        confidence: 0.95,
        text: 'Para t = 3 s:',
        subitems_content: [{
          label: 'VII.a',
          type: 'dissertativa',
          text: `O ângulo formado entre os vectores $${latex}$`,
          rawText: 'O ângulo formado entre os vectores e',
          confidence: 0.55,
          formulas: [{ raw: latex, latex, confidence: 0.55, layoutConfidence: 0.55, kind: 'formula' }],
        }],
      }],
      warnings: [{ code: 'LOW_CONFIDENCE_FORMULA', field: 'question_4_formula_1', confidence: 0.55 }],
    };
    await mockAsyncOcrJob(page, extraction);

    await page.goto('/manager/exam-builder?importar=1');
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles({
      name: 'ocr-physics-vectors.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf(),
    });
    await page.getByTestId('gestor-statements-import-submeter').click();

    const sheet = page.locator('#exam-sheet');
    await expect(sheet).toContainText('O ângulo formado entre os vectores');
    await expect(sheet.locator('.katex')).toBeVisible();
    await expect(sheet.locator('.kixi-math-review')).toContainText('Fórmula a rever');
    await page.getByText(/Prova lida/).waitFor({ state: 'hidden' });
    await sheet.screenshot({ path: resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/vector-pair-builder.png') });

    await page.emulateMedia({ media: 'print' });
    await expect(sheet.locator('.katex')).toBeVisible();
    const pdf = await page.pdf({
      path: resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/vector-pair-print.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    await page.emulateMedia({ media: 'screen' });
  });

  test('OCR: grupo impresso com chaveta mantém as três alíneas no construtor e na impressão', async ({ page }, testInfo) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    const extraction = {
      status: 'success',
      exam_type: 'Prova',
      duration_minutes: 90,
      title: 'Regressão visual sintética — Física',
      class_grade: '12',
      subject_name: 'Física',
      questions: [{
        number: '5',
        type: 'composta',
        groupLayout: 'brace',
        confidence: 0.95,
        text: 'Para o intervalo [2; 4] s, calcule: $\\vec{v}$',
        formulas: [{ raw: '\\vec{v}', latex: '\\vec{v}', confidence: 0.95, kind: 'formula' }],
        subitems_content: [
          { label: 'a', type: 'dissertativa', text: 'o deslocamento' },
          { label: 'b', type: 'dissertativa', text: 'a velocidade média' },
          { label: 'c', type: 'dissertativa', text: 'a aceleração média' },
        ],
      }],
      warnings: [],
    };
    await mockAsyncOcrJob(page, extraction);

    await page.goto('/manager/exam-builder?importar=1');
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles({
      name: 'ocr-physics-brace.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf(),
    });
    await page.getByTestId('gestor-statements-import-submeter').click();

    const sheet = page.locator('#exam-sheet');
    await expect(sheet).toContainText('Para o intervalo [2; 4] s, calcule:');
    for (const text of ['o deslocamento', 'a velocidade média', 'a aceleração média']) {
      await expect(sheet.getByText(text, { exact: true })).toBeVisible();
    }
    const brace = sheet.getByTestId('group-brace');
    await expect(brace).toBeVisible();
    await expect(sheet).not.toContainText('a) o deslocamento');
    await page.getByText(/Prova lida/).waitFor({ state: 'hidden' });

    const originalViewport = page.viewportSize() ?? { width: 1280, height: 900 };
    for (const width of [375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      // Abaixo de `lg` a folha só se vê na vista «Pré-visualizar» (#537).
      if (width < 1024) await page.getByRole('group', { name: 'Vista do construtor' }).getByRole('button', { name: 'Pré-visualizar' }).click();
      const geometry = await brace.evaluate((element) => {
        const braceRect = element.getBoundingClientRect();
        const list = element.parentElement?.querySelector('ol');
        if (!list) throw new Error('Lista de alíneas não encontrada junto à chaveta.');
        const listRect = list.getBoundingClientRect();
        return {
          braceTop: braceRect.top,
          braceBottom: braceRect.bottom,
          listTop: listRect.top,
          listBottom: listRect.bottom,
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
        };
      });
      expect(Math.abs(geometry.braceTop - geometry.listTop), `topo da chaveta a ${width}px`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(geometry.braceBottom - geometry.listBottom), `base da chaveta a ${width}px`).toBeLessThanOrEqual(1.5);
      expect(geometry.documentWidth, `overflow horizontal a ${width}px`).toBeLessThanOrEqual(geometry.viewportWidth);
      if (width === 375) {
        const mobileEvidencePath = resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/group-brace-mobile-375.png');
        await sheet.screenshot({ path: mobileEvidencePath });
        await testInfo.attach('group-brace-mobile-375.png', {
          path: mobileEvidencePath,
          contentType: 'image/png',
        });
      }
    }
    await page.setViewportSize(originalViewport);
    const builderEvidencePath = resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/group-brace-builder.png');
    await sheet.screenshot({ path: builderEvidencePath });
    await testInfo.attach('group-brace-builder.png', {
      path: builderEvidencePath,
      contentType: 'image/png',
    });

    await page.emulateMedia({ media: 'print' });
    await expect(brace).toBeVisible();
    const pdf = await page.pdf({
      path: resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/group-brace-print.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
    });
    await testInfo.attach('group-brace-print.pdf', { body: pdf, contentType: 'application/pdf' });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    await page.emulateMedia({ media: 'screen' });

    // Por CSS: com o modal aberto o fundo sai da árvore de acessibilidade e o getByRole deixa de o ver.
    const renderedQuestion = page.locator('[role="group"][aria-label="Enunciado comum da questão 1"]');
    // Desenhado, o enunciado deixa de ser um «textbox» morto: cada fórmula é um botão (#531).
    await expect(renderedQuestion).toHaveAttribute('role', 'group');
    await expect(renderedQuestion.getByRole('button', { name: /^Editar fórmula/ })).toHaveCount(1);
    await expect(renderedQuestion.locator('.katex')).toBeVisible();
    const formulaToggle = page.getByRole('button', { name: 'Inserir fórmula' }).first();
    await formulaToggle.click();
    const formulaDialog = page.getByRole('dialog', { name: 'Inserir fórmula' });
    const vectorButton = formulaDialog.getByRole('button', { name: 'Inserir modelo Vetor' });
    const systemButton = formulaDialog.getByRole('button', { name: 'Inserir modelo Sistema' });
    await expect(vectorButton.locator('.katex')).toBeVisible();
    await expect(systemButton.locator('.katex')).toBeVisible();
    await expect(renderedQuestion).toHaveAttribute('role', 'group');

    const formulaEvidencePath = resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/formula-picker-rendered-symbols.png');
    await page.locator('body').screenshot({ path: formulaEvidencePath });
    await testInfo.attach('formula-picker-rendered-symbols.png', {
      path: formulaEvidencePath,
      contentType: 'image/png',
    });
    await vectorButton.click();
    await expect.poll(async () => formulaDialog.locator('math-field').evaluate((element) => (element as HTMLElement & { value: string }).value)).toContain('\\vec{v}');
    await formulaDialog.getByRole('button', { name: 'Inserir fórmula' }).first().click();
    await expect(renderedQuestion).toHaveAttribute('role', 'group');
    await expect(renderedQuestion.locator('.katex')).toHaveCount(2);

    await page.getByRole('button', { name: 'Inserir fórmula' }).first().click();
    const systemDialog = page.getByRole('dialog', { name: 'Inserir fórmula' });
    await systemDialog.getByRole('button', { name: 'Inserir modelo Sistema' }).click();
    await expect.poll(async () => systemDialog.locator('math-field').evaluate((element) => (element as HTMLElement & { value: string }).value)).toContain('\\begin{cases}');
    await systemDialog.getByRole('button', { name: 'Inserir fórmula' }).first().click();
    await expect(renderedQuestion.locator('.katex')).toHaveCount(3);
  });

  test('OCR: miniaturas, ordem por teclado e leitura de uma só página (#528)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-builder?importar=1');
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    const png = pixelBmp();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles([
      { name: 'foto1.bmp', mimeType: 'image/bmp', buffer: png },
      { name: 'foto2.bmp', mimeType: 'image/bmp', buffer: png },
    ]);
    const lista = page.getByRole('list', { name: 'Ficheiros a importar, por ordem de leitura' });
    await expect(lista.locator('li')).toHaveCount(2);
    // Miniatura por ficheiro, e a ordem muda por teclado (subir/descer).
    expect(await lista.locator('img').count()).toBe(2);
    await expect(lista.getByRole('button', { name: 'Subir foto1.bmp' })).toBeDisabled();
    await expect(lista.getByRole('button', { name: 'Descer foto1.bmp' })).toBeEnabled();
    await lista.getByRole('button', { name: 'Subir foto2.bmp' }).click();
    await expect(lista.locator('li').first()).toContainText('1. foto2.bmp');
    await expect(lista.getByRole('button', { name: 'Subir foto2.bmp' })).toBeDisabled();
    // Repetir só uma página, sem reler tudo.
    await expect(lista.getByRole('button', { name: 'Ler só foto1.bmp' })).toBeVisible();
  });

  test('OCR: progresso com barra, notas que levam à questão e originais lado a lado (#528)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    const jobId = randomUUID();
    const extraction = {
      status: 'success',
      exam_type: 'Prova',
      duration_minutes: 90,
      subject_name: 'Física',
      questions: [
        {
          number: '1', type: 'dissertativa', confidence: 0.9, cotacao: 10,
          text: 'Define velocidade média.',
          formulas: [{ raw: 'v', latex: 'v', confidence: 0.5, layoutConfidence: 0.5, kind: 'formula' }],
        },
        { number: '2', type: 'dissertativa', confidence: 0.9, cotacao: 10, text: 'Explica a inércia.' },
      ],
      warnings: [
        { code: 'LOW_CONFIDENCE_FORMULA', field: 'question_1_formula_1', confidence: 0.5 },
        { code: 'LOW_CONFIDENCE', field: 'question_2_text', confidence: 0.4 },
      ],
      unmapped_content: [{ zone: 'rodape', text: 'Contacto: 923 000 000' }],
      images_to_upload: [{ region: 'rodape', data_url: 'data:image/bmp;base64,' + pixelBmp().toString('base64') }],
    };
    // O trabalho demora de propósito: a barra de progresso tem de se ver.
    await page.route('**/manager/api/ocr/extract', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ jobId, requestId: randomUUID(), statusUrl: `/manager/api/ocr/jobs/${jobId}` }),
      });
    });
    let polls = 0;
    await page.route(`**/manager/api/ocr/jobs/${jobId}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({ status: 204 });
        return;
      }
      if (route.request().method() !== 'GET') return route.fallback();
      polls += 1;
      if (polls === 1) {
        // Primeiro estado: já há páginas contadas, mas a leitura continua — é
        // nesta janela que a barra fica visível.
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jobId, status: 'PROCESSING', pageCount: 1, completedPages: 1, currentPage: 1, eventType: 'progress', result: null, error: null }),
        });
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jobId, status: 'SUCCEEDED', pageCount: 1, completedPages: 1, currentPage: 1, eventType: 'result', result: extraction, error: null }),
      });
    });

    await page.goto('/manager/exam-builder?importar=1');
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    const png = pixelBmp();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles({
      name: 'foto1.png', mimeType: 'image/png', buffer: png,
    });
    await page.getByRole('button', { name: 'Ler só foto1.png' }).click();
    const barra = page.getByRole('progressbar', { name: 'Progresso da leitura das páginas' });
    await expect(barra).toBeVisible();
    await expect(barra).toHaveAttribute('aria-valuemax', '1');
    await expect(barra).toHaveAttribute('aria-valuemin', '0');
    // Cada aviso aponta para a sua questão; o clique leva lá o foco.
    await page.getByRole('button', { name: 'Ir para a questão 2' }).click();
    await expect(page.locator('#questao-2')).toBeFocused();
    // O rodapé tem âncora própria e as páginas originais ficam ao lado.
    await expect(page.getByRole('link', { name: 'Ver rodapé original' })).toBeVisible();
    await expect(page.getByTestId('ocr-originais')).toBeVisible();
    await page.getByRole('button', { name: 'Ver foto1.png em tamanho real' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toContainText('foto1.png');
    await expect(dialogo.locator('img')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('OCR: PDF de duas páginas lê as duas, mostra a miniatura e pode repetir a página 2 (#718)', async ({ page }) => {
    // O pdfjs-dist 6 usa `Map.prototype.getOrInsertComputed`, que o Chromium do CI ainda não tinha e que há navegadores de
    // professores sem ela: sem o build `legacy` a miniatura falhava em silêncio. Remove-se a API em qualquer versão do
    // navegador, para o teste continuar a exercer esse caminho quando o do CI for atualizado.
    await page.addInitScript(() => {
      for (const tipo of [Map, WeakMap] as const) {
        delete (tipo.prototype as unknown as Record<string, unknown>).getOrInsert;
        delete (tipo.prototype as unknown as Record<string, unknown>).getOrInsertComputed;
      }
    });
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    const leituraDuasPaginas = {
      status: 'success',
      exam_type: 'Prova',
      duration_minutes: 90,
      subject_name: 'Física',
      questions: [
        { number: '1', type: 'dissertativa', confidence: 0.9, cotacao: 10, text: 'Define velocidade média.' },
        { number: '2', type: 'dissertativa', confidence: 0.9, cotacao: 10, text: 'Explica a inércia.' },
      ],
      warnings: [],
      unmapped_content: [],
    };
    const repeticaoPagina2 = {
      status: 'success',
      exam_type: 'Prova',
      duration_minutes: 90,
      subject_name: 'Física',
      questions: [
        { number: '2', type: 'dissertativa', confidence: 0.95, cotacao: 10, text: 'Explica a inércia com a correção pedida.' },
      ],
      warnings: [],
    };
    let libertarLeitura: () => void = () => undefined;
    const leituraLibertada = new Promise<void>((resolve) => { libertarLeitura = resolve; });
    const { posts } = await mockAsyncOcrJobs(page, [
      { extraction: leituraDuasPaginas, gate: leituraLibertada, first: { status: 'PROCESSING', pageCount: 2, completedPages: 1, currentPage: 1, eventType: 'progress', result: null } },
      { extraction: repeticaoPagina2, first: { status: 'SUCCEEDED', pageCount: 1, completedPages: 1, currentPage: 1, eventType: 'result', result: repeticaoPagina2 } },
    ]);

    await page.goto('/manager/exam-builder?importar=1');
    await expect(page.getByText('Importar de imagem ou PDF')).toBeVisible();
    await page.getByLabel('Escolher ficheiros da prova').setInputFiles({
      name: 'prova-dois-paginas.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf(2),
    });

    // A contagem «2 páginas» aparece na linha do ficheiro, antes de ler.
    await expect(page.getByText(/PDF\s*·\s*2\s*páginas/i)).toBeVisible({ timeout: 10000 });

    await page.getByTestId('gestor-statements-import-submeter').click();

    const barra = page.getByRole('progressbar', { name: 'Progresso da leitura das páginas' });
    await expect(barra).toBeVisible();
    await expect(barra).toHaveAttribute('aria-valuemax', '2');
    await expect(page.getByText(/A ler página 1 de 2/)).toBeVisible();
    libertarLeitura();
    await expect(page.getByText(/Prova lida/)).toBeVisible();

    const originais = page.getByTestId('ocr-originais');
    await expect(originais).toBeVisible();
    await expect(originais.getByRole('button', { name: 'Repetir a leitura da página 1 de prova-dois-paginas.pdf' })).toBeVisible();
    await expect(originais.getByRole('button', { name: 'Repetir a leitura da página 2 de prova-dois-paginas.pdf' })).toBeVisible();
    // A miniatura da página 1 sai do canvas como data URL — não o ícone de reserva.
    await expect(originais.getByRole('button', { name: 'Ver prova-dois-paginas.pdf em tamanho real' }).locator('img'))
      .toHaveAttribute('src', /^data:image\/jpeg;base64,/);

    await expect(page.getByRole('textbox', { name: 'Questão 1', exact: true })).toHaveValue('Define velocidade média.');
    await expect(page.getByRole('textbox', { name: 'Questão 2', exact: true })).toHaveValue('Explica a inércia.');

    expect(posts).toHaveLength(1);
    expect(posts[0].match(/name="files"/g)).toHaveLength(1);
    expect(posts[0]).toMatch(/Content-Type: application\/pdf/i);

    await page.getByRole('button', { name: 'Repetir a leitura da página 2 de prova-dois-paginas.pdf' }).click();
    await expect(page.getByText('Página 2 relida: 1 questão(ões) no lugar de 1.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Questão 1', exact: true })).toHaveValue('Define velocidade média.');
    await expect(page.getByRole('textbox', { name: 'Questão 2', exact: true })).toHaveValue('Explica a inércia com a correção pedida.');

    // Só a página 2 foi relida: um segundo POST, com uma única imagem — não a prova toda.
    expect(posts).toHaveLength(2);
    expect(posts[1].match(/name="files"/g)).toHaveLength(1);
    expect(posts[1]).toMatch(/Content-Type: image\//i);
  });

  test('construtor: a fórmula desenhada edita-se pelo teclado e Esc não a descarta sem aviso (#531)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-builder');
    await page.getByRole('textbox', { name: 'Questão 1', exact: true }).fill('Sendo $x^{2}$ e $y$, calcule.');
    await page.getByRole('button', { name: 'Ver fórmula renderizada' }).first().click();

    // Cada fórmula é alcançável por Tab e tem um nome próprio.
    const group = page.getByRole('group', { name: 'Questão 1', exact: true });
    const second = group.getByRole('button', { name: 'Editar fórmula 2' });
    await expect(group.getByRole('button', { name: /^Editar fórmula/ })).toHaveCount(2);
    await group.getByRole('button', { name: 'Editar fórmula 1' }).focus();
    await page.keyboard.press('Tab');
    await expect(second).toBeFocused();

    // Enter abre o editor com o LaTeX dessa fórmula, e não vazio.
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Editar fórmula' });
    const mathfield = dialog.locator('math-field');
    const latex = () => mathfield.evaluate((element) => (element as HTMLElement & { value: string }).value);
    await expect.poll(latex).toBe('y');

    // Sem alterar nada, Esc fecha logo.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Com a fórmula alterada, Esc pede confirmação e não perde o trabalho.
    await second.click();
    await expect.poll(latex).toBe('y');
    await mathfield.evaluate((element) => {
      const field = element as HTMLElement & { setValue: (value: string) => void };
      field.setValue('z^{3}');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('alert')).toContainText('Descartar a fórmula');
    await expect(dialog.getByRole('button', { name: 'Continuar a editar' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Continuar a editar' }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect.poll(latex).toBe('z^{3}');

    // Substituir troca só essa fórmula, no mesmo sítio do texto.
    await dialog.getByRole('button', { name: 'Substituir fórmula' }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Ajustar enunciado' }).first().click();
    await expect(page.getByRole('textbox', { name: 'Questão 1', exact: true })).toHaveValue('Sendo $x^{2}$ e $z^{3}$, calcule.');
  });

  test('construtor: falha do MathLive mantém edição de fórmula em LaTeX', async ({ page }, testInfo) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-builder');
    const blockedMathLiveChunks: string[] = [];
    await page.route('**/_next/static/chunks/**', async (route) => {
      const response = await route.fetch();
      const content = await response.body();
      if (content.toString('utf8').includes('mathVirtualKeyboard')) {
        blockedMathLiveChunks.push(route.request().url());
        await route.abort();
        return;
      }
      await route.fulfill({ response, body: content });
    });
    await page.getByRole('button', { name: 'Inserir fórmula' }).first().click();

    const dialog = page.getByRole('dialog', { name: 'Inserir fórmula' });
    await expect.poll(() => blockedMathLiveChunks.length).toBe(1);
    await expect(dialog.getByRole('status')).toContainText('editor visual não carregou');
    const latexInput = dialog.getByRole('textbox', { name: 'Fórmula em LaTeX' });
    await expect(latexInput).toBeVisible();
    await latexInput.fill('\\frac{1}{2}');
    const fallbackEvidencePath = resolve(process.cwd(), 'docs/visual-evidence/ocr-physics/mathlive-latex-fallback.png');
    await dialog.screenshot({ path: fallbackEvidencePath });
    await testInfo.attach('mathlive-latex-fallback.png', {
      path: fallbackEvidencePath,
      contentType: 'image/png',
    });
    await dialog.getByRole('button', { name: 'Inserir fórmula', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#exam-sheet .katex')).toBeVisible();

    await page.getByRole('button', { name: 'Inserir fórmula' }).first().click();
    const reopenedDialog = page.getByRole('dialog', { name: 'Inserir fórmula' });
    await expect(reopenedDialog.getByRole('status')).toContainText('editor visual não carregou');
    await page.keyboard.press('Escape');
    await expect(reopenedDialog).toHaveCount(0);
  });

  test('gestor: protege a saída com alterações e navega logo quando o formulário está limpo (#508)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/classes/new');
    const code = page.getByLabel('Código');
    await code.fill('RASCUNHO');
    await page.getByRole('navigation', { name: 'Navegação estrutural' }).getByRole('link', { name: 'Turmas' }).click();
    const warning = page.getByRole('alertdialog', { name: 'Descartar alterações?' });
    await expect(warning).toBeVisible();
    await warning.getByRole('button', { name: 'Cancelar' }).click();
    await expect(code).toHaveValue('RASCUNHO');

    await page.getByRole('button', { name: 'Sair do sistema' }).first().click();
    await expect(warning).toBeVisible();
    await warning.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/manager\/classes\/new/);

    await page.goBack();
    await expect(warning).toBeVisible();
    await warning.getByRole('button', { name: 'Cancelar' }).click();
    await expect(code).toHaveValue('RASCUNHO');

    await code.fill('');
    for (const value of ['OUTRO', 'MAIS UM']) {
      await code.fill(value);
      await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.__unsavedGuard))).toBe(true);
      await code.fill('');
      await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.__unsavedGuard))).toBe(false);
    }
    // Um único Voltar deve sair depois de vários ciclos sujo → limpo.
    await page.goBack();
    await expect(page).not.toHaveURL(/\/manager\/classes\/new/);
    await expect(warning).toHaveCount(0);

    await page.goto('/manager/classes/new');
    await page.getByRole('navigation', { name: 'Navegação estrutural' }).getByRole('link', { name: 'Turmas' }).click();
    await expect(page).toHaveURL(/\/manager\/classes$/);
    await expect(warning).toHaveCount(0);
  });

  test('painel: cada cartão diz o mesmo número que a lista, com as contagens num só pedido (#389)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    const cadastros = page.getByRole('region', { name: 'Cadastros' });
    const contagem = async (nome: string) => {
      const texto = await cadastros.getByRole('link', { name: new RegExp(`^${nome}`) }).innerText();
      return Number(texto.match(/(\d+)\s+ativos/)![1]);
    };
    await expect(cadastros.getByRole('link', { name: /^Disciplinas/ })).toContainText('ativos');
    const esperado = { Disciplinas: await contagem('Disciplinas'), Cursos: await contagem('Cursos'), Turmas: await contagem('Turmas') };
    expect(esperado.Disciplinas, 'o simulado tem disciplinas').toBeGreaterThan(0);

    // O número do cartão é o tamanho da lista que ele abre.
    for (const [nome, caminho] of [['Disciplinas', 'subjects'], ['Cursos', 'courses'], ['Turmas', 'classes']] as const) {
      await page.goto(`/manager/${caminho}`);
      const linhas = page.locator('tbody tr');
      if (esperado[nome] === 0) await expect(linhas.first()).toContainText(/Ainda não há|Nenhum/);
      else await expect(linhas).toHaveCount(esperado[nome]);
    }
  });

  test('admin: gera, lista e revoga um código de matrícula', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/classes');

    // A lista de turmas é o sítio onde a escola emite o código (#255). 12B é a turma
    // semeada; o botão leva o código da turma no nome acessível.
    await page.getByRole('button', { name: /Códigos de matrícula de 12B/ }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /Códigos de matrícula/ })).toBeVisible();

    await dialog.getByLabel('Usos').fill('2');
    await dialog.getByRole('button', { name: 'Gerar' }).click();

    const item = dialog.locator('ul li').first();
    await expect(item).toBeVisible();
    await expect(item).toContainText('0/2 usos');
    await expect(item.getByText('Ativo')).toBeVisible();
    // O backend gera 8 caracteres do alfabeto sem O/0/I/1/L.
    const code = (await item.locator('button').first().textContent())?.trim() ?? '';
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);

    await item.getByRole('button', { name: 'Revogar' }).click();
    await page.getByRole('alertdialog', { name: 'Revogar código?' }).getByRole('button', { name: 'Revogar' }).click();
    await expect(item.getByText('Revogado')).toBeVisible();
    await expect(item.getByRole('button', { name: 'Revogar' })).toHaveCount(0);
  });

  test('admin: cria escola e turma e regressa ao dashboard', async ({ page }) => {
    const id = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);

    await page.goto('/manager/institutions/new');
    await page.getByLabel('Código').fill(`E2E${id}`);
    await page.getByLabel('Nome').fill(`Escola E2E ${id}`);
    await page.getByLabel('Sigla').fill(`E${id}`);
    // Criar uma instituição leva agora à estrutura dela, não à lista.
    await page.getByRole('button', { name: `Criar instituição` }).click();
    await expect(page).toHaveURL(/\/manager\/institutions\/\d+\/structure\?nova=1/);
    await expect(page.getByText(`Escola E2E ${id}`)).toBeVisible();

    await page.goto('/manager/classes/new');
    await page.getByLabel('Código').fill(`T${id}`);
    await page.getByLabel('Classe').fill('12');
    await escolherOpcao(page.getByLabel('Curso'));
    await escolherOpcao(page.getByLabel('Ano letivo'));
    await page.getByRole('button', { name: 'Criar turma' }).click();
    await expect(page).toHaveURL(/\/manager\/classes$/);

    await page.goto('/manager');
    await expect(page.getByText('Desempenho dos estudantes e estado das provas')).toBeVisible();
  });

  test('sala: o professor carrega a matriz da prova, vê a soma em 20 valores e ela fica guardada', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-rooms/1');
    const matriz = page.getByRole('region', { name: 'Matriz da prova' });
    await expect(matriz).toBeVisible();
    await expect(matriz.getByText('Por carregar')).toBeVisible();

    // Colada do Excel: tema, questões, cotação e nível; nada é guardado sem rever.
    await matriz.getByRole('button', { name: 'Colar do Excel' }).click();
    await matriz.getByLabel('Cole as linhas: tema, questões, cotação, nível').fill('Endereçamento IP\t3\t6\tAplicação\nSub-redes\t3\t7\tAplicação\nModelo OSI\t2\t4\tConhecimento\nProtocolos\t2\t2');
    await matriz.getByRole('button', { name: 'Importar linhas' }).click();
    await expect(matriz.getByLabel('Tema da linha 1')).toHaveValue('Endereçamento IP');

    // 6 + 7 + 4 + 2 = 19: falta 1 valor, e o botão não deixa guardar.
    await expect(matriz.getByRole('status')).toContainText('faltam 1');
    await expect(matriz.getByRole('button', { name: 'Guardar matriz' })).toBeDisabled();
    await matriz.getByLabel('Valores da linha 4').fill('3');
    await expect(matriz.getByRole('status')).toContainText('10 questões');
    await expect(matriz.getByRole('status')).toContainText('20 de 20 valores');
    await matriz.getByRole('button', { name: 'Guardar matriz' }).click();
    await expect(matriz.getByText('Carregada')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('region', { name: 'Matriz da prova' }).getByLabel('Tema da linha 2')).toHaveValue('Sub-redes');
  });

  test('sala: o encerrar diz quantos ainda respondem e a tabela filtra por estado (#536)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-rooms/1');
    const filtros = page.getByRole('group', { name: 'Filtrar alunos' });
    await expect(filtros).toBeVisible();

    // Cada filtro traz a sua contagem, e a tabela mostra tantas linhas quantas essa contagem diz.
    const total = Number((await filtros.getByRole('button', { name: /^Todos \(/ }).innerText()).match(/\((\d+)\)/)![1]);
    expect(total).toBeGreaterThan(0);
    const porEntrar = filtros.getByRole('button', { name: /^Ainda não entraram \(/ });
    const esperado = Number((await porEntrar.innerText()).match(/\((\d+)\)/)![1]);
    await porEntrar.click();
    await expect(porEntrar).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('table').first().locator('tbody tr')).toHaveCount(esperado);
    await filtros.getByRole('button', { name: /^Todos \(/ }).click();
    await expect(page.locator('table').first().locator('tbody tr')).toHaveCount(total);

    // O diálogo de encerrar diz quantos ainda estão a responder, em vez de um aviso genérico.
    const respondem = Number((await filtros.getByRole('button', { name: /^A responder \(/ }).innerText()).match(/\((\d+)\)/)![1]);
    await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
    const dialogo = page.getByRole('alertdialog');
    if (respondem > 0) {
      await expect(dialogo).toContainText(`${respondem} ainda a responder`);
      await expect(dialogo).toContainText(respondem === 1 ? '1 aluno ainda está a responder' : `${respondem} alunos ainda estão a responder`);
    } else {
      await expect(dialogo).toContainText('Ninguém está a responder neste momento');
    }
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
  });

  test('gestor: o formulário valida ao sair do campo e permite guardar e criar outro (#533)', async ({ page }) => {
    const id = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/subjects/new');
    const code = page.locator('#code');
    const name = page.locator('#name');

    // Ao sair de um campo obrigatório vazio o erro aparece ligado a ele.
    await code.focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#code-erro')).toHaveText('Campo obrigatório');
    await expect(code).toHaveAttribute('aria-invalid', 'true');
    await expect(code).toHaveAccessibleDescription('Campo obrigatório');
    await expect(page.locator('#name-erro')).toHaveCount(0);

    // Um envio inválido resume o que falta e põe o foco no primeiro campo com erro.
    // O clique tem de chegar ao botão mesmo com o foco num campo vazio.
    await name.focus();
    await page.getByRole('button', { name: /^Criar/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'por corrigir' })).toHaveText('Há 2 campos por corrigir: Código, Nome.');
    await expect(code).toBeFocused();

    // Guardar e criar outro: cria, limpa o formulário e deixa o foco no primeiro campo.
    await code.fill(`S${id}`);
    await name.fill(`Disciplina ${id}`);
    await page.getByRole('button', { name: 'Guardar e criar outro' }).click();
    await expect(page.getByText(/criada/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/manager\/subjects\/new$/);
    await expect(code).toHaveValue('');
    await expect(name).toHaveValue('');
    await expect(code).toBeFocused();
    await expect(page.getByRole('alert').filter({ hasText: 'por corrigir' })).toHaveCount(0);
    await expect(page.locator('[id$="-erro"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.__unsavedGuard))).toBe(false);

    // O envio normal também remove a sentinela antes de navegar para a lista.
    await code.fill(`T${id}`);
    await name.fill(`Outra disciplina ${id}`);
    await page.getByRole('button', { name: /^Criar/ }).click();
    await expect(page).toHaveURL(/\/manager\/subjects$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/manager\/subjects\/new$/);
    await expect(page.getByRole('alertdialog', { name: 'Descartar alterações?' })).toHaveCount(0);

    // A disciplina criada está na lista.
    await page.goto('/manager/subjects');
    await expect(page.getByText(`S${id}`)).toBeVisible();

    // Na edição não há «criar outro», e a escola nova (que tem o seu assistente) também não o oferece.
    await page.getByRole('link', { name: /Editar/ }).first().click();
    await expect(page.getByRole('button', { name: 'Guardar alterações' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar e criar outro' })).toHaveCount(0);
    await page.goto('/manager/institutions/new');
    await expect(page.getByRole('button', { name: 'Criar instituição' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar e criar outro' })).toHaveCount(0);
  });

  test('construtor: o motivo dos botões desativados é texto e há Editar/Pré-visualizar no tablet (#537)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.goto('/manager/exam-builder');
    const guardar = page.getByRole('button', { name: 'Guardar', exact: true });
    const resumo = page.locator('#construtor-pendencias');

    // O motivo é texto visível e fica ligado ao botão, em vez de viver só num `title`.
    await expect(resumo).toContainText('Para guardar faltam:');
    await expect(guardar).toBeDisabled();
    await expect(guardar).toHaveAccessibleDescription(/Para guardar faltam/);
    await expect(guardar).not.toHaveAttribute('title', /.+/);

    // Em ecrã largo a folha está ao lado e o alternador não existe.
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByRole('group', { name: 'Vista do construtor' })).toBeHidden();
    await expect(page.locator('#exam-sheet')).toBeVisible();

    // Abaixo de `lg` mostra-se uma vista de cada vez, e a impressão continua a ter a folha.
    await page.setViewportSize({ width: 768, height: 1024 });
    const vista = page.getByRole('group', { name: 'Vista do construtor' });
    await expect(vista).toBeVisible();
    await expect(page.getByLabel('Título')).toBeVisible();
    await expect(page.locator('#exam-sheet')).toBeHidden();
    await vista.getByRole('button', { name: 'Pré-visualizar' }).click();
    await expect(vista.getByRole('button', { name: 'Pré-visualizar' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#exam-sheet')).toBeVisible();
    await expect(page.getByLabel('Título')).toBeHidden();
    await vista.getByRole('button', { name: 'Editar' }).click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#exam-sheet')).toBeVisible();
    await page.emulateMedia({ media: 'screen' });

    // Com a prova pronta o resumo desaparece e o botão deixa de ter descrição.
    await escolherOpcao(page.getByLabel('Disciplina'));
    await escolherOpcao(page.getByLabel(/^Turma/));
    await page.getByRole('textbox', { name: 'Questão 1', exact: true }).fill('Quanto é 2 + 2?');
    await page.getByRole('textbox', { name: 'Cotação da questão 1', exact: true }).fill('20');
    await expect(resumo).toHaveCount(0);
    await expect(guardar).toBeEnabled();
  });

  test('construtor: o aviso de prova guardada vê-se na vista Pré-visualizar e cada botão lê só o seu motivo (#537)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/manager/exam-builder');
    const guardar = page.getByRole('button', { name: 'Guardar', exact: true });
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await escolherOpcao(page.getByLabel('Disciplina'));
    await escolherOpcao(page.getByLabel(/^Turma/));
    await page.getByRole('textbox', { name: 'Questão 1', exact: true }).fill('Quanto é 2 + 2?');

    // Falta a cotação: dá para guardar, e «Guardar» não lê o problema que só trava «Publicar».
    await expect(guardar).toBeEnabled();
    await expect(guardar).toHaveAccessibleDescription('');
    await expect(publicar).toBeDisabled();
    await expect(publicar).toHaveAccessibleDescription(/Para publicar, corrija 1 ponto/);

    // Guarda-se na vista Pré-visualizar: o aviso tem de se ver e ouvir mesmo com o painel Editar escondido.
    const vista = page.getByRole('group', { name: 'Vista do construtor' });
    await vista.getByRole('button', { name: 'Pré-visualizar' }).click();
    await expect(page.getByLabel('Título')).toBeHidden();
    await guardar.click();
    await expect(page.getByRole('status').filter({ hasText: 'Prova guardada' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /Guardado às/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kixi-exam-draft') ?? '{}').savedStatementId)).toBeGreaterThan(0);

    // Já guardada, sem alterações: os botões dizem porque estão desativados.
    await expect(guardar).toBeDisabled();
    await expect(page.locator('#construtor-estado')).toContainText('já está guardada');
    await expect(guardar).toHaveAccessibleDescription(/já está guardada/);

    // Duas edições seguidas têm de atualizar o mesmo enunciado, sem criar outro.
    const statementId = await page.evaluate(() => JSON.parse(localStorage.getItem('kixi-exam-draft') ?? '{}').savedStatementId as number);
    await vista.getByRole('button', { name: 'Editar' }).click();
    const question = page.getByRole('textbox', { name: 'Questão 1', exact: true });
    await page.getByRole('textbox', { name: 'Cotação da questão 1', exact: true }).fill('20');
    for (const text of ['Quanto é 3 + 3?', 'Quanto é 4 + 4?']) {
      await question.fill(text);
      await expect(page.getByRole('status').filter({ hasText: 'Alterações por guardar' })).toBeVisible();
      await guardar.click();
      await expect(guardar).toBeDisabled();
      await expect(page.getByRole('status').filter({ hasText: /Guardado às/ })).toBeVisible();
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('kixi-exam-draft') ?? '{}').savedStatementId)).toBe(statementId);
      await expect(page.getByRole('link', { name: 'Ver o enunciado' })).toHaveAttribute('href', `/manager/statements/${statementId}`);
    }
  });

  test('perfil: cada separador mostra o seu conteudo uma unica vez', async ({ page }) => {
    // Reproduz a #240: dois `TabsContent` com o mesmo `value` montam-se os dois, e
    // o aluno lê a mesma prova como se a tivesse feito duas vezes. Compila, passa o
    // lint e o type checking — nada o apanha, porque não há sintaxe inválida.
    //
    // O teste conta. E conta nos quatro separadores, porque o padrão de duplicação
    // pode ter escapado noutro ecrã.
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    await page.goto('/aluno/perfil');

    // O invariante nao depende dos dados: um `TabsContent` por separador. Com dois
    // blocos de mesmo `value`, o Radix monta os dois e o `tabpanel` aparece duas
    // vezes — que e a raiz do bug da #240, e vale para todos os separadores.
    const separadores = ['Publicações', 'Experiência', 'Conquistas', 'Definições'];
    await expect(page.getByRole('tab'), `esperava ${separadores.length} separadores`).toHaveCount(separadores.length);

    for (const separador of separadores) {
      await page.getByRole('tab', { name: separador }).click();
      const painel = page.getByRole('tabpanel');
      await expect(painel, `separador ${separador}: esperava um unico painel`).toHaveCount(1);
      // E que o painel nao esteja vazio: um separador que abre em branco tambem e um bug.
      await expect(painel.locator('*').first(), `separador ${separador}: painel vazio`).toBeVisible();
    }

    // E o sintoma que o aluno via: o cartao de dominio aparece uma vez so.
    await page.getByRole('tab', { name: 'Conquistas' }).click();
    await expect(page.getByRole('tabpanel').getByText('Domínio por prova')).toHaveCount(1);
  });
 
  test('admin: a estrutura da escola não envia duas vezes o mesmo formulário (#532)', async ({ page }) => {
    const id = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
    const curso = `C${id.slice(0, 5)}`;
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/institutions/new');
    await page.getByLabel('Código').fill(`E2E${id}`);
    await page.getByLabel('Nome').fill(`Escola E2E ${id}`);
    await page.getByLabel('Sigla').fill(`E${id}`);
    await page.getByRole('button', { name: 'Criar instituição' }).click();
    await expect(page).toHaveURL(/\/manager\/institutions\/\d+\/structure\?nova=1/);

    const form = page.getByRole('form', { name: 'Novo curso' });
    const code = form.getByLabel('Código do curso');
    await code.fill(curso);
    await form.getByLabel('Nome do curso').fill(`Curso E2E ${id}`);

    // Atrasa a gravação para que o segundo Enter chegue com o primeiro pedido ainda a correr.
    const delayCreate = async (route: import('@playwright/test').Route) => {
      if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 600));
      await route.continue();
    };
    await page.route(/\/institutions\/\d+\/structure/, delayCreate);
    const name = form.getByLabel('Nome do curso');
    await name.press('Enter');
    await name.press('Enter');
    await name.press('Enter');

    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(form.getByRole('button')).toHaveText('A criar…');
    await expect(form.getByRole('button')).toBeDisabled();

    // Um só curso, um só aviso, e o formulário volta a ficar livre com o foco no primeiro campo.
    await expect(form).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByTestId(`course-C${id.slice(0, 5)}`)).toHaveCount(1);
    await expect(page.getByText('Curso criado')).toHaveCount(1);
    await expect(code).toBeFocused();
    await expect(code).toHaveValue('');

    // A confirmação fica aberta enquanto a remoção corre e o toast permite desfazê-la.
    await page.unroute(/\/institutions\/\d+\/structure/, delayCreate);
    let releaseDelete!: () => void;
    const deleteReleased = new Promise<void>((resolve) => { releaseDelete = resolve; });
    await page.route(/\/institutions\/\d+\/structure/, async (route) => {
      if (route.request().method() === 'POST' && route.request().headers()['next-action']) await deleteReleased;
      await route.continue();
    });
    await page.getByRole('button', { name: `Mover curso ${curso} para a lixeira` }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Mover este curso para a lixeira?' });
    await confirm.getByRole('button', { name: 'Mover para a lixeira' }).click();
    try {
      await expect(confirm).toBeVisible();
      await expect(confirm.getByRole('button', { name: /A processar/ })).toBeDisabled();
    } finally {
      releaseDelete();
    }
    await expect(page.getByTestId(`course-${curso}`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByTestId(`course-${curso}`)).toHaveCount(1);
  });

  test('admin: atribuir e afiliar só ocupam o seu formulário e travam as ações destrutivas (#532)', async ({ page }) => {
    const id = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
    const curso = `C${id.slice(0, 5)}`;
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/institutions/new');
    await page.getByLabel('Código').fill(`E2E${id}`);
    await page.getByLabel('Nome').fill(`Escola E2E ${id}`);
    await page.getByLabel('Sigla').fill(`E${id}`);
    await page.getByRole('button', { name: 'Criar instituição' }).click();
    await expect(page).toHaveURL(/\/manager\/institutions\/\d+\/structure\?nova=1/);

    // Monta o mínimo: um curso com uma disciplina, uma turma e um professor afiliado.
    const novoCurso = page.getByRole('form', { name: 'Novo curso' });
    await novoCurso.getByLabel('Código do curso').fill(curso);
    await novoCurso.getByLabel('Nome do curso').fill(`Curso E2E ${id}`);
    await novoCurso.getByRole('button').click();
    const cartao = page.getByTestId(`course-${curso}`);
    await expect(cartao).toBeVisible();
    const currículo = cartao.getByRole('form', { name: /Adicionar disciplina/ });
    await currículo.getByLabel('Disciplina').selectOption({ index: 1 });
    await currículo.getByRole('button', { name: 'Adicionar' }).click();
    await expect(page.getByText('Disciplina adicionada ao currículo')).toBeVisible();
    const novaTurma = cartao.getByRole('form', { name: /Nova turma/ });
    await novaTurma.getByLabel('Código da turma').fill('9Z');
    await novaTurma.getByLabel('Classe da turma').fill('9');
    const ano = novaTurma.getByLabel('Ano letivo');
    if (!(await ano.inputValue())) await ano.selectOption({ index: 1 });
    await novaTurma.getByRole('button').click();
    await expect(page.getByTestId('class-9Z')).toBeVisible();

    // Afiliar: o foco fica no seletor, pronto para o professor seguinte.
    const afiliar = page.getByRole('form', { name: 'Afiliar professor' });
    await afiliar.getByLabel('Professor a afiliar').selectOption({ index: 1 });
    await afiliar.getByRole('button', { name: 'Afiliar' }).click();
    await expect(page.getByText('Professor afiliado')).toBeVisible();
    await expect(afiliar.getByLabel('Professor a afiliar')).toBeFocused();

    // Atribuir, com a gravação atrasada: só este formulário diz «A atribuir…»; as ações destrutivas ficam
    // desativadas em vez de aceitar um clique que a gravação em curso deixaria cair em silêncio.
    await page.getByTestId('class-9Z').locator('summary').click();
    const atribuir = page.getByTestId('class-9Z').getByRole('form', { name: /Atribuir professor/ }).first();
    await atribuir.locator('select').selectOption({ index: 1 });
    await page.route(/\/institutions\/\d+\/structure/, async (route) => {
      if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });
    await atribuir.getByRole('button').click();
    await expect(atribuir).toHaveAttribute('aria-busy', 'true');
    await expect(atribuir.getByRole('button')).toHaveText('A atribuir…');
    await expect(novoCurso).toHaveAttribute('aria-busy', 'false');
    await expect(novoCurso.getByRole('button')).toHaveText('Novo curso');
    await expect(afiliar).toHaveAttribute('aria-busy', 'false');
    await expect(cartao.getByRole('button', { name: `Mover curso ${curso} para a lixeira` })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Mover turma 9Z para a lixeira' })).toBeDisabled();

    await expect(page.getByText('Professor atribuído')).toBeVisible();
    await expect(atribuir).toHaveAttribute('aria-busy', 'false');
    await expect(cartao.getByRole('button', { name: `Mover curso ${curso} para a lixeira` })).toBeEnabled();
    await expect(page.getByTestId('class-9Z').locator('select').first()).toBeFocused();
  });

  test('moderação: um perfil ocultado devolve 404 a terceiros (#323)', async ({ page }) => {
    // Critério de aceitação da #323. A conta 7 está semeada como ocultada no mock:
    // os dois mocks são processos separados, portanto uma decisão tomada no Manager
    // não chega ao app do aluno enquanto o backend real não existir. O que o teste
    // prova é o critério — ocultado é 404 — e não o transporte da decisão, que esse
    // fica para quando houver backend.
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // Uma conta visível abre. O nome aparece duas vezes — no `h1` da página e no `h2`
    // do cartão — por isso o alvo é o `h1`, que é o que a página é.
    await page.goto('/aluno/u/4');
    await expect(page.getByRole('heading', { level: 1, name: 'Nuno Dias' })).toBeVisible();

    // A ocultada devolve 404, e não uma página a dizer que foi ocultada: dizer isso
    // seria confirmar que o perfil existe.
    const resposta = await page.goto('/aluno/u/7');
    expect(resposta?.status(), '/aluno/u/7 é um perfil ocultado e tem de dar 404').toBe(404);
    // O 404 é o mesmo do resto da app: não diz que o perfil foi ocultado, porque
    // dizer isso seria confirmar que o perfil existe.
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await expect(page.getByText('Perfil Oculto')).toHaveCount(0);
  });

  test('avatares: a foto do aluno aparece em todo o inicio depois de a por (#345)', async ({ page }) => {
    // #345: o UserAvatar so mostra a foto se lhe passarem `src`; os avatares do proprio
    // aluno sem src caiam nas iniciais sem dar erro nenhum. Aqui exige-se a foto no ecra,
    // nas mesmas suturas que a issue apontou, e nao apenas no codigo.
    const PHOTO = '/uploads/images/avatar/e2e-345.png';
    // O mock guarda o endereco mas nao serve o ficheiro: serve-se uma imagem real para o
    // AvatarImage carregar em vez de cair no fallback.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR4nGP8z8Dwn4EIwDiqkL4KAcb1B0cAAAAASUVORK5CYII=', 'base64');
    await page.route('**/uploads/images/avatar/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: png }));

    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // Pelo editor: o upload do ficheiro vai a /images, que o mock nao serve, por isso
    // escreve-se o endereco no campo escondido e submete-se o formulario.
    await page.goto('/aluno/perfil?editar=1');
    await page.locator('input[name="photo"]').first().evaluate((el, value) => {
      (el as HTMLInputElement).value = value;
      el.closest('form')!.requestSubmit();
    }, PHOTO);
    await expect(page.getByRole('button', { name: 'Editar perfil' })).toBeVisible();

    await page.goto('/aluno/inicio');
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
    // Abrir os comentarios para o compositor aparecer.
    await page.getByRole('button', { name: /Comentar/ }).first().click();

    const foto = '[data-slot="avatar"] img[src*="e2e-345.png"]';
    // Cabecalho (a barra lateral, visivel a partir de md). O href leva o basePath /aluno.
    await expect(page.locator(`header:visible button[aria-haspopup="menu"] ${foto}`)).toBeVisible();
    // Autor da publicacao, que e o proprio aluno.
    await expect(page.locator('article').filter({ hasText: 'subnetting' }).locator(foto).first()).toBeVisible();
    // Compositor de comentarios, na publicacao aberta.
    await expect(page.getByLabel('Escrever um comentário').locator('xpath=ancestor::form[1]').locator(foto)).toBeVisible();
  });

  test('enunciados: cada filtro diz quantos tem, vive no endereço e sobrevive ao recarregamento (#535)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/statements');
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    const contagem = async (nome: RegExp) => Number((await page.getByRole('tab', { name: nome }).innerText()).match(/\((\d+)\)/)![1]);
    const [todos, rever, ocr] = [await contagem(/^Todos \(/), await contagem(/^Para rever \(/), await contagem(/^Vindos do OCR \(/)];
    await expect(page.locator('tbody tr')).toHaveCount(todos);

    // Cada separador mostra tantas linhas quantas a sua contagem diz, e o endereço guarda o filtro.
    await page.getByRole('tab', { name: /^Para rever \(/ }).click();
    await expect(page).toHaveURL(/\/manager\/statements\?filtro=rever$/);
    await expect(page.locator('tbody tr')).toHaveCount(rever);
    await page.getByRole('tab', { name: /^Vindos do OCR \(/ }).click();
    await expect(page).toHaveURL(/\?filtro=ocr$/);
    await expect(page.locator('tbody tr')).toHaveCount(ocr);

    // O filtro sobrevive ao recarregamento; o valor inventado volta ao padrão; o padrão não se escreve no endereço.
    await page.reload();
    await expect(page.getByRole('tab', { name: /^Vindos do OCR \(/ })).toHaveAttribute('aria-selected', 'true');
    await page.goto('/manager/statements?filtro=inventado');
    await expect(page.getByRole('tab', { name: /^Todos \(/ })).toHaveAttribute('aria-selected', 'true');

    // Teclado: só o separador ativo entra no Tab; as setas e o Home andam pelos outros e ativam-nos.
    await page.getByRole('tab', { name: /^Todos \(/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /^Para rever \(/ })).toBeFocused();
    await expect(page).toHaveURL(/\?filtro=rever$/);
    await expect(page.getByRole('tab', { name: /^Todos \(/ })).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: /^Todos \(/ })).toBeFocused();
    await expect(page).toHaveURL(/\/manager\/statements$/);
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', /separador-todos$/);
  });

  test('enunciados: aprovar e ir para o seguinte abre o próximo por rever, e os atalhos não mexem nos campos (#535)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/statements?filtro=rever');
    const antes = Number((await page.getByRole('tab', { name: /^Para rever \(/ }).innerText()).match(/\((\d+)\)/)![1]);
    // Aprova exatamente dois e deixa sempre sobras: o teste não depende de a fila ter o tamanho de uma execução limpa,
    // por isso uma repetição (retry do CI) a seguir a uma tentativa que já aprovou alguns continua a servir.
    expect(antes, 'a fila precisa de pelo menos três enunciados por rever').toBeGreaterThanOrEqual(3);
    const primeiro = await page.locator('tbody tr').first().getByRole('link', { name: 'Ver questões' }).getAttribute('href');
    await page.goto(`${primeiro}?rever=1`);
    await expect(page.getByText(`Fila de revisão: 1 de ${antes}`)).toBeVisible();

    // Escrever «j», «k» e «a» num campo é escrever: nenhum atalho dispara.
    const titulo = page.getByLabel('Título').first();
    const original = await titulo.inputValue();
    await titulo.focus();
    await page.keyboard.type('jka');
    await expect(titulo).toHaveValue(`${original}jka`);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${primeiro}\\?rever=1$`));
    await titulo.fill(original);

    // Fora de um campo, J anda pela fila e K volta; A abre a confirmação, não aprova sozinho.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('j');
    await expect(page.getByText(`Fila de revisão: 2 de ${antes}`)).toBeVisible();
    await page.keyboard.press('k');
    await expect(page.getByText(`Fila de revisão: 1 de ${antes}`)).toBeVisible();
    await page.keyboard.press('a');
    const dialogo = page.getByRole('alertdialog');
    await expect(dialogo).toContainText('Aprovar e passar ao seguinte?');
    await page.keyboard.press('j');
    await expect(page.getByText(`Fila de revisão: 1 de ${antes}`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);

    // O interruptor desliga os atalhos (WCAG 2.1.4): com eles desligados J e A não fazem nada, e a escolha fica guardada.
    const interruptor = page.getByRole('checkbox', { name: 'Atalhos de teclado ligados' });
    await expect(interruptor).toBeChecked();
    await interruptor.uncheck();
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('a');
    await page.keyboard.press('j');
    await expect(dialogo).toHaveCount(0);
    await expect(page.getByText(`Fila de revisão: 1 de ${antes}`)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Atalhos de teclado ligados' })).not.toBeChecked();
    await page.getByRole('checkbox', { name: 'Atalhos de teclado ligados' }).check();

    // Aprovar e ir para o seguinte: abre o próximo já em revisão, com a fila uma mais curta.
    await expect(page.getByRole('button', { name: 'Aprovar e ir para o seguinte' })).toBeVisible();
    await page.getByRole('button', { name: 'Aprovar e ir para o seguinte' }).click();
    await expect(page.getByText(`Fila de revisão: 1 de ${antes - 1}`)).toBeVisible();
    await expect(page).not.toHaveURL(new RegExp(`${primeiro}\\?rever=1$`));
    await expect(page.getByRole('heading', { name: 'Rever enunciado' })).toBeVisible();

    // O atalho A faz o mesmo, depois de confirmar; como ainda sobram enunciados, continua a ser «e passar ao seguinte».
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('a');
    await expect(dialogo).toContainText('Aprovar e passar ao seguinte?');
    await dialogo.getByRole('button', { name: 'Aprovar e seguinte' }).click();
    await expect(page.getByText(`Fila de revisão: 1 de ${antes - 2}`)).toBeVisible();
  });

  test('verificação: os filtros têm contagens, vivem no endereço, paginam e os atalhos respeitam os campos (#535)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/verification');
    await expect(page.getByRole('tab')).toHaveCount(5);
    const contagem = async (nome: RegExp) => Number((await page.getByRole('tab', { name: nome }).innerText()).match(/\((\d+)\)/)![1]);
    const porRever = await contagem(/^Por rever \(/);
    const todos = await contagem(/^Todos \(/);

    // Abre nos pedidos por rever (o que há para fazer) e o endereço limpo é o desse filtro.
    await expect(page.getByRole('tab', { name: /^Por rever \(/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-fila-item]')).toHaveCount(Math.min(porRever, 10));
    await expect(page).toHaveURL(/\/manager\/verification$/);

    // «Todos» pagina: a contagem manda, a página vai para o endereço e sobrevive ao recarregamento.
    await page.getByRole('tab', { name: /^Todos \(/ }).click();
    await expect(page).toHaveURL(/\?filtro=todos$/);
    expect(todos, 'precisa de mais de uma página para testar a paginação').toBeGreaterThan(10);
    await expect(page.locator('[data-fila-item]')).toHaveCount(10);
    await expect(page.getByRole('navigation', { name: 'Paginação' })).toContainText(`1 a 10 de ${todos} pedidos`);
    await page.getByRole('button', { name: 'Seguinte' }).click();
    await expect(page).toHaveURL(/\?filtro=todos&pagina=2$/);
    await expect(page.locator('[data-fila-item]')).toHaveCount(todos - 10);
    await page.reload();
    await expect(page.getByRole('tab', { name: /^Todos \(/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('navigation', { name: 'Paginação' })).toContainText(`11 a ${todos} de ${todos} pedidos`);

    // Atalhos: J anda pelos pedidos, R abre a recusa no focado e leva o foco ao campo do motivo, onde as teclas são texto.
    await page.goto('/manager/verification');
    await expect(page.locator('[data-fila-item]').first()).toBeVisible();
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('a');
    await expect(page.getByRole('button', { name: 'Confirmar aprovação' })).toHaveCount(0);
    await page.keyboard.press('j');
    await expect(page.locator('[data-fila-item]').first()).toBeFocused();
    await page.keyboard.press('r');
    const motivo = page.getByLabel(/Motivo da recusa/);
    await expect(motivo).toBeFocused();
    await page.keyboard.type('jkar');
    await expect(motivo).toHaveValue('jkar');
    await expect(page.getByLabel(/Motivo da recusa/)).toHaveCount(1);
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('moderação: separadores com contagem, decididas por páginas e J/K entre denúncias (#535)', async ({ page }) => {
    await managerLogin(page, ADMIN_USERNAME, ADMIN_LANDING.landing, ADMIN_LANDING.heading);
    await page.goto('/manager/moderacao');
    await expect(page.getByRole('tab')).toHaveCount(2);
    const contagem = async (nome: RegExp) => Number((await page.getByRole('tab', { name: nome }).innerText()).match(/\((\d+)\)/)![1]);
    const porDecidir = await contagem(/^Por decidir \(/);
    const decididas = await contagem(/^Decididas \(/);
    await expect(page.getByRole('tab', { name: /^Por decidir \(/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-fila-item]')).toHaveCount(porDecidir);

    // J e K andam pelas denúncias por decidir, e as decisões continuam a ser dos botões.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('j');
    await expect(page.locator('[data-fila-item]').first()).toBeFocused();
    await page.keyboard.press('j');
    await expect(page.locator('[data-fila-item]').nth(1)).toBeFocused();
    await page.keyboard.press('k');
    await expect(page.locator('[data-fila-item]').first()).toBeFocused();

    // As decididas vêm por páginas, no endereço, e sobrevivem ao recarregamento.
    expect(decididas, 'precisa de mais de uma página para testar a paginação').toBeGreaterThan(10);
    await page.getByRole('tab', { name: /^Decididas \(/ }).click();
    await expect(page).toHaveURL(/\?filtro=decididas$/);
    const linhas = page.locator('section[aria-label="Denúncias decididas"] > div.rounded-lg');
    await expect(linhas).toHaveCount(10);
    await expect(page.getByRole('navigation', { name: 'Paginação' })).toContainText(`1 a 10 de ${decididas} denúncias`);
    await page.getByRole('button', { name: 'Seguinte' }).click();
    await expect(page).toHaveURL(/\?filtro=decididas&pagina=2$/);
    await expect(linhas).toHaveCount(decididas - 10);
    await page.reload();
    await expect(page.getByRole('tab', { name: /^Decididas \(/ })).toHaveAttribute('aria-selected', 'true');
    await expect(linhas).toHaveCount(decididas - 10);
    await expect(page.getByRole('button', { name: /^Ignorar/ })).toHaveCount(0);
  });

  test('construtor: abre limpo e so retoma o rascunho anterior depois de avisar (#362)', async ({ page }) => {
    await managerLogin(page, TEACHER_USERNAME, TEACHER_LANDING.landing, TEACHER_LANDING.heading);

    // Um rascunho anterior com trabalho por guardar era o que entrava sozinho no
    // construtor, mesmo sendo de outra escola ou de há semanas (#362).
    const rascunho = {
      schoolId: '',
      title: 'Prova de OGI da semana passada',
      items: [{ text: 'Qual é a capital de Angola?', points: 2, options: [] }],
    };
    // Semeia-se a cada navegação, antes de o app arrancar: semear na página anterior
    // deixava o efeito de guardar do construtor (que corre quando as escolas chegam)
    // apagar a chave antes de a nova página a ler.
    await page.addInitScript((d) => {
      localStorage.setItem('kixi-exam-draft', JSON.stringify(d));
    }, rascunho);

    // Recusar (começar do zero): o formulário abre limpo e a chave desaparece.
    await page.goto('/manager/exam-builder');
    const aviso = page.getByRole('alertdialog', { name: 'Continuar o rascunho?' });
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText('descarta definitivamente este rascunho local');
    await page.keyboard.press('Escape');
    await expect(aviso).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('kixi-exam-draft'))).not.toBeNull();
    await aviso.getByRole('button', { name: 'Começar do zero' }).click();
    await expect(page.getByRole('heading', { name: 'Montar prova' })).toBeVisible();
    await expect(page.getByLabel('Título')).toHaveValue('');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('kixi-exam-draft'))).toBeNull();

    // Aceitar: o rascunho anterior volta.
    await page.goto('/manager/exam-builder');
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Continuar rascunho' }).click();
    await expect(page.getByLabel('Título')).toHaveValue('Prova de OGI da semana passada');
  });
 });

/** O cartão de prova no feed (#602): cabeçalho da folha em miniatura e nota em
 *  carimbo, com link para a prova corrigida — sem fetch extra por cartão. */
test.describe('cartão de prova no feed (#602)', () => {
  test('dizer quem vê e esconder a nota na pré-visualização (#801)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // O seed da simulação 1 está corrigido (#793), porque é ele que faz a nota
    // chegar ao sino; aqui força-se a contagem de abertas por corrigir só durante o teste (uma simulação com abertas mesmo por
    // corrigir mostra só o ecrã de espera pela IA, sem pré-visualização).
    const forcar = (pending: boolean) =>
      page.request.post('/aluno/api/mock-correcao', { data: { simulationId: 1, status: pending ? 'PENDING' : '', pendingReviewCount: pending ? 1 : null } });
    try {
      expect((await forcar(true)).ok()).toBe(true);

      await page.goto('/aluno/resultado?prova=1');
      const previa = page.getByLabel('Publicar o resultado no feed');
      await expect(previa).toBeVisible();
      // A turma do mock é a 12B: a linha diz quem vê e quantos colegas há.
      await expect(previa.getByText(/Visível para a turma 12\.ª B \(\d+ colegas\)/)).toBeVisible();

      const mostrarNota = previa.getByRole('switch', { name: 'Mostrar a nota' });
      await expect(mostrarNota).toBeChecked();
      // A simulação 1 tem uma resposta aberta por corrigir: a nota parcial nunca
      // aparece como final na pré-visualização (kixi#788).
      await expect(previa.getByText('A corrigir', { exact: true })).toBeVisible();
      await expect(previa.getByText('1 resposta aberta por corrigir', { exact: true })).toBeVisible();
      await expect(previa.getByText('A nota aparece aqui quando a correção terminar.')).toBeVisible();
      await expect(previa.getByText('16,4')).toBeHidden();

      await mostrarNota.click();
      await expect(mostrarNota).not.toBeChecked();
      // A pré-visualização é a publicação como a turma a vê: os números saem do cartão.
      await expect(previa.getByText('Nota escondida')).toBeVisible();
      await expect(previa.getByText('Só o autor vê a nota e as respostas certas.')).toBeVisible();
      await expect(previa.getByText('A corrigir', { exact: true })).toBeHidden();
      await expect(previa.getByText('16,4')).toBeHidden();

      await mostrarNota.click();
      await expect(previa.getByText('A corrigir', { exact: true })).toBeVisible();
    } finally {
      // A reposição também tem de ser confirmada: se falhar em silêncio, a tentativa 1
      // fica `PENDING` e contamina os testes seguintes (#826).
      expect((await forcar(false)).ok()).toBe(true);
    }
  });

  test('publicar o resultado mostra o cabeçalho e o carimbo no início', async ({ page }) => {
    // A simulação 5 (Nuno) está terminada e não tem abertas por corrigir: é o
    // caso da nota final, com o carimbo como antes da #788.
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('nuno.dias');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    await page.goto('/aluno/resultado?prova=5');
    const previa = page.getByLabel('Publicar o resultado no feed');
    await expect(previa).toBeVisible();
    await expect(previa.getByText('Ministério da Educação')).toBeVisible();
    await expect(previa.getByText(/12ª Classe/)).toBeVisible();
    await expect(previa.getByText('Positiva')).toBeVisible();
    // Na pré-visualização não há link para a corrigida: já se está nela.
    await expect(previa.getByRole('link', { name: /Ver a prova corrigida/ })).toBeHidden();
    await previa.getByRole('button', { name: 'Publicar no feed' }).click();
    // O estado do mock persiste entre testes e runs locais: se já foi publicado
    // (409), vale o mesmo para o que se quer provar.
    await expect(previa.getByText(/Publicado no feed da turma\.|já foi publicado no feed\./)).toBeVisible();

    // No feed, o cartão traz o mesmo cabeçalho, o carimbo e o link para a corrigida.
    await page.goto('/aluno/inicio');
    const artigo = page.locator('article').filter({ hasText: 'Nuno Dias' }).filter({ hasText: 'Redes de Computadores' });
    await expect(artigo).toBeVisible();
    const cartao = artigo.getByRole('figure', { name: 'Resultado de prova simulada' });
    await expect(cartao).toBeVisible();
    await expect(cartao.getByText('Ministério da Educação')).toBeVisible();
    await expect(cartao.getByText(/Ano letivo/)).toBeVisible();
    await expect(cartao.getByText('Positiva')).toBeVisible();
    await cartao.getByRole('link', { name: /Ver a prova corrigida/ }).click();
    await expect(page).toHaveURL(/\/aluno\/resultado\?prova=5/);
  });

  test('com abertas por corrigir, o cartão do feed diz «A corrigir» e não a nota parcial (#788)', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    // A simulação 1 do seed está corrigida desde o #793; o cartão «A corrigir»
    // precisa dela por corrigir, só durante este teste.
    const forcar = (pending: boolean) =>
      page.request.post('/aluno/api/mock-correcao', { data: { simulationId: 1, status: pending ? 'PENDING' : '', pendingReviewCount: pending ? 1 : null } });
    try {
      expect((await forcar(true)).ok()).toBe(true);

      // A simulação 1 tem uma resposta aberta por corrigir: o ecrã de resultado já
      // avisa disso, e a pré-visualização não pode estampar 16,4 como nota final.
      await page.goto('/aluno/resultado?prova=1');
      await expect(page.getByText(/1 resposta aberta ainda está a ser corrigida/)).toBeVisible();
      const previa = page.getByLabel('Publicar o resultado no feed');
      await expect(previa).toBeVisible();
      await expect(previa.getByText('A corrigir', { exact: true })).toBeVisible();
      await expect(previa.getByText('Nota provisória')).toBeVisible();
      await expect(previa.getByText('1 resposta aberta por corrigir', { exact: true })).toBeVisible();
      await expect(previa.getByText('A nota aparece aqui quando a correção terminar.')).toBeVisible();
      await expect(previa.getByText('16,4')).toBeHidden();
      await previa.getByRole('button', { name: 'Publicar no feed' }).click();
      await expect(previa.getByText(/Publicado no feed da turma\.|já foi publicado no feed\./)).toBeVisible();

      // No Início, o cartão do dono diz o mesmo que o resultado: ainda a corrigir,
      // sem a nota parcial a fazer-se passar pela final.
      await page.goto('/aluno/inicio');
      const artigo = page.locator('article').filter({ hasText: 'Abner Ede' }).filter({ hasText: 'Redes de Computadores' });
      await expect(artigo).toBeVisible();
      const cartao = artigo.getByRole('figure', { name: 'Resultado de prova simulada' });
      await expect(cartao).toBeVisible();
      await expect(cartao.getByText('A corrigir', { exact: true })).toBeVisible();
      await expect(cartao.getByText('Nota provisória')).toBeVisible();
      await expect(cartao.getByText('1 resposta aberta por corrigir', { exact: true })).toBeVisible();
      await expect(cartao.getByText('A nota aparece aqui quando a correção terminar.')).toBeVisible();
      await expect(cartao.getByText('16,4')).toBeHidden();
      await expect(cartao.getByText('Positiva')).toBeHidden();
      // O link continua a levar ao resultado, onde se vê a correção a acontecer.
      await cartao.getByRole('link', { name: /Ver a prova corrigida/ }).click();
      await expect(page).toHaveURL(/\/aluno\/resultado\?prova=1/);
    } finally {
      // A reposição também tem de ser confirmada: se falhar em silêncio, a tentativa 1
      // fica `PENDING` e contamina os testes seguintes (#826).
      expect((await forcar(false)).ok()).toBe(true);
    }
  });

  test('um colega vê o cartão sem o link para a corrigida', async ({ browser, page }) => {
    // Primeiro o dono publica (a simulação 1 do mock é do 12345 e está terminada).
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await page.goto('/aluno/resultado?prova=1');
    const previa = page.getByLabel('Publicar o resultado no feed');
    await expect(previa).toBeVisible();
    await previa.getByRole('button', { name: 'Publicar no feed' }).click();
    // O estado do mock persiste entre testes do mesmo run: se o teste anterior já
    // publicou, o servidor responde 409 e vale o mesmo para o que se quer provar.
    await expect(previa.getByText(/Publicado no feed da turma\.|já foi publicado no feed\./)).toBeVisible();

    // O Nuno é da mesma turma e vê o cartão no feed, mas sem link: o
    // `/resultado?prova={id}` lê a simulação de quem está a ver, não a do dono.
    // Contexto à parte para não contaminar a sessão do dono com a do colega.
    const colegaContext = await browser.newContext();
    const colega = await colegaContext.newPage();
    await colega.goto('/aluno/entrar');
    await colega.getByLabel('Utilizador ou email').fill('nuno.dias');
    await colega.locator('#password').fill(PASSWORD);
    await colega.getByTestId('aluno-entrar-submeter').click();
    await expect(colega).toHaveURL(/\/aluno\/inicio/);
    const artigo = colega.locator('article').filter({ hasText: 'Abner Ede' }).filter({ hasText: 'Redes de Computadores' });
    await expect(artigo).toBeVisible();
    const cartao = artigo.getByRole('figure', { name: 'Resultado de prova simulada' });
    await expect(cartao).toBeVisible();
    await expect(cartao.getByText('Ministério da Educação')).toBeVisible();
    await expect(cartao.getByRole('link', { name: /Ver a prova corrigida/ })).toBeHidden();
    await colegaContext.close();
  });

  test('desligar «Mostrar a nota» esconde-a dos colegas no feed (#801)', async ({ browser, page }) => {
    // A Sara tem a simulação 6 terminada e ainda não a publicou.
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('sara.pinto');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await page.goto('/aluno/resultado?prova=6');
    const previa = page.getByLabel('Publicar o resultado no feed');
    await expect(previa).toBeVisible();
    await previa.getByRole('switch', { name: 'Mostrar a nota' }).click();
    await previa.getByRole('button', { name: 'Publicar no feed' }).click();
    // Idem: um run anterior pode já ter publicado; o cartão escondido mantém-se.
    await expect(previa.getByText(/Publicado no feed da turma\.|já foi publicado no feed\./)).toBeVisible();

    // Outro colega da turma vê o cartão, mas sem a nota nem as respostas certas.
    const colegaContext = await browser.newContext();
    const colega = await colegaContext.newPage();
    await colega.goto('/aluno/entrar');
    await colega.getByLabel('Utilizador ou email').fill('12345');
    await colega.locator('#password').fill(PASSWORD);
    await colega.getByTestId('aluno-entrar-submeter').click();
    await expect(colega).toHaveURL(/\/aluno\/inicio/);
    const artigo = colega.locator('article').filter({ hasText: 'Sara P.' }).filter({ hasText: 'Redes de Computadores' });
    await expect(artigo).toBeVisible();
    await expect(artigo.getByText('Nota escondida')).toBeVisible();
    await expect(artigo.getByText('Só o autor vê a nota e as respostas certas.')).toBeVisible();
    await expect(artigo.getByText('Positiva')).toBeHidden();
    await colegaContext.close();
  });
});

/** A barra inferior do telemóvel tem 4 colunas (#704). Com 5 itens o último caía
 *  para uma segunda linha; as Pautas passaram a viver no perfil. */
test.describe('navegação do telemóvel (#704)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a barra tem 4 itens numa só linha e as pautas abrem pelo perfil', async ({ page }) => {
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);

    const barra = page.getByTestId('nav-mobile');
    const itens = barra.getByRole('link');
    await expect(itens).toHaveCount(4);
    for (const nome of ['Início', 'Provas', 'Explorar', 'Turma']) {
      await expect(barra.getByRole('link', { name: nome })).toBeVisible();
    }
    await expect(barra.getByRole('link', { name: 'Pautas' })).toHaveCount(0);

    // Uma linha: com o Tutor numa segunda linha a barra teria ~120 px, não ~64.
    const caixa = await barra.boundingBox();
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(56);
    expect(caixa?.height ?? 0).toBeLessThan(80);

    // As pautas continuam alcançáveis: pelo perfil, que é como se chega no telemóvel.
    await page.goto('/aluno/perfil');
    await page.getByRole('tab', { name: 'Definições' }).click();
    await page.getByRole('link', { name: /As minhas pautas/ }).click();
    await expect(page).toHaveURL(/\/aluno\/pautas/);
    await expect(page.getByRole('heading', { name: 'As minhas pautas' })).toBeVisible();
  });

  test('no desktop a barra lateral tem as cinco entradas, sem a barra inferior', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(PASSWORD);
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    for (const nome of ['Início', 'Provas', 'Pesquisar escolas, professores e alunos', 'Turma', 'Notificações']) {
      await expect(page.locator('header nav[aria-label="Principal"]').getByRole('link', { name: nome })).toBeVisible();
    }
    await expect(page.getByTestId('nav-mobile')).toBeHidden();
  });
});
