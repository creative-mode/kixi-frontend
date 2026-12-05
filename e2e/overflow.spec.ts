import { test, expect, type Page } from '@playwright/test';

/**
 * Sem deslocamento horizontal em 375px (#917): em telemóvel, uma página mais larga que o ecrã obriga a
 * arrastar de lado e é o sinal mais barato de um ecrã partido. Mede `scrollWidth` contra `innerWidth` nas
 * rotas principais do aluno e do gestor, com o mock. Corre só no projeto `desktop` (o viewport vem daqui).
 */
const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';

const ALUNO = [
  '/aluno/inicio', '/aluno/materiais', '/aluno/notificacoes', '/aluno/notificacoes?aba=avisos', '/aluno/pautas', '/aluno/perfil',
  '/aluno/pesquisa', '/aluno/provas', '/aluno/provas?aba=enunciados', '/aluno/provas?aba=salas', '/aluno/publicar', '/aluno/ranking', '/aluno/turma', '/aluno/tutor',
  '/aluno/u/4', '/aluno/escola/1', '/aluno/prova/1/detalhe', '/aluno/post/1', '/aluno/discussao/1',
];
const GESTOR = [
  '/manager', '/manager/avisos', '/manager/materiais', '/manager/pautas', '/manager/professor', '/manager/exam-rooms',
  '/manager/statements', '/manager/simulations', '/manager/school-year', '/manager/institutions',
];

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kixi-consent', 'necessary'));
});

async function largura(page: Page) {
  return page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    // Em emulação mobile o `innerWidth` é o layout viewport e cresce com o conteúdo —
    // comparar com ele dava sempre certo. O `clientWidth` é o ecrã.
    janela: document.documentElement.clientWidth,
  }));
}

test('aluno: nenhuma rota principal desliza na horizontal em 375px', async ({ page }) => {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill('12345');
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
  const falhas: string[] = [];
  for (const rota of ALUNO) {
    await page.goto(rota, { waitUntil: 'networkidle' });
    const { scroll, janela } = await largura(page);
    if (scroll > janela) falhas.push(`${rota}: ${scroll}px > ${janela}px`);
  }
  expect(falhas).toEqual([]);
});

test('gestor: nenhuma rota principal desliza na horizontal em 375px', async ({ page }) => {
  await page.goto('/manager/login');
  await page.getByLabel('Nome de utilizador ou e-mail').fill('admin@kixi.ao');
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('gestor-entrar-submeter').click();
  await expect(page).not.toHaveURL(/login/);
  const falhas: string[] = [];
  for (const rota of GESTOR) {
    await page.goto(rota, { waitUntil: 'networkidle' });
    const { scroll, janela } = await largura(page);
    if (scroll > janela) falhas.push(`${rota}: ${scroll}px > ${janela}px`);
  }
  expect(falhas).toEqual([]);
});


/**
 * #929: o detalhe da prova entrava no teste acima já sem as estatísticas abertas, por isso
 * o select de escolas (318 px de largura intrínseca) nunca era medido. Abrir o `<details>`
 * é o que reproduz o cenário real e o que faria este teste falhar antes da correção.
 */
test('aluno: as estatísticas da turma abertas não alargam a página', async ({ page }) => {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill('12345');
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);

  for (const width of [390, 375, 360, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/aluno/prova/1/detalhe', { waitUntil: 'networkidle' });
    await page.locator('summary', { hasText: 'Estatísticas da turma' }).click();
    // O filtro de escolas é o que empurrava o cartão; sem ele este teste deixava de cobrir o caso.
    await expect(page.getByLabel('Filtrar por escola')).toBeVisible();
    const { scroll, janela } = await largura(page);
    expect(scroll, `estatísticas abertas a ${width}px`).toBeLessThanOrEqual(janela);
  }
});
