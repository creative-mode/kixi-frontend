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

async function entrar(page: Page) {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill('12345');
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
  const linha = page.getByRole('listitem').filter({ hasText: `Conversa ${id}` });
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
