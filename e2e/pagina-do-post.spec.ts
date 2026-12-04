import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

/**
 * A página do post (`/aluno/post/[id]`): o post completo em destaque com a conversa, a seta de voltar, os deep links
 * `#comentario-ID`, a caixa de comentar e a compatibilidade com `/aluno/discussao/[id]`.
 */
const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';

test.setTimeout(120_000);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kixi-consent', 'necessary'));
});

async function entrar(page: Page, utilizador = '12345') {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill(utilizador);
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
}

test('clicar no corpo do post abre a página; os botões do cartão não; a seta volta ao início', async ({ page }) => {
  await entrar(page);
  // Uma publicação nova, no topo do início, para não depender do que as outras jornadas deixaram no feed.
  const id = randomUUID().slice(0, 6);
  await page.goto('/aluno/publicar');
  await page.getByLabel('Texto 1', { exact: true }).fill(`Pergunta para abrir ${id}`);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
  const cartao = page.getByRole('article').filter({ hasText: id }).first();
  await expect(cartao).toBeVisible();
  // O aplauso trata do seu próprio clique: continua no início.
  await cartao.getByRole('button', { name: /^Aplaud/ }).click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
  // O texto do post leva à página, com o post completo e a conversa.
  await cartao.getByText(`Pergunta para abrir ${id}`).click();
  await expect(page).toHaveURL(/\/aluno\/post\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Publicação' })).toBeVisible();
  await expect(page.getByText(`Pergunta para abrir ${id}`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /Conversa/ })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
});

test('o endereço antigo /discussao redireciona para /post', async ({ page }) => {
  await entrar(page);
  await page.goto('/aluno/discussao/1');
  await expect(page).toHaveURL(/\/aluno\/post\/1$/);
});

test('comentar: o comentário novo aparece destacado e o deep link leva a ele', async ({ page }) => {
  await entrar(page);
  const id = randomUUID().slice(0, 6);
  await page.goto('/aluno/post/1');
  await page.getByLabel('Escrever um comentário').fill(`Conversa ${id}`);
  await page.getByRole('button', { name: 'Enviar comentário' }).click();
  const linha = page.locator('[id^="comentario-"]').filter({ hasText: `Conversa ${id}` });
  await expect(linha).toBeVisible();
  await expect(linha).toHaveClass(/bg-accent/);
  await expect(page.getByRole('status').filter({ hasText: 'Comentário publicado.' })).toHaveCount(1);

  // Deep link: a página abre no comentário e realça-o.
  const anchor = await linha.getAttribute('id');
  expect(anchor).toMatch(/^comentario-\d+$/);
  await page.goto(`/aluno/post/1#${anchor}`);
  const alvo = page.locator(`#${anchor}`);
  await expect(alvo).toBeInViewport();
  await expect(alvo).toHaveClass(/bg-accent/);

  // Ordenar não perde nada e «mais recentes» põe o novo primeiro.
  await page.getByRole('button', { name: 'Mais recentes' }).click();
  await expect(page.getByRole('list').last().getByRole('listitem').first()).toContainText(`Conversa ${id}`);

  // Limpeza: eliminar o comentário.
  await alvo.getByRole('button', { name: 'Ações do comentário' }).click();
  await alvo.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Comentário eliminado.')).toBeVisible();
});

test('um comentário que não existe diz-o em vez de falhar', async ({ page }) => {
  await entrar(page);
  await page.goto('/aluno/post/1#comentario-999999');
  await expect(page.getByText('Esse comentário já não está disponível.')).toBeVisible();
});

test.describe('telemóvel', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('a caixa de comentar fica fixa ao fundo, sem tapar a conversa nem criar scroll horizontal', async ({ page }) => {
    await entrar(page);
    await page.goto('/aluno/post/1');
    const caixa = page.locator('#responder');
    await expect(caixa).toBeVisible();
    await expect(caixa).toHaveCSS('position', 'fixed');
    const box = await caixa.boundingBox();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeLessThanOrEqual(667);
    // O fim da página sobra acima da caixa: o último conteúdo não fica tapado.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const ultimo = await page.locator('#conversa').boundingBox();
    expect((ultimo?.y ?? 0) + (ultimo?.height ?? 0)).toBeLessThanOrEqual((box?.y ?? 0) + 1);
    const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, i: window.innerWidth }));
    expect(w.s).toBeLessThanOrEqual(w.i);
  });
});

