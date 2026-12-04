import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Page } from '@playwright/test';

/**
 * Partilhar publicações (kixi#700, kixi-frontend#949): partilhar com e sem comentário, o contador, desfazer, o cartão
 * incorporado, o original que deixa de estar disponível, o teclado e o ecrã de telemóvel sem scroll horizontal.
 * Corre contra o mock (o mesmo contrato do backend): o aluno 12345 partilha o que o colega Nuno publica.
 */
const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';

test.setTimeout(120_000);

async function entrar(page: Page, utilizador: string) {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill(utilizador);
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
}

/** O colega Nuno publica um texto único, numa sessão à parte, e devolve-o: o aluno partilha o que ele escreveu. */
async function colegaPublica(browser: Browser, texto: string) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const nuno = await context.newPage();
  await entrar(nuno, 'nuno.dias');
  await nuno.getByRole('textbox', { name: 'Nova publicação' }).fill(texto);
  await nuno.getByRole('button', { name: 'Publicar' }).click();
  // O cartão otimista («A publicar…») só dá lugar ao do servidor ao recarregar: recarrega até haver um só.
  await expect(async () => {
    await nuno.reload();
    await expect(nuno.getByRole('article').filter({ hasText: texto })).toHaveCount(1, { timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  return { nuno, context };
}

const cartao = (page: Page, texto: string) => page.getByRole('article').filter({ hasText: texto });
const semScrollHorizontal = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const vista of [
  { nome: 'telemóvel', size: { width: 375, height: 812 } },
  { nome: 'portátil', size: { width: 1366, height: 860 } },
] as const) {
  test.describe(`partilhar publicações no ${vista.nome}`, () => {
    test('partilhar sem comentário: o cartão do aluno diz «Partilhou», leva o original e desfaz-se', async ({ page, browser }) => {
      const texto = `Resumo de redes ${randomUUID().slice(0, 8)}`;
      const { context } = await colegaPublica(browser, texto);
      await page.setViewportSize(vista.size);
      await entrar(page, '12345');
      await page.goto('/aluno/inicio');

      const original = cartao(page, texto);
      const botao = original.getByRole('button', { name: /^Partilhar, ainda sem partilhas/ });
      await expect(botao).toBeVisible();
      // Alvo de toque de pelo menos 40 px.
      const caixa = await botao.boundingBox();
      expect(caixa?.height).toBeGreaterThanOrEqual(40);
      expect(caixa?.width).toBeGreaterThanOrEqual(40);

      await botao.click();
      const folha = page.getByRole('dialog', { name: 'Partilhar publicação' });
      await expect(folha).toBeVisible();
      await expect(folha.getByRole('button', { name: /^Partilhar\b(?! com)/ })).toBeFocused();
      await expect(folha.getByRole('button', { name: /Partilhar com comentário/ })).toBeVisible();
      expect(await semScrollHorizontal(page)).toBe(true);

      await folha.getByRole('button', { name: /^Partilhar\b(?! com)/ }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Partilhaste a publicação.' })).toBeVisible();

      // A partilha entra no topo do feed, com «Partilhou» e o original incorporado, sem texto novo.
      const partilha = page.getByRole('article').first();
      await expect(partilha).toContainText('Partilhou');
      const embutido = partilha.locator('[data-shared-post]');
      await expect(embutido).toContainText(texto);
      await expect(embutido).toContainText('Nuno D.');
      // O cartão incorporado não repete os botões.
      await expect(embutido.getByRole('button')).toHaveCount(0);
      // O original não se repete logo abaixo.
      await expect(cartao(page, texto)).toHaveCount(1);
      await expect(partilha.getByRole('button', { name: /^Já partilhaste, 1 partilha/ })).toBeFocused();

      // Repetir não duplica: o estado é «já partilhaste», com a opção de desfazer.
      await partilha.getByRole('button', { name: /^Já partilhaste/ }).click();
      const aberta = page.getByRole('dialog', { name: 'Partilhar publicação' });
      await expect(aberta).toContainText('Já partilhaste');
      await aberta.getByRole('button', { name: /Desfazer partilha/ }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Partilha removida.' })).toBeVisible();
      await expect(page.locator('[data-shared-post]').filter({ hasText: texto })).toHaveCount(0);
      // O original volta ao feed, no estado de antes.
      await expect(cartao(page, texto).getByRole('button', { name: /^Partilhar, ainda sem partilhas/ })).toBeVisible();
      await page.reload();
      await expect(cartao(page, texto).getByRole('button', { name: /^Partilhar, ainda sem partilhas/ })).toBeVisible();
      await context.close();
    });

    test('partilhar com comentário: pré-visualização, limite e a citação no topo', async ({ page, browser }) => {
      const texto = `Dica de estudo ${randomUUID().slice(0, 8)}`;
      const { context } = await colegaPublica(browser, texto);
      await page.setViewportSize(vista.size);
      await entrar(page, '12345');
      await page.goto('/aluno/inicio');

      await cartao(page, texto).getByRole('button', { name: /^Partilhar, / }).click();
      await page.getByRole('button', { name: /Partilhar com comentário/ }).click();
      const folha = page.getByRole('dialog', { name: 'Partilhar com comentário' });
      await expect(folha).toBeVisible();
      await expect(folha.getByRole('textbox', { name: 'O teu comentário' })).toBeFocused();
      // A pré-visualização mostra o cartão do original, sem ligação.
      await expect(folha.locator('[data-shared-post="preview"]')).toContainText(texto);
      // Sem texto não se publica (seria uma partilha simples).
      await expect(folha.getByRole('button', { name: 'Partilhar', exact: true })).toBeDisabled();
      await folha.getByRole('textbox', { name: 'O teu comentário' }).fill('Isto ajuda mesmo a estudar redes.');
      expect(await semScrollHorizontal(page)).toBe(true);
      await folha.getByRole('button', { name: 'Partilhar', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Partilhaste com o teu comentário.' })).toBeVisible();

      const citacao = page.getByRole('article').first();
      await expect(citacao).toContainText('Partilhou com comentário');
      await expect(citacao).toContainText('Isto ajuda mesmo a estudar redes.');
      await expect(citacao.locator('[data-shared-post]')).toContainText(texto);
      await context.close();
    });

    test('teclado: Escape fecha a folha e devolve o foco; o Tab não sai dela', async ({ page, browser }) => {
      const texto = `Teclado ${randomUUID().slice(0, 8)}`;
      const { context } = await colegaPublica(browser, texto);
      await page.setViewportSize(vista.size);
      await entrar(page, '12345');
      await page.goto('/aluno/inicio');

      const botao = cartao(page, texto).getByRole('button', { name: /^Partilhar, / });
      await botao.focus();
      await page.keyboard.press('Enter');
      const folha = page.getByRole('dialog', { name: 'Partilhar publicação' });
      await expect(folha).toBeVisible();
      // O foco entra na folha (no primeiro botão) antes de se carregar no Tab.
      await expect(folha.getByRole('button').first()).toBeFocused();
      for (let i = 0; i < 6; i += 1) {
        await page.keyboard.press('Tab');
        expect(await folha.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await expect(botao).toBeFocused();
      await context.close();
    });

    test('o original apagado: a partilha simples sai e a citação mostra «já não está disponível» sem o texto', async ({ page, browser }) => {
      const texto = `Vou apagar isto ${randomUUID().slice(0, 8)}`;
      const { nuno, context } = await colegaPublica(browser, texto);
      await page.setViewportSize(vista.size);
      await entrar(page, '12345');
      await page.goto('/aluno/inicio');
      await cartao(page, texto).getByRole('button', { name: /^Partilhar, / }).click();
      await page.getByRole('button', { name: /Partilhar com comentário/ }).click();
      const nota = `Guardei esta para mais tarde ${randomUUID().slice(0, 8)}.`;
      await page.getByRole('textbox', { name: 'O teu comentário' }).fill(nota);
      await page.getByRole('button', { name: 'Partilhar', exact: true }).click();
      await expect(page.getByRole('article').first()).toContainText(nota);

      // O Nuno apaga o original.
      await nuno.reload();
      await cartao(nuno, texto).getByRole('button', { name: 'Ações da publicação' }).click();
      await nuno.getByRole('menuitem', { name: 'Eliminar' }).click();
      await nuno.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
      await expect(cartao(nuno, texto)).toHaveCount(0);

      await page.goto('/aluno/inicio');
      const citacao = page.getByRole('article').filter({ hasText: nota });
      await expect(citacao.locator('[data-shared-post="unavailable"]')).toContainText('Esta publicação já não está disponível');
      await expect(page.getByText(texto)).toHaveCount(0);
      // Sem original disponível, não se oferece partilhar de novo.
      await expect(citacao.getByRole('button', { name: /^Partilhar, / })).toHaveCount(0);
      await context.close();
    });
  });
}

test('as próprias publicações não têm o botão «Partilhar»', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await entrar(page, '12345');
  const texto = `A minha ${randomUUID().slice(0, 8)}`;
  await page.getByRole('textbox', { name: 'Nova publicação' }).fill(texto);
  await page.getByRole('button', { name: 'Publicar' }).click();
  const minha = page.getByRole('article').filter({ hasText: texto });
  await expect(minha).toBeVisible();
  await expect(minha.getByRole('button', { name: /^Partilhar, / })).toHaveCount(0);
});
