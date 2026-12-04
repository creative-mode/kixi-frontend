import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * O ecrã de espera pela correção: uma animação (um anel), uma frase e «Voltar às provas». Nada de cartões, listas nem
 * parágrafos.
 *
 * Só uma PROVA DE SALA aguarda o professor. Uma SIMULAÇÃO (o aluno treina sozinho) é corrigida pela IA e o resultado é final:
 * mostra-se assim que a IA corrige, e se a IA falhar há «Tentar de novo», nunca «fala com o professor».
 *
 * O SchoolOps não existe no mock: o que a IA daria combina-se por `/aluno/api/mock-correcao` (`iaEmMs`, `sala`, `motor`) e só
 * a simulação 1 (do aluno 12345, com uma resposta aberta) passa por aqui.
 */
const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';

test.setTimeout(120_000);

type Motor = { estado: string; progresso?: { corrigidas: number; total: number } | null; previsaoSegundos?: number | null };

async function alunoLogin(page: Page) {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill('12345');
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
}

// O pedido sai do próprio browser (leva a sessão do aluno, mesmo com o cookie `Secure` sobre http): devolve `ok()` como a API do Playwright.
const combinar = async (page: Page, data: Record<string, unknown>) => {
  const status = await page.evaluate(
    async ({ rota, corpo }) => (await fetch(rota, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) })).status,
    { rota: '/aluno/api/mock-correcao', corpo: { simulationId: 1, ...data } },
  );
  return { ok: () => status === 200 };
};
const limpar = async (page: Page) => {
  await combinar(page, { pending: false, status: '', iaEmMs: null, sala: null });
  await combinar(page, { motor: null });
};

async function semScrollHorizontal(page: Page) {
  const largura = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, janela: window.innerWidth }));
  expect(largura.doc).toBeLessThanOrEqual(largura.janela);
}

/** O ecrã é só isto: um anel, uma frase e uma saída discreta. */
async function soUmaAnimacaoEUmaFrase(page: Page) {
  const espera = page.locator('[data-testid="correcao-em-curso"], [data-testid="espera-professor"]');
  await expect(espera.locator('svg[viewBox="0 0 120 120"]')).toHaveCount(1);
  await expect(espera.getByRole('link')).toHaveCount(1);
  await expect(espera.getByRole('link', { name: 'Voltar às provas' })).toBeVisible();
  await expect(page.getByText(/Podes sair|Avisamos-te|nota parcial|Objetivas|Respostas abertas|Ver as minhas provas/)).toHaveCount(0);
}