test('uma citação abre na página com o cartão do original incorporado; sem original diz que já não está disponível', async ({ page, browser }) => {
  const texto = `Original ${randomUUID().slice(0, 8)}`;
  const nota = `Citação ${randomUUID().slice(0, 8)}`;
  // O colega Nuno publica o original numa sessão à parte.
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const nuno = await ctx.newPage();
  await nuno.addInitScript(() => localStorage.setItem('kixi-consent', 'necessary'));
  await entrar(nuno, 'nuno.dias');
  await nuno.getByRole('textbox', { name: 'Nova publicação' }).fill(texto);
  await nuno.getByRole('button', { name: 'Publicar' }).click();
  await expect(async () => {
    await nuno.reload();
    await expect(nuno.getByRole('article').filter({ hasText: texto })).toHaveCount(1, { timeout: 1500 });
  }).toPass({ timeout: 20_000 });

  await entrar(page, '12345');
  await page.goto('/aluno/inicio');
  await page.getByRole('article').filter({ hasText: texto }).getByRole('button', { name: /^Partilhar, / }).click();
  await page.getByRole('button', { name: /Partilhar com comentário/ }).click();
  await page.getByRole('textbox', { name: 'O teu comentário' }).fill(nota);
  await page.getByRole('button', { name: 'Partilhar', exact: true }).click();
  const citacao = page.getByRole('article').filter({ hasText: nota });
  await expect(citacao).toBeVisible();

  // Clicar na citação abre a página dela, com o original incorporado e a conversa.
  await citacao.getByText(nota).click();
  await expect(page).toHaveURL(/\/aluno\/post\/\d+$/);
  await expect(page.getByText(nota)).toBeVisible();
  await expect(page.locator('[data-shared-post]').filter({ hasText: texto })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /Conversa/ })).toBeVisible();
  const url = page.url();

  // O Nuno apaga o original: a página da citação continua, sem o conteúdo dele.
  await nuno.reload();
  await nuno.getByRole('article').filter({ hasText: texto }).getByRole('button', { name: 'Ações da publicação' }).click();
  await nuno.getByRole('menuitem', { name: 'Eliminar' }).click();
  await nuno.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(nuno.getByRole('article').filter({ hasText: texto })).toHaveCount(0);
  await page.goto(url);
  await expect(page.locator('[data-shared-post="unavailable"]')).toContainText('Esta publicação já não está disponível');
  await expect(page.getByText(texto)).toHaveCount(0);
  await ctx.close();
});

// ── Respostas aninhadas ───────────────────────────────────────────────────────