test.describe('espera pela correção', () => {
  test.beforeEach(async ({ page }) => {
    await alunoLogin(page);
  });
  test.afterEach(async ({ page }) => {
    await limpar(page);
  });

  test('uma simulação espera pela IA, sem professor, e passa ao resultado quando a IA corrige', async ({ page }) => {
    expect((await combinar(page, { pending: true, iaEmMs: 7_000 })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');

    const espera = page.getByTestId('correcao-em-curso');
    await expect(espera).toBeVisible();
    await expect(espera).toHaveAttribute('data-modo', 'ia');
    await expect(espera).toHaveAttribute('data-etapa', /^(ler|corrigir)$/);
    await soUmaAnimacaoEUmaFrase(page);
    await expect(page.getByText(/professor/i)).toHaveCount(0);

    // A IA corrige e o resultado entra: já é final, sem «por corrigir» nem pedido de revisão ao professor.
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bom trabalho', { timeout: 40_000 });
    await expect(page.getByTestId('correcao-em-curso')).toHaveCount(0);
    await expect(page.getByText('Por corrigir')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /pedir revisão/i })).toHaveCount(0);
  });

  test('a etapa e a frase avançam com o tempo (ler, corrigir, calcular a nota)', async ({ page }) => {
    expect((await combinar(page, { pending: true, iaEmMs: 90_000 })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');
    const espera = page.getByTestId('correcao-em-curso');
    await expect(espera).toHaveAttribute('data-etapa', 'corrigir', { timeout: 30_000 });
    await expect(espera.locator('p', { hasText: 'A corrigir…' })).toBeVisible();
    await expect(espera).toHaveAttribute('data-etapa', 'calcular', { timeout: 60_000 });
    await expect(espera.locator('p', { hasText: 'A calcular a nota…' })).toBeVisible();
  });

  test('com o progresso do motor o anel mexe e continua sem cartões nem listas', async ({ page }) => {
    const motor: Motor = { estado: 'ABERTA', progresso: { corrigidas: 2, total: 5 }, previsaoSegundos: 60 };
    expect((await combinar(page, { motor })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');
    await expect(page.getByTestId('correcao-em-curso')).toBeVisible();
    await soUmaAnimacaoEUmaFrase(page);
  });

  test('se a IA falhar numa simulação há «Tentar de novo», nunca «fala com o professor»', async ({ page }) => {
    expect((await combinar(page, { pending: true, status: 'FAILED', iaEmMs: null })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');

    const falhou = page.getByTestId('correcao-falhou');
    await expect(falhou).toBeVisible();
    await expect(falhou.getByText('Não conseguimos corrigir agora.')).toBeVisible();
    await expect(falhou.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await expect(falhou.getByRole('link', { name: 'Voltar às provas' })).toBeVisible();
    await expect(page.getByText(/professor/i)).toHaveCount(0);
  });

  test('uma correção falhada no motor também dá «Tentar de novo»', async ({ page }) => {
    const motor: Motor = { estado: 'FALHADA', progresso: { corrigidas: 2, total: 5 } };
    expect((await combinar(page, { motor })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');

    await expect(page.getByTestId('correcao-falhou')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await expect(page.getByText(/professor/i)).toHaveCount(0);
  });

  test('uma prova de sala aguarda o professor: a mesma animação sóbria, sem progresso inventado', async ({ page }) => {
    expect((await combinar(page, { pending: true, sala: 1 })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');

    const espera = page.getByTestId('espera-professor');
    await expect(espera).toBeVisible();
    await expect(espera.getByText('O professor está a rever.')).toBeVisible();
    await soUmaAnimacaoEUmaFrase(page);
    // Indeterminado: nem etapas nem uma percentagem que ninguém sabe.
    await expect(espera.getByRole('list')).toHaveCount(0);
    await expect(espera).not.toHaveAttribute('data-etapa', /.+/);
    await expect(page.getByText(/A ler as respostas|A corrigir…|A calcular a nota/)).toHaveCount(0);
  });

  test('no telemóvel (375 px) cabe sem deslocação horizontal e sem violações graves de acessibilidade', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    const casos = [
      { nome: 'IA', dados: { pending: true, iaEmMs: 90_000 }, id: 'correcao-em-curso' },
      { nome: 'professor', dados: { pending: true, sala: 1 }, id: 'espera-professor' },
      { nome: 'falha', dados: { pending: true, status: 'FAILED', iaEmMs: null }, id: 'correcao-falhou' },
    ];
    for (const caso of casos) {
      await limpar(page);
      expect((await combinar(page, caso.dados)).ok()).toBe(true);
      await page.goto('/aluno/resultado?prova=1');
      await expect(page.getByTestId(caso.id), caso.nome).toBeVisible();
      await semScrollHorizontal(page);
      // O contraste mede-se com a frase já assente: a entrada (opacidade 0 a 1) acaba antes; as animações sem fim ficam.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
      const { violations } = await new AxeBuilder({ page }).disableRules(['region']).analyze();
      const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
      expect(graves, `${caso.nome}: ${graves.join('\n')}`).toEqual([]);
    }
  });

  test('com movimento reduzido o anel não anima mas mostra a frase', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect((await combinar(page, { pending: true, sala: 1 })).ok()).toBe(true);
    await page.goto('/aluno/resultado?prova=1');
    const giro = page.locator('.espera-giro');
    await expect(giro).toHaveCount(1);
    const duracao = await giro.evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(duracao)).toBeLessThan(0.05);
    await expect(page.getByText('O professor está a rever.')).toBeVisible();
  });
});