// O fio semeado do mock: o comentário do Nuno no post 1 tem 3 respostas (duas do Abner e uma do Nuno).
test('responder: «Ver N respostas» abre o fio, a caixa abre com foco e @nome, a resposta nova fica realçada e os contadores sobem', async ({ page }) => {
  await entrar(page);
  await page.goto('/aluno/post/1');
  const total = page.locator('#conversa-titulo');
  const antes = Number((await total.innerText()).match(/(\d+)\s*$/)?.[1]);

  // O fio está recolhido: as respostas não se veem até se abrir.
  const alternar = page.getByRole('button', { name: /^Ver 3 respostas/ });
  await expect(alternar).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Boa explicação! E num /27, quantos são?')).toHaveCount(0);
  await alternar.click();
  await expect(page.getByRole('button', { name: /^Ocultar respostas/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Boa explicação! E num /27, quantos são?')).toBeVisible();

  // «Responder» a uma resposta do Nuno: a caixa abre por baixo dela, com foco e «@Nuno D. ».
  const id = randomUUID().slice(0, 6);
  await page.getByRole('button', { name: 'Responder a Nuno D.' }).nth(1).click();
  const caixa = page.getByRole('textbox', { name: 'Responder a Nuno D.' });
  await expect(caixa).toBeFocused();
  await expect(caixa).toHaveValue('@Nuno D. ');
  await caixa.pressSequentially(`resposta ${id}`);
  await page.getByRole('button', { name: 'Responder', exact: true }).click();

  // A resposta entra no fio, realçada, e os contadores sobem; a caixa fecha.
  const nova = page.locator('[id^="comentario-"]').filter({ hasText: `resposta ${id}` });
  await expect(nova).toBeVisible();
  await expect(nova).toHaveClass(/bg-accent/);
  await expect(nova).toContainText('@Nuno D.');
  await expect(caixa).toHaveCount(0);
  await expect(total).toContainText(String(antes + 1));
  await expect(page.getByRole('status').filter({ hasText: 'Resposta publicada.' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Ocultar respostas/ })).toBeVisible();

  // Ocultar recolhe o fio e o rótulo passa a dizer 4 respostas.
  await page.getByRole('button', { name: /^Ocultar respostas/ }).click();
  await expect(page.getByRole('button', { name: /^Ver 4 respostas/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(nova).toHaveCount(0);

  // Limpeza: eliminar a resposta, o contador volta ao que era.
  await page.getByRole('button', { name: /^Ver 4 respostas/ }).click();
  await nova.getByRole('button', { name: 'Ações do comentário' }).click();
  await nova.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(nova).toHaveCount(0);
  await expect(total).toContainText(String(antes));
});

test('cancelar a resposta fecha a caixa e devolve o foco ao «Responder»; Escape também', async ({ page }) => {
  await entrar(page);
  await page.goto('/aluno/post/1');
  const abrir = page.getByRole('button', { name: 'Responder a Nuno D.' }).first();
  await abrir.click();
  await expect(abrir).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('textbox', { name: /^Responder a/ })).toHaveCount(0);
  await expect(abrir).toBeFocused();
  await abrir.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: /^Responder a/ })).toHaveCount(0);
  // Só a menção não se envia.
  await abrir.click();
  await expect(page.getByRole('button', { name: 'Responder', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: /^Responder a/ }).fill('');
  await expect(page.getByRole('button', { name: 'Responder', exact: true })).toBeDisabled();
});

test('o deep link de uma resposta abre o fio, leva-a ao ecrã e realça-a', async ({ page }) => {
  await entrar(page);
  // A terceira resposta do fio semeado só vem na segunda leitura: o deep link tem de a ir buscar.
  await page.goto('/aluno/post/1#comentario-5');
  const alvo = page.locator('#comentario-5');
  await expect(alvo).toBeVisible();
  await expect(alvo).toBeInViewport();
  await expect(alvo).toHaveClass(/bg-accent/);
  await expect(alvo).toContainText('Percebi, obrigado!');
  await expect(page.getByRole('button', { name: /^Ocultar respostas/ })).toHaveAttribute('aria-expanded', 'true');
});

test('um comentário eliminado com respostas fica como «Comentário eliminado» e as respostas continuam', async ({ page }) => {
  await entrar(page);
  const id = randomUUID().slice(0, 6);
  await page.goto('/aluno/post/1');
  await page.getByLabel('Escrever um comentário').fill(`Pai ${id}`);
  await page.getByRole('button', { name: 'Enviar comentário' }).click();
  const pai = page.locator('[id^="comentario-"]').filter({ hasText: `Pai ${id}` });
  await expect(pai).toBeVisible();
  await pai.getByRole('button', { name: 'Responder ao teu comentário' }).click();
  await page.getByRole('textbox', { name: /^Responder a/ }).fill(`Filha ${id}`);
  await page.getByRole('button', { name: 'Responder', exact: true }).click();
  const filha = page.locator('[id^="comentario-"]').filter({ hasText: `Filha ${id}` });
  await expect(filha).toBeVisible();

  await pai.getByRole('button', { name: 'Ações do comentário' }).click();
  await pai.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Comentário eliminado', { exact: true })).toBeVisible();
  await expect(page.getByText(`Pai ${id}`)).toHaveCount(0);
  await expect(filha).toBeVisible();

  // Sem respostas, o marcador desaparece.
  await filha.getByRole('button', { name: 'Ações do comentário' }).click();
  await filha.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog', { name: 'Eliminar comentário?' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(filha).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Comentário eliminado', { exact: true })).toHaveCount(0);
});

test('o painel do cartão do feed continua a mostrar só comentários de topo e aponta para o fio', async ({ page }) => {
  await entrar(page);
  // Uma publicação nova (fica no topo do início) com um comentário e uma resposta a ele.
  const id = randomUUID().slice(0, 6);
  await page.goto('/aluno/publicar');
  await page.getByLabel('Texto 1', { exact: true }).fill(`Fio no cartão ${id}`);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
  await page.getByRole('article').filter({ hasText: id }).first().getByText(`Fio no cartão ${id}`).click();
  await expect(page).toHaveURL(/\/aluno\/post\/\d+$/);
  const post = page.url().match(/post\/(\d+)/)?.[1];
  await page.getByLabel('Escrever um comentário').fill(`Topo ${id}`);
  await page.getByRole('button', { name: 'Enviar comentário' }).click();
  const topo = page.locator('[id^="comentario-"]').filter({ hasText: `Topo ${id}` });
  await topo.getByRole('button', { name: 'Responder ao teu comentário' }).click();
  await page.getByRole('textbox', { name: /^Responder a/ }).fill(`Resposta ${id}`);
  await page.getByRole('button', { name: 'Responder', exact: true }).click();
  await expect(page.getByText(`Resposta ${id}`)).toBeVisible();

  await page.goto('/aluno/inicio');
  const cartao = page.locator(`article[data-post-id="${post}"]`);
  await expect(cartao).toBeVisible();
  await expect(cartao.getByText(`Topo ${id}`)).toBeVisible();
  await expect(cartao.getByText(`Resposta ${id}`)).toHaveCount(0);
  await expect(cartao.getByRole('link', { name: /^Ver 1 resposta/ })).toHaveAttribute('href', new RegExp(`/post/${post}#comentario-\\d+$`));
});

test.describe('respostas no telemóvel', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('o fio aberto e a caixa de resposta cabem em 375px, sem scroll horizontal, com alvos de 40px', async ({ page }) => {
    await entrar(page);
    await page.goto('/aluno/post/1');
    await page.getByRole('button', { name: /^Ver 3 respostas/ }).click();
    await expect(page.getByText('Boa explicação! E num /27, quantos são?')).toBeVisible();
    await page.getByRole('button', { name: 'Responder a Nuno D.' }).nth(1).click();
    await expect(page.getByRole('textbox', { name: 'Responder a Nuno D.' })).toBeVisible();
    // A caixa fixa de comentar esconde-se enquanto se responde: não há dois campos a competir.
    await expect(page.locator('#responder')).toBeHidden();
    const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, i: window.innerWidth }));
    expect(w.s).toBeLessThanOrEqual(w.i);
    for (const nome of [/^Ocultar respostas/, /^Responder a /, 'Cancelar', /^Responder$/]) {
      const caixa = await page.getByRole('button', { name: nome }).first().boundingBox();
      expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(40);
    }
  });
});
