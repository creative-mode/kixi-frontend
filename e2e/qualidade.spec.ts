import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Qualidade que as jornadas felizes não apanham (#317): acessibilidade com axe-core, ecrãs de erro,
 * títulos por página e telemóvel. Estas verificações teriam falhado com o aviso partido, a prova sem
 * saída e os botões sem nome que chegaram a produção.
 */
const PASSWORD = process.env.E2E_PASSWORD ?? 'Kixi1234!';
const ADMIN = process.env.E2E_ADMIN_USERNAME ?? 'admin@kixi.ao';

test.setTimeout(120_000);

const VIEWPORTS = [
  { nome: 'portátil', size: { width: 1366, height: 860 } },
  { nome: 'telemóvel', size: { width: 390, height: 844 } },
] as const;

async function alunoLogin(page: Page) {
  await page.goto('/aluno/entrar');
  await page.getByLabel('Utilizador ou email').fill('12345');
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('aluno-entrar-submeter').click();
  await expect(page).toHaveURL(/\/aluno\/inicio/);
}

async function gestorLogin(page: Page) {
  await page.goto('/manager/login');
  await page.getByLabel('Nome de utilizador ou e-mail').fill(ADMIN);
  await page.locator('#password').fill(PASSWORD);
  await page.getByTestId('gestor-entrar-submeter').click();
  await expect(page).toHaveURL(/\/manager\/?$/);
}

/** Violações sérias ou críticas, em texto legível para o relatório. */
async function graves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).disableRules(['region']).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} x${v.nodes.length}: ${v.nodes[0]?.html.slice(0, 120)}`);
}

/** O host público não deve revelar o gestor; a origem local e hosts parecidos
 *  continuam a chegar ao gestor, sem falsos positivos por sufixo. */
test.describe('rotas do gestor no gateway (#541)', () => {
  test('no host público devolve 404 sem redirecionamento', async ({ request }) => {
    for (const rota of ['/manager', '/manager/login', '/manager/qualquer'] as const) {
      for (const host of ['kixi.creativemode.ao', 'Kixi.Creativemode.Ao:443']) {
        const resposta = await request.get(rota, {
          headers: { Host: host },
          maxRedirects: 0,
        });
        expect(resposta.status(), `${rota} com Host ${host}`).toBe(404);
        expect(resposta.headers().location, `${rota} não expõe Location`).toBeUndefined();
      }
    }
  });

  test('continua acessível em localhost e não confunde um sufixo parecido com o domínio público', async ({ request }) => {
    for (const host of ['localhost:3000', 'kixi.creativemode.ao.evil.com']) {
      const resposta = await request.get('/manager/login', {
        headers: { Host: host },
        maxRedirects: 0,
      });
      expect(resposta.status(), `o gestor continua encaminhado com Host ${host}`).not.toBe(404);
    }
  });

  test('encaminha a sessão de gestor do host público para o host isolado', async ({ request }) => {
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 300, roles: ['ADMIN'] }))
      .toString('base64url');
    const resposta = await request.get('/', {
      headers: {
        Host: 'kixi.creativemode.ao',
        Cookie: `auth_token=e30.${payload}.assinatura-e2e`,
      },
      maxRedirects: 0,
    });

    expect(resposta.status()).toBe(307);
    expect(resposta.headers().location).toBe('https://manager.e2e.invalid/');
  });
});

const ALUNO = ['/aluno/inicio', '/aluno/provas', '/aluno/turma?aba=medias', '/aluno/perfil', '/aluno/prova/1/detalhe', '/aluno/post/1'];
const GESTOR = ['/manager', '/manager/school-year', '/manager/statements', '/manager/exam-rooms', '/manager/verification', '/manager/moderacao'];
const LANDING = ['/', '/doar', '/privacidade', '/cookies'];

for (const vp of VIEWPORTS) {
  test.describe(`acessibilidade, ${vp.nome}`, () => {
    test.use({ viewport: vp.size, isMobile: vp.size.width < 500 });

    test('aluno sem violações sérias', async ({ page }) => {
      await alunoLogin(page);
      for (const rota of ALUNO) {
        await page.goto(rota);
        await page.waitForLoadState('networkidle');
        expect(await graves(page), rota).toEqual([]);
        if (vp.size.width < 500) await test.info().attach(`aluno${rota.replaceAll('/', '-')}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
    });

    test('gestor sem violações sérias', async ({ page }) => {
      await gestorLogin(page);
      for (const rota of GESTOR) {
        await page.goto(rota);
        await page.waitForLoadState('networkidle');
        expect(await graves(page), rota).toEqual([]);
      }
    });

    test('gestor: o erro do login fica no ecrã e é anunciado (#542)', async ({ page }) => {
      await page.goto('/manager/login');
      await page.getByLabel('Nome de utilizador ou e-mail').fill('nao-existe');
      await page.locator('#password').fill('errada');
      await page.getByTestId('gestor-entrar-submeter').click();

      // O Next injecta um `role="alert"` próprio (anunciador de rota): identificar o nosso pela frase.
      const alerta = page.getByRole('alert').filter({ hasText: 'Utilizador ou palavra-passe' });
      await expect(alerta).toContainText('Utilizador ou palavra-passe incorretos.');

      // O defeito era o toast sumir aos ~4 s: passado mais tempo do que isso, tem de continuar.
      await page.waitForTimeout(6000);
      await expect(alerta).toBeVisible();
      await expect(page.getByLabel('Nome de utilizador ou e-mail')).toHaveValue('nao-existe');

      // Um só <main>, o do layout: a página não repete o landmark.
      await expect(page.locator('main')).toHaveCount(1);
      expect(await graves(page), '/manager/login').toEqual([]);
    });

    test('landing sem violações sérias', async ({ page }) => {
      for (const rota of LANDING) {
        await page.goto(rota);
        await page.waitForLoadState('networkidle');
        expect(await graves(page), rota).toEqual([]);
      }
    });
  });
}

test.describe('ecrãs de erro do aluno', () => {
  test('prova inexistente: em português, com saída e sem tentar de novo', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/prova/999999');
    await expect(page.getByText('Esta prova não existe ou já não está disponível.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voltar às provas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/statement not found|not found/i);
  });

  test('página que não existe tem título e saída', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/nao-existe');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Voltar ao início' })).toBeVisible();
  });
});

test.describe('avisos do aluno', () => {
  test('uma falha de carregamento do ranking oferece repetição', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/turma?aba=medias');
    await page.waitForLoadState('networkidle');
    // Um aviso aparece quando o servidor falha ao carregar a aba (o ranking de amigos já tem dados reais).
    const definir = (mode: string) => page.request.post('/aluno/api/mock-fault', { data: { mode } });
    try {
      expect((await definir('500')).ok()).toBeTruthy();
      await page.getByRole('tab', { name: 'Escola' }).click();
      // O erro anuncia-se como alerta (#529): a falha não é "status" passivo.
      const aviso = page.getByRole('alert', { name: 'Não foi possível carregar o ranking' });
      await expect(aviso).toBeVisible();
      await expect(aviso.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    } finally {
      await definir('');
    }
  });
});

test.describe('ranking acessível (#498)', () => {
  test('sincroniza o título com o carregamento, liga a aba ao painel e mostra a unidade da média', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/turma?aba=medias');

    const turma = page.getByRole('tab', { name: 'Turma' });
    const painel = page.locator('#turma-painel').getByRole('tabpanel');
    const painelId = await painel.getAttribute('id');
    expect(painelId).not.toBeNull();
    await expect(turma).toHaveAttribute('aria-controls', painelId ?? '');
    await expect(painel).toHaveAttribute('aria-busy', 'false');

    await page.route('**/aluno/turma**', async (route) => {
      if (route.request().method() === 'POST' && route.request().headers()['next-action']) {
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      await route.continue();
    });

    await page.getByRole('tab', { name: 'Escola' }).click();
    await expect(page.getByRole('heading', { name: 'A carregar Escola…' })).toBeVisible();
    await expect(painel).toHaveAttribute('aria-busy', 'true');
    await expect(painel.getByRole('table')).toHaveCount(0);
    await expect(page.locator('[role="status"][aria-live="polite"]')).toContainText('A carregar o ranking da Escola.');

    await expect(page.getByRole('heading', { name: 'Ranking · Escola' })).toBeVisible();
    await expect(painel).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('[role="status"][aria-live="polite"]')).toContainText('Ranking da Escola carregado');
    await expect(painel.getByRole('table')).toBeVisible();
    await expect(painel.locator('tbody tr').first().locator('td').nth(2)).toContainText('%');
    // A linha da posição fica acima do painel (#812), não dentro dele.
    await expect(page.getByTestId('ranking-posicao')).toContainText('A tua média:');
    await expect(page.getByTestId('ranking-posicao')).toContainText('%');
  });
});

test.describe('aparecer no ranking (#800)', () => {
  test('o interruptor da Liga sai do ranking e o Perfil mostra a mesma escolha', async ({ page }) => {
    await alunoLogin(page);

    await page.goto('/aluno/turma?aba=medias');
    const naLiga = page.getByRole('switch', { name: /Aparecer no ranking/ });
    await expect(naLiga).toBeVisible();
    // Se um teste anterior não repôs a escolha, normaliza para «a aparecer»
    // antes de exercer o interruptor (o mock guarda o estado entre pedidos).
    if (!(await naLiga.isChecked())) {
      await naLiga.click();
      await expect(naLiga).toBeChecked();
    }
    // Hierarquia final: filtros → posição → tabela → cartão verde, com espaço
    // por baixo dos filtros e acima do cartão, e sem bloco explicativo extra.
    const posicao = page.getByTestId('ranking-posicao');
    const filtros = page.getByTestId('ranking-filtros');
    const tabela = page.getByRole('table');
    const destaque = page.getByTestId('ranking-destaque');
    await expect(posicao).toContainText('A tua média: 16,4%');
    await expect(posicao).toContainText('Faltam 1,6 pts');
    const [posicaoBox, abasBox, filtrosBox, tabelaBox, destaqueBox] = await Promise.all([
      posicao.boundingBox(),
      page.getByRole('tablist', { name: 'Comparar com' }).boundingBox(),
      filtros.boundingBox(),
      tabela.boundingBox(),
      destaque.boundingBox(),
    ]);
    expect(abasBox!.y).toBeLessThan(posicaoBox!.y);
    expect(posicaoBox!.y - (filtrosBox!.y + filtrosBox!.height)).toBeGreaterThanOrEqual(16);
    expect(posicaoBox!.y).toBeLessThan(tabelaBox!.y);
    expect(destaqueBox!.y - (tabelaBox!.y + tabelaBox!.height)).toBeGreaterThanOrEqual(16);
    await expect(page.getByText('Este grupo é pequeno')).toHaveCount(0);
    // A posição pode variar depois de jornadas que terminam outra simulação; o
    // contrato é mostrar só topo ou meio, nunca nomear o fundo da tabela.
    await expect(destaque.getByText(/Estás entre os (30% melhores|40% do meio)/, { exact: true })).toBeVisible();
    await expect(destaque.getByText(/Faltam .* para subires um lugar/)).toBeVisible();
    await expect(destaque.getByText(/Mostramos só as posições próximas da tua/)).toBeVisible();
    await expect(page.getByText(/Os colegas veem o teu nome no ranking/)).toBeVisible();

    // Na aba de amigos o cartão verde não encosta ao painel «Os teus amigos».
    await page.getByRole('tab', { name: 'Amigos' }).click();
    const painelAmigos = page.locator('[data-slot="card"]').filter({ has: page.getByText('Os teus amigos', { exact: true }) });
    await expect(painelAmigos).toBeVisible();
    const [cartaoAmigosBox, painelAmigosBox] = await Promise.all([
      destaque.boundingBox(),
      painelAmigos.boundingBox(),
    ]);
    expect(painelAmigosBox!.y - (cartaoAmigosBox!.y + cartaoAmigosBox!.height)).toBeGreaterThanOrEqual(12);
    await expect(posicao).toContainText('A tua média');
    await page.getByRole('tab', { name: 'Turma' }).click();

    // Desligar não tira a linha da tabela: só o nome desaparece, como a frase diz.
    await naLiga.click();
    await expect(naLiga).not.toBeChecked();
    await expect(page.getByText(/Os colegas veem «Um colega» no teu lugar/)).toBeVisible();

    await page.goto(`/aluno/perfil?tab=${encodeURIComponent('Definições')}`);
    const noPerfil = page.getByRole('switch', { name: /Aparecer no ranking/ });
    await expect(noPerfil).not.toBeChecked();
    await expect(page.getByText(/Os colegas veem «Um colega» no teu lugar/)).toBeVisible();

    // Repõe o estado visível para os testes seguintes, que contam com os colegas.
    await noPerfil.click();
    await expect(noPerfil).toBeChecked();
  });
});

test.describe('aviso de correção (#793)', () => {
  test('a nota corrigida chega ao sino e acende o ponto das Provas até marcar como lido', async ({ page }) => {
    await alunoLogin(page);
    // Simula o momento em que a correção fica pronta: `correctedAt` passa a ser agora,
    // mesmo que uma sessão anterior já tenha marcado as notificações como lidas.
    // `page.request` partilha os cookies do browser; o fixture `request` não partilha
    // e levaria o pedido para a página de login em vez da rota do mock.
    const forcar = (status: string) => page.request.post('/aluno/api/mock-correcao', { data: { simulationId: 1, status } });
    try {
      expect((await forcar('DONE')).ok()).toBe(true);
      await page.goto('/aluno/inicio');

      const barra = page.locator('nav[aria-label="Principal"]:visible');
      const provas = barra.getByRole('link', { name: /^Provas/ });
      await expect(provas).toHaveAttribute('aria-label', /^Provas, 1 correção nova/);
      await expect(page.getByTestId('provas-correcao-nova-desktop')).toBeVisible();
      const sino = barra.getByRole('link', { name: 'Notificações' });
      await expect(sino.locator('span[aria-label*="nova"]')).toHaveCount(1);

      // O mesmo aviso no telemóvel: a nota fala pelo nome acessível e acende o ponto
      // na barra inferior, mesmo quando há uma sala aberta a disputar o espaço.
      await page.setViewportSize({ width: 390, height: 844 });
      const provasMobile = page.getByTestId('nav-mobile').getByRole('link', { name: /^Provas, 1 correção nova/ });
      await expect(provasMobile).toBeVisible();
      await expect(page.getByTestId('provas-correcao-nova-mobile')).toBeVisible();
      await expect(page.getByRole('link', { name: /^Notificações, \d+ novas/ })).toHaveCount(1);
      await page.setViewportSize({ width: 1366, height: 860 });

      // O critério de aceitação: sair do ecrã de espera e descobrir a nota pelo sino.
      await sino.click();
      await expect(page).toHaveURL(/\/aluno\/notificacoes/);
      const aviso = page.getByRole('link', { name: /A tua prova de Redes de Computadores foi corrigida: 16,4\/20/ });
      await expect(aviso).toBeVisible();
      await expect(aviso.locator('[aria-label="Nova"]')).toBeVisible();

      await page.getByRole('button', { name: 'Marcar tudo como lido' }).click();
      await expect(aviso.locator('[aria-label="Nova"]')).toHaveCount(0);
      await page.goto('/aluno/inicio');
      await expect(barra.getByRole('link', { name: /^Provas/ })).not.toHaveAttribute('aria-label', /correção/);
      await expect(sino.locator('span[aria-label*="nova"]')).toHaveCount(0);
      await expect(page.getByTestId('provas-correcao-nova-desktop')).toHaveCount(0);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByTestId('nav-mobile').getByRole('link', { name: 'Provas' })).toBeVisible();
      await expect(page.getByTestId('provas-correcao-nova-mobile')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Notificações' })).toHaveCount(1);
    } finally {
      await forcar('');
    }
  });

  test('uma prova entregue fica «A corrigir» até a nota chegar', async ({ page }) => {
    await alunoLogin(page);
    const forcar = (status: string) => page.request.post('/aluno/api/mock-correcao', { data: { simulationId: 1, status } });
    try {
      expect((await forcar('PENDING')).ok()).toBe(true);
      await page.goto('/aluno/prova/1/detalhe');
      const porCorrigir = page.getByRole('listitem').filter({ hasText: 'Prova entregue' });
      await expect(porCorrigir).toContainText('A corrigir');
      await expect(porCorrigir.getByRole('link', { name: 'Ver resultado' })).toHaveCount(0);

      // Sem correção nova, o ponto das Provas apaga-se; o sino continua a ter a entrega.
      await page.goto('/aluno/inicio');
      await expect(page.locator('nav[aria-label="Principal"]:visible').getByRole('link', { name: /^Provas/ })).not.toHaveAttribute('aria-label', /correção/);

      // FAILED quer dizer que o motor não vai corrigir sozinho: a lista diz isso
      // em vez de prometer uma nota pelo sino, e nenhum ponto se acende.
      expect((await forcar('FAILED')).ok()).toBe(true);
      await page.goto('/aluno/prova/1/detalhe');
      const falhada = page.getByRole('listitem').filter({ hasText: 'Prova entregue' });
      // O badge e o texto dizem o mesmo que `/provas`: a correção falhou, não é uma espera (#820).
      await expect(falhada).toContainText('Correção falhou');
      await expect(falhada).toContainText('a correção falhou, abre o resultado e tenta de novo');
      await expect(falhada).not.toContainText('a nota chega pelo sino');
      await page.goto('/aluno/inicio');
      await expect(page.getByTestId('provas-correcao-nova-desktop')).toHaveCount(0);

      expect((await forcar('DONE')).ok()).toBe(true);
      await page.goto('/aluno/prova/1/detalhe');
      // A nota vive no círculo, com nome acessível: o texto já não a repete na
      // linha (#820), por isso a asserção passa a olhar para o círculo.
      const corrigida = page.getByRole('listitem').filter({ hasText: 'Prova corrigida' });
      await expect(corrigida.getByRole('img', { name: 'Nota 16,4 valores' })).toBeVisible();
    } finally {
      await forcar('');
    }
  });
});

test.describe('títulos', () => {
  test('cada página do aluno e do gestor tem o seu título', async ({ page }) => {
    const titulos = new Map<string, string>();
    const ver = async (rota: string) => {
      await page.goto(rota);
      await page.waitForLoadState('networkidle');
      const titulo = await page.title();
      expect(titulo, rota).not.toBe('');
      expect(titulos.get(titulo), `${rota} repete o título de ${titulos.get(titulo)}: ${titulo}`).toBeUndefined();
      titulos.set(titulo, rota);
    };
    await alunoLogin(page);
    for (const rota of ALUNO) await ver(rota);
    const ctx = await page.context().browser()!.newContext();
    const gestor = await ctx.newPage();
    await gestorLogin(gestor);
    for (const rota of GESTOR) {
      await gestor.goto(rota);
      await gestor.waitForLoadState('networkidle');
      const titulo = await gestor.title();
      expect(titulos.get(titulo), `${rota} repete o título de ${titulos.get(titulo)}: ${titulo}`).toBeUndefined();
      titulos.set(titulo, rota);
    }
    await ctx.close();
  });
});

/** Alvos de toque (#348): o axe só falha abaixo de 24 px; no telemóvel exigimos mais nos ecrãs principais. */
test.describe('alvos de toque no telemóvel', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('os alvos do aluno não ficam abaixo dos 24 px e o cabeçalho cumpre os 44 px', async ({ page }) => {
    await alunoLogin(page);
    for (const rota of ['/aluno/inicio', '/aluno/provas', '/aluno/perfil']) {
      await page.goto(rota);
      await page.waitForLoadState('networkidle');
      const pequenos = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('a,button,input:not([type=hidden]),select,textarea')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline';
            return r.width > 0 && r.height > 0 && !e.closest('.sr-only') && !inline && (r.width < 24 || r.height < 24);
          })
          .map((e) => `${e.tagName} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)} ${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}`),
      );
      expect(pequenos, rota).toEqual([]);
    }
    await page.goto('/aluno/inicio');
    for (const [papel, nome] of [['button', /Conta de/], ['link', /Kixi, início/]] as const) {
      const caixa = await page.locator('header.sticky').getByRole(papel, { name: nome }).first().boundingBox();
      expect(caixa?.height ?? 0, String(nome)).toBeGreaterThanOrEqual(44);
    }
  });
});

/** Menu da conta por cima do conteúdo (#752): dentro da barra lateral `sticky` ficava por baixo do feed e dos comentários. */
test.describe('menu da conta por cima do conteúdo (#752)', () => {
  test('com o feed e os comentários abertos, o menu fica visível e clicável', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await alunoLogin(page);
    await page.goto('/aluno/inicio');
    await expect(page.getByRole('article').first()).toBeVisible();
    await page.getByRole('link', { name: /Comentar/ }).first().click();
    await expect(page.getByLabel('Escrever um comentário').first()).toBeVisible();

    const conta = page.locator('button[aria-haspopup="menu"]:visible').first();
    await conta.click();
    const menu = page.getByRole('menu', { name: 'Conta' });
    await expect(menu).toBeVisible();

    // Cada opção é o elemento de cima no seu próprio centro: nada do conteúdo lhe pinta por cima.
    for (const nome of ['O meu perfil', 'Privacidade', 'Cookies', 'Terminar sessão']) {
      const tapada = await page.getByRole('menuitem', { name: nome }).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !topo || !el.contains(topo);
      });
      expect(tapada, `«${nome}» tapada por outro elemento`).toBe(false);
    }

    // Tab sai do menu: fecha-o e o foco volta ao botão da conta.
    await page.keyboard.press('Tab');
    await expect(menu).toHaveCount(0);
    await expect(conta).toBeFocused();

    await conta.click();
    await page.getByRole('menuitem', { name: 'O meu perfil' }).click();
    await expect(page).toHaveURL(/\/aluno\/perfil/);
    await expect(page.getByRole('menu', { name: 'Conta' })).toHaveCount(0);
  });
});

/** Passe visual do aluno (#761): títulos com espaço, rótulos de ação numa linha e o botão do tutor dentro do campo. */
test.describe('passe visual do aluno (#761)', () => {
  /** Rótulos de ação que partiram em duas linhas: devolve os que ocupam mais do que uma. */
  async function partidos(page: Page) {
    return page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main a, main button, main span.px-btn')]
        .filter((e) => /^(Ver resultado|Continuar|Retomar|Ver a prova|Começar)$/.test((e.textContent ?? '').trim()))
        .filter((e) => e.getBoundingClientRect().width > 0)
        .filter((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          const linhas = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
          return linhas.size > 1;
        })
        .map((e) => `${(e.textContent ?? '').trim()} (${Math.round(e.getBoundingClientRect().width)} px)`),
    );
  }

  for (const width of [360, 390, 1366]) {
    test(`a ${width} px: sem títulos colados, sem rótulos partidos e o enviar dentro do campo`, async ({ page }) => {
      await page.setViewportSize({ width, height: 860 });
      await alunoLogin(page);

      await page.goto('/aluno/provas?aba=enunciados');
      await expect(page.getByRole('link', { name: /Ver a prova|Retomar|Ver resultado/ }).first()).toBeVisible();
      expect(await partidos(page), 'rótulos partidos em Provas').toEqual([]);

      await page.goto('/aluno/prova/1/detalhe');
      const titulo = page.getByRole('heading', { name: 'As tuas tentativas' });
      await expect(titulo).toBeVisible();
      const folga = await titulo.evaluate((h) => h.getBoundingClientRect().top - h.closest('[data-slot="card"]')!.getBoundingClientRect().top);
      expect(folga, 'espaço entre o topo do cartão e o título').toBeGreaterThanOrEqual(16);
      expect(await partidos(page), 'rótulos partidos no detalhe').toEqual([]);

      await page.goto('/aluno/tutor?statementId=1');
      const campo = page.getByLabel('Mensagem para o tutor');
      await campo.fill('Uma dúvida');
      const enviar = page.getByRole('button', { name: 'Enviar', exact: true });
      const [c, b] = await Promise.all([campo.boundingBox(), enviar.boundingBox()]);
      expect(c && b, 'campo e botão visíveis').toBeTruthy();
      expect(b!.x).toBeGreaterThanOrEqual(c!.x);
      expect(b!.x + b!.width).toBeLessThanOrEqual(c!.x + c!.width);
      expect(b!.y).toBeGreaterThanOrEqual(c!.y);
      expect(b!.y + b!.height).toBeLessThanOrEqual(c!.y + c!.height);
      expect(b!.height, 'alvo de toque').toBeGreaterThanOrEqual(40);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), 'scroll horizontal').toBe(false);
    });
  }
});

/** Backend a falhar (#350): o aluno fica na aplicação com uma mensagem e uma saída, nunca no login nem em branco. */
test.describe('backend a falhar', () => {
  for (const modo of ['500', 'timeout'] as const) {
    test(`com o servidor em ${modo} o aluno continua dentro e vê uma mensagem`, async ({ page }) => {
      await alunoLogin(page);
      const definir = (mode: string) => page.request.post('/aluno/api/mock-fault', { data: { mode } });
      try {
        expect((await definir(modo)).ok()).toBeTruthy();
        for (const rota of ['/aluno/inicio', '/aluno/provas', '/aluno/perfil']) {
          await page.goto(rota);
          await page.waitForLoadState('networkidle');
          await expect(page, rota).not.toHaveURL(/entrar/);
          await expect(page.locator('#conteudo, main').first(), rota).toContainText(/\S/);
          expect(await page.getByRole('button', { name: /tentar (de )?novo/i }).count() + (await page.getByRole('link', { name: /tentar (de )?novo/i }).count()), `${rota} sem «Tentar de novo»`).toBeGreaterThan(0);
        }
      } finally {
        await definir('');
      }
      await page.goto('/aluno/inicio');
      await expect(page).toHaveURL(/\/aluno\/inicio/);
    });
  }

  // O travão do tutor (#192) não pode falhar aberto: se a leitura das tentativas cair,
  // não se sabe se a prova está a correr. A conta 12345 tem uma tentativa viva na prova 2.
  test('com o servidor em baixo o tutor não abre durante a prova', async ({ page }) => {
    await alunoLogin(page);
    const definir = (mode: string) => page.request.post('/aluno/api/mock-fault', { data: { mode } });

    await page.goto('/aluno/tutor?statementId=2');
    await expect(page.getByRole('heading', { name: 'O tutor está fechado durante a prova' })).toBeVisible();

    try {
      expect((await definir('500')).ok()).toBeTruthy();
      await page.goto('/aluno/tutor?statementId=2');
      await expect(page.getByText('Não foi possível confirmar o estado da prova')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Voltar à prova' })).toBeVisible();
    } finally {
      await definir('');
    }

    await page.goto('/aluno/tutor?statementId=2');
    await expect(page.getByRole('heading', { name: 'O tutor está fechado durante a prova' })).toBeVisible();
  });
});

/** Amigos (#139): convidar, aceitar e o ranking de amigos com dados reais em vez de "chega em breve". */
test.describe('amigos e ranking de amigos', () => {
  test('o aluno aceita um pedido recebido e vê o amigo e o ranking de amigos', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/turma?aba=medias');
    // Sem esperar pela hidratação o clique no separador perde-se na build de produção.
    await page.waitForLoadState('networkidle');
    await page.getByRole('tab', { name: 'Amigos' }).click();
    await expect(page.getByRole('region', { name: 'Amigos' })).toBeVisible();
    await expect(page.getByText(/chega em breve|não está disponível/i)).toHaveCount(0);
    // A lista chega depois da hidratação: espera pela amiga que já está aceite antes de olhar para os pedidos.
    await expect(page.getByRole('region', { name: 'Amigos' })).toContainText('Sara P.');
    // O mock guarda o estado entre tentativas: numa repetição o pedido já foi aceite.
    const pedidos = page.getByRole('region', { name: 'Pedidos recebidos' });
    if (await pedidos.isVisible()) {
      await pedidos.getByRole('button', { name: 'Aceitar' }).click();
    }
    await expect(page.getByRole('region', { name: 'Amigos' })).toContainText('Nuno D.');
    await expect(pedidos).toHaveCount(0);
    expect(await graves(page)).toEqual([]);
  });
});

/** Comparação entre escolas (#129): consentimento, escolas com poucos alunos e a métrica de XP. */
test.describe('ranking global e métrica', () => {
  test('o global pede consentimento, explica porque está vazio e o XP muda a tabela', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/turma?aba=medias');
    await page.waitForLoadState('networkidle');
    await page.getByRole('tab', { name: 'Global' }).click();
    // O mock guarda o consentimento entre tentativas: numa repetição já foi dado.
    const participar = page.getByRole('button', { name: 'Quero participar' });
    const retirar = page.getByRole('button', { name: /Deixar de participar/ });
    // Espera pela resposta do servidor: antes dela a página ainda mostra a tabela da aba anterior.
    await expect(page.getByText(/Comparar-te com alunos de outras escolas|pelo menos 10 alunos/)).toBeVisible();
    if (await participar.isVisible()) {
      // Um clique dado antes de a página reagir perde-se: repete até a explicação aparecer.
      await expect(async () => {
        if (await participar.isVisible()) await participar.click();
        await expect(page.getByText(/pelo menos 10 alunos/)).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 15_000 });
    }
    await expect(page.getByText(/pelo menos 10 alunos/)).toBeVisible();
    await expect(retirar).toBeVisible();
    expect(await graves(page)).toEqual([]);
    await retirar.click();
    await expect(participar).toBeVisible();
    // Sem board (o 403 do global pede consentimento), não há linha de posição.
    await expect(page.getByTestId('ranking-posicao')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Turma' }).click();
    await page.getByLabel('Ordenar por').selectOption('xp');
    await expect(page.locator('th', { hasText: /^XP$/ })).toBeVisible();
    await page.getByLabel('Período').selectOption('month');
    // O período entra no pedido: sem erro, com a tabela ou com o estado vazio, mas nunca um aviso.
    await expect(page.getByLabel('Período')).toHaveValue('month');
    await expect(page.locator('th', { hasText: /^XP$/ }).or(page.getByText('Ainda não há dados'))).toBeVisible();
    await expect(page.locator('[data-slot="alert"]')).toHaveCount(0);
    expect(await graves(page)).toEqual([]);
  });

  test('no telemóvel os filtros das provas ficam recolhidos e aplicam-se ao mudar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/aluno/entrar');
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(process.env.E2E_PASSWORD ?? 'Kixi1234!');
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    // `aba=enunciados` (#795/#806): a conta «12345» é partilhada pela suite e pode já ter uma
    // sala a decorrer, caso em que /provas abriria nas Salas — e os filtros só existem na aba
    // dos enunciados, que é a que este teste quer mesmo exercitar.
    await page.goto('/aluno/provas?aba=enunciados');
    const filtros = page.getByRole('button', { name: /^Filtros/ });
    await expect(filtros).toBeVisible();
    await expect(page.getByLabel('Tipo de prova')).toBeHidden();
    await filtros.click();
    await expect(page.getByLabel('Tipo de prova')).toBeVisible();
    const opcao = await page.getByLabel('Tipo de prova').locator('option:not([value=""])').first().getAttribute('value');
    await page.getByLabel('Tipo de prova').selectOption(opcao!);
    await expect(page).toHaveURL(/tipo=/);
    await expect(page.getByRole('button', { name: /^Filtros, 1 ativos/ })).toBeVisible();
  });
});

test.describe('auditoria de UX do aluno', () => {
  test('no telemóvel o perfil não transborda e os campos cumprem os 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/aluno/entrar');
    const campos = await page.locator('input:not([type=hidden])').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.min(...campos), 'altura dos campos').toBeGreaterThanOrEqual(44);
    const link = await page.getByRole('link', { name: 'Criar conta' }).boundingBox();
    expect(link?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.getByLabel('Utilizador ou email').fill('12345');
    await page.locator('#password').fill(process.env.E2E_PASSWORD ?? 'Kixi1234!');
    await page.getByTestId('aluno-entrar-submeter').click();
    await expect(page).toHaveURL(/\/aluno\/inicio/);
    await page.goto('/aluno/perfil');
    await page.getByRole('tab', { name: 'Definições' }).click();
    await expect(page.getByRole('button', { name: 'Terminar sessão' })).toBeVisible();
    const transborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(transborda, 'scroll horizontal no perfil').toBe(false);
    const botao = await page.getByRole('button', { name: 'Editar perfil' }).boundingBox();
    expect((botao?.x ?? 0) + (botao?.width ?? 0)).toBeLessThanOrEqual(390);
  });
});

/** O início (nova experiência, #729): o progresso vive no perfil e o calendário na coluna
 *  da direita (ecrã grande) ou no topo de Provas (telemóvel). No telemóvel o compositor
 *  inline (#796) figura no topo, acima das publicações, em vez do botão flutuante. */
test.describe('início sem blocos acima das publicações', () => {
  test('no telemóvel o compositor está no topo e publicar é um toque (#796)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await alunoLogin(page);
    await page.goto('/aluno/inicio');
    await expect(page.getByTestId('mobile-progresso')).toHaveCount(0);
    // #796: o compositor está à vista (o FAB só existe com o compositor fora da viewport,
    // o que depende do comprimento da lista — a conta actual difere da local).
    await expect(page.getByRole('textbox', { name: 'Nova publicação' })).toBeVisible();
    await expect(page.getByRole('article').first()).toBeVisible();
    // `aba=enunciados` (#795/#806): a conta é partilhada pela suite e pode já ter uma sala a
    // decorrer, caso em que /provas abriria nas Salas — e o Calendário só vive na aba dos
    // enunciados no telemóvel, que é o que este teste verifica.
    await page.goto('/aluno/provas?aba=enunciados');
    await expect(page.getByRole('region', { name: 'Calendário' })).toBeVisible();
  });

  test('em ecrã grande a coluna da direita só tem os temas e o calendário', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await alunoLogin(page);
    await page.goto('/aluno/inicio');
    const coluna = page.locator('aside[aria-label="Destaques"]');
    await expect(coluna).toBeVisible();
    await expect(coluna.getByRole('region', { name: 'Calendário' })).toBeVisible();
    await expect(coluna.getByRole('heading', { name: 'O teu progresso' })).toHaveCount(0);
  });
});

/** Prepara-te para a prova: a matriz que o professor carregou, o treino por temas e a simulação com questões de provas anteriores. */
test.describe('treino por temas a partir da matriz da prova', () => {
  test('do calendário à simulação: temas da matriz, quantidades por tema e prova montada', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 860 });
    await alunoLogin(page);
    await page.goto('/aluno/inicio');
    await page.locator('aside[aria-label="Destaques"]').getByRole('link', { name: /Teste 2 de Redes/ }).click();
    await expect(page).toHaveURL(/provas\/preparar\?sala=4/);
    await expect(page.getByRole('heading', { level: 1, name: 'Teste 2 de Redes de Computadores' })).toBeVisible();
    for (const tema of ['Endereçamento IP', 'Sub-redes', 'Modelo OSI', 'Protocolos de rede']) {
      await expect(page.getByRole('heading', { level: 3, name: tema })).toBeVisible();
    }
    expect(await graves(page), 'acessibilidade do ecrã de preparação').toEqual([]);

    // Por omissão, as quantidades da matriz: 3 + 3 + 2 + 2.
    await expect(page.getByText('10 questões · cerca de 60 min')).toBeVisible();
    await page.getByRole('button', { name: 'Menos questões de Modelo OSI' }).click();
    await page.getByRole('button', { name: 'Menos questões de Modelo OSI' }).click();
    await expect(page.getByText('8 questões · cerca de 48 min')).toBeVisible();
    // «Como na prova» deixa de estar escolhido quando se mexe à mão, e volta a repor a matriz.
    await expect(page.getByRole('button', { name: 'Como na prova' })).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Como na prova' }).click();
    await expect(page.getByText('10 questões · cerca de 60 min')).toBeVisible();

    await page.getByRole('button', { name: 'Simular a prova' }).click();
    await expect(page).toHaveURL(/\/aluno\/prova\/\d+/);
    await expect(page.getByRole('heading', { level: 1, name: 'Treino · Matriz do Teste 2' })).toBeVisible();
    // As 10 questões escolhidas, num tempo proporcional ao da prova, e nenhuma é da prova agendada (enunciado 9).
    await expect(page.getByText('1/10')).toBeVisible();
    await expect(page.getByRole('timer', { name: 'Tempo restante' })).toBeVisible();
  });

  test('no telemóvel o ecrã cabe e a barra de resumo não tapa a navegação', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await alunoLogin(page);
    await page.goto('/aluno/provas/preparar?sala=4&prova=9');
    await expect(page.getByRole('button', { name: 'Simular a prova' })).toBeVisible();
    await expect(page.getByTestId('nav-mobile')).toBeVisible();
    const semScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(semScroll, 'sem scroll horizontal').toBe(true);
  });

  test('uma sala sem matriz continua a mostrar as provas da disciplina', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/provas/preparar?sala=3&prova=1');
    await expect(page.getByRole('heading', { name: 'O que sai na prova' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simular a prova' })).toHaveCount(0);
  });
});

/** O 404 da landing (#544): endereço partido devolve "Esta página não existe" em
 *  português, na marca do site, com saída clara - e o banner de cookies nunca por
 *  cima de nada. Antes era o 404 de omissão do Next: inglês, sem marca, sem saída. */
test.describe('404 da landing (#544)', () => {
  async function semEscolha(page: Page) {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
  }

  test('404 com status certo, título em português, marca e saída', async ({ page, request }) => {
    const resposta = await request.get('/nao-existe-xyz');
    expect(resposta.status(), 'o status HTTP').toBe(404);

    await semEscolha(page);
    await page.goto('/nao-existe-xyz');
    await expect(page).toHaveTitle(/Página não encontrada · Kixi/);
    await expect(page.getByRole('heading', { level: 1, name: 'Esta página não existe' })).toBeVisible();
    // A marca: o cabeçalho leva de volta ao início ("Kixi, início") e o texto é o meu.
    await expect(page.getByRole('link', { name: 'Kixi, início' })).toBeVisible();
    const inicio = page.getByRole('link', { name: 'Ir para o início' });
    await expect(inicio).toBeVisible();
    expect(await inicio.getAttribute('href')).toBe('/');
    // O segundo caminho: entrar. O cabeçalho e o corpo têm o seu; o rodapé pode repetir.
    expect(
      await page.getByRole('link', { name: 'Entrar' }).count(),
      'pelo menos o do cabeçalho e o do corpo',
    ).toBeGreaterThanOrEqual(2);
  });

  test('sem violações sérias de acessibilidade, com o banner na página', async ({ page }) => {
    await semEscolha(page);
    await page.goto('/nao-existe-xyz');
    await page.waitForLoadState('networkidle');
    expect(await page.locator('section.ck').count(), 'o banner faz parte da página').toBe(1);
    expect(await graves(page)).toEqual([]);
  });

  test.describe('no telemóvel', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('o banner de cookies por cima, mas sem tapar o conteúdo do 404', async ({ page }) => {
      await semEscolha(page);
      await page.goto('/nao-existe-xyz');
      const bnn = page.locator('section.ck');
      await expect(bnn).toBeVisible();
      // O botão principal acaba antes do topo do banner: nada do que interessa
      // fica escondido por baixo dele (a altura do banner é contrato de outra issue).
      const cta = page.getByRole('link', { name: 'Ir para o início' });
      await expect(cta).toBeVisible();
      const ctaBox = await cta.boundingBox();
      const caixa = await bnn.boundingBox();
      expect((ctaBox?.y ?? 0) + (ctaBox?.height ?? 0), 'o botão acaba antes do banner').toBeLessThanOrEqual(caixa!.y);
      // E o título da conversa é o primeiro que se vê.
      await expect(page.getByRole('heading', { name: 'Esta página não existe' })).toBeInViewport();
    });
  });
});

/** Contraste da landing (#520): títulos e texto pequeno com o rácio do WCAG AA. A página usa só os tokens do design system,
 *  e o axe confirma-o em desktop, no telemóvel e com movimento reduzido. */
test.describe('contraste da landing (#520)', () => {
  // O contraste mede-se no estado de repouso: durante a animação de scroll há texto a meia opacidade.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('axe sem falta de contraste no herói, nos passos e nos blocos para alunos e escolas', async ({ page }) => {
    for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page })
        .include('.hero')
        .include('#porque')
        .include('#como-funciona')
        .include('#alunos')
        .include('#escolas')
        .include('#comecar')
        .withRules(['color-contrast'])
        .analyze();
      expect(violations.map((v) => v.id), `${viewport.width}px`).toEqual([]);
    }
  });
});

/** O banner de cookies no telemóvel (#545): frase curta que se lê toda, dois botões
 *  do mesmo peso e foco que não rouba nem prende - nunca um quarto do ecrã por
 *  cima do formulário, como o visitante viu em produção. */
test.describe('banner de cookies no telemóvel (#545)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  /** 12% da altura do viewport: se a cópia mudar, o limite acompanha. */
  const LIMITE = Math.floor(844 * 0.12);

  /** Sem escolha guardada: é o visitante da primeira vez que o critério mede. */
  async function semEscolha(page: Page) {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
  }

  const banner = (page: Page) => page.locator('section.ck, body > section[role="dialog"]').first();

  const paginas = ['/', '/doar', '/aluno/entrar', '/aluno/cadastro'] as const;

  test('cabe em pouco mais de um décimo do ecrã nas páginas de entrada', async ({ page }) => {
    await semEscolha(page);
    for (const rota of paginas) {
      await page.goto(rota);
      await expect(banner(page), `banner em ${rota}`).toBeVisible();
      const caixa = await banner(page).boundingBox();
      expect(caixa?.height ?? Infinity, rota).toBeLessThanOrEqual(LIMITE);
    }
  });

  test('o texto lê-se todo e o Saber mais está à vista', async ({ page }) => {
    await semEscolha(page);
    // Sem corte: o parágrafo cabe inteiro na caixa do banner - nada de texto
    // escondido com link focável no escuro.
    for (const rota of ['/', '/aluno/entrar'] as const) {
      await page.goto(rota);
      const bnn = banner(page);
      await expect(bnn).toBeVisible();
      const dentro = await bnn.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const p = el.querySelector('p')?.getBoundingClientRect();
        return p ? { fundoBanner: b.bottom, fundoTexto: p.bottom } : null;
      });
      expect(dentro, `texto em ${rota}`).not.toBeNull();
      expect(dentro!.fundoTexto, `texto cortado em ${rota}`).toBeLessThanOrEqual(dentro!.fundoBanner);
    }
    // Na landing o Saber mais existe sempre: visível e dentro do banner.
    await page.goto('/');
    const bnn = banner(page);
    const saber = bnn.getByRole('link', { name: 'Saber mais' });
    await expect(saber, 'Saber mais na landing').toBeInViewport();
    const caixas = await bnn.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const l = el.querySelector('a[href*="cookies"]')?.getBoundingClientRect();
      return l ? { fundo: b.bottom, link: l.bottom } : null;
    });
    expect(caixas, 'Saber mais dentro do banner').not.toBeNull();
    expect(caixas!.link, 'Saber mais cortado').toBeLessThanOrEqual(caixas!.fundo);
    // No aluno o link só existe com APP_ORIGIN (produção): em dev fica de fora
    // em vez de apontar a um 404, por isso aqui só se verifica o parágrafo.
  });

  test('o banner não tapa o botão principal das páginas de entrada', async ({ page }) => {
    await semEscolha(page);
    for (const rota of ['/doar', '/aluno/entrar', '/aluno/cadastro'] as const) {
      await page.goto(rota);
      const bnn = banner(page);
      await expect(bnn).toBeVisible();
      const botao =
        rota === '/doar'
          ? page.getByRole('button', { name: 'Continuar' })
          : page.getByTestId(rota === '/aluno/entrar' ? 'aluno-entrar-submeter' : 'aluno-cadastro-submeter');
      // Como quem termina o formulário: até ao fim da página, onde a folga
      // inferior reserva espaço para o banner. O doar não faz scroll.
      if (rota !== '/doar') {
        await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      }
      const caixas = await page.evaluate(() => {
        const b = document.querySelector('section.ck, body > section[role="dialog"]')?.getBoundingClientRect();
        return b ? { topo: b.top } : null;
      });
      const cta = await botao.boundingBox();
      expect(caixas, `banner em ${rota}`).not.toBeNull();
      expect((cta?.y ?? Infinity) + (cta?.height ?? 0), `botão tapado em ${rota}`).toBeLessThanOrEqual(caixas!.topo);
    }
  });

  test('os dois botões pesam o mesmo: tamanho, borda e fundo', async ({ page }) => {
    await semEscolha(page);
    await page.goto('/aluno/entrar');
    await expect(banner(page)).toBeVisible();
    const botaos = banner(page).getByRole('button', { name: /Só necessários|Aceitar/ });
    await expect(botaos).toHaveCount(2);
    const pesos = await botaos.evaluateAll((els) =>
      els.map((el) => {
        const s = getComputedStyle(el);
        return `${s.fontSize}|${s.borderTopWidth}|${s.backgroundColor}|${s.borderTopColor}`;
      }),
    );
    expect(new Set(pesos).size, `pesos: ${pesos.join(' vs ')}`).toBe(1);
  });

  test('o foco começa no banner e o Esc devolve-o ao corpo da página', async ({ page }) => {
    await semEscolha(page);
    // No doar ninguém tem autofocus: a hidratação traz o foco para o banner,
    // sem prender quem navega com o Tab.
    await page.goto('/doar');
    await expect(banner(page)).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => (document.activeElement as HTMLElement)?.role === 'dialog'))
      .toBe(true);
    await page.keyboard.press('Escape');
    // Critério real: o corpo, não só "fora do banner".
    await expect
      .poll(() => page.evaluate(() => (document.activeElement as HTMLElement)?.tagName))
      .toBe('BODY');
  });

  test('o banner não rouba o foco de quem está a escrever', async ({ page }) => {
    // Foco antes da hidratação: o input é SSR, os scripts (e o efeito do banner)
    // vêm depois. Se o guarda funciona, o foco fica no campo e o banner aparece.
    await semEscolha(page);
    await page.goto('/aluno/entrar', { waitUntil: 'commit' });
    await page.locator('#usernameOrEmail').waitFor({ state: 'attached' });
    await page.evaluate(() => document.getElementById('usernameOrEmail')?.focus());
    await expect(banner(page)).toBeVisible();
    await expect(page.getByLabel('Utilizador ou email')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Utilizador ou email')).toBeFocused();
  });

  test('escolher uma das opções fecha o banner e devolve o foco ao corpo', async ({ page }) => {
    await semEscolha(page);
    await page.goto('/aluno/entrar');
    await expect(banner(page)).toBeVisible();
    await banner(page).getByRole('button', { name: 'Só necessários' }).click();
    await expect(banner(page)).toHaveCount(0);
    // Sem autofocus no formulário, o destino honesto é o corpo: foco em lado nenhum visível.
    await expect
      .poll(() => page.evaluate(() => (document.activeElement as HTMLElement)?.tagName))
      .toBe('BODY');
  });
});

/** Doação sem ecrã cortado (#515): com altura fixa e scroll escondido, zoom, teclado
 *  virtual ou paisagem deixavam campos e botões fora de vista. */
test.describe('doação sem ecrã cortado (#515)', () => {
  async function semEscolha(page: Page) {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
  }

  /** Avança o passo 0 com um PDF: não passa pela análise de imagem, entra limpo.
   *  Idempotente: cada upload gera um File novo (sem deduplicação possível). */
  async function carregarPdf(page: Page) {
    if ((await page.locator('.dn-files__item').count()) > 0) return;
    await page.locator('input[type="file"]').setInputFiles({
      name: 'enunciado.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'),
    });
    // O nome leva ellipsis e a 195 px pode ter área zero: o que prova o upload é
    // a linha do ficheiro e a contagem, não o nome.
    await expect(page.locator('.dn-files__item')).toHaveCount(1);
    await expect(page.getByText(/1 folha/)).toBeVisible();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByLabel('Instituição')).toBeVisible();
  }

  /** Preenche o passo 1 e avança para o envio. */
  async function irParaEnvio(page: Page) {
    await carregarPdf(page);
    await page.getByLabel('Instituição').fill('Escola E2E');
    await page.getByLabel('Disciplina').fill('Matemática');
    await page.getByLabel('Tipo de prova').selectOption('Teste');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByLabel(/Tenho direito/)).toBeVisible();
  }

  /** Controlos do ecrã atual, sem a armadilha anti-robôs (invisível de propósito). */
  function controlos(page: Page) {
    return page.locator(
      'fieldset.dn-screen:not([hidden]) input:not([name="website"]):not([type="hidden"]), ' +
        'fieldset.dn-screen:not([hidden]) select, ' +
        'fieldset.dn-screen:not([hidden]) textarea, ' +
        'fieldset.dn-screen:not([hidden]) button',
    );
  }

  async function alcancaveis(page: Page, onde: string) {
    const els = controlos(page);
    const n = await els.count();
    expect(n, `controlos em ${onde}`).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const el = els.nth(i);
      await el.scrollIntoViewIfNeeded();
      await expect(el, `controlo ${i} em ${onde}`).toBeVisible();
    }
    // Só o conteúdo da doação: o banner fixo (contrato da #546) também mexe no
    // scrollWidth do documento, e não é desta issue.
    const transborda = await page.evaluate(() => {
      const main = document.querySelector('.dn-main');
      return main ? main.scrollWidth > main.clientWidth + 1 : false;
    });
    expect(transborda, `scroll horizontal em ${onde}`).toBe(false);
  }

  async function botaoAcimaDoBanner(page: Page, nome: string) {
    const botao = page.getByRole('button', { name: nome, exact: true });
    await expect(botao, nome).toBeVisible();
    const bnn = page.locator('section.ck');
    await expect(bnn, 'banner presente').toHaveCount(1);
    // A reserva vem da altura medida: esperar por ela, senão mede-se antes do
    // efeito e o botão parece tapado sem estar.
    await expect
      .poll(
        () => page.evaluate(() => document.documentElement.style.getPropertyValue('--ck-banner-h')),
        'altura medida do banner',
      )
      .not.toBe('');
    // No fim da página, onde a folga inferior reserva espaço para o banner.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    const [cta, caixa] = await Promise.all([botao.boundingBox(), bnn.boundingBox()]);
    expect((cta?.y ?? Infinity) + (cta?.height ?? 0), `${nome} tapado`).toBeLessThanOrEqual(caixa!.y);
  }

  test('zoom 200%: todos os campos e botões são alcançáveis', async ({ page }) => {
    // 200% sobre 390×844 em px de CSS: metade da largura e da altura. Sem CSS
    // `zoom`, que parte o posicionamento fixo do banner no Chromium.
    await page.setViewportSize({ width: 195, height: 422 });
    await semEscolha(page);
    await page.goto('/doar');
    await alcancaveis(page, 'passo 0 em zoom 200%');
    await carregarPdf(page);
    await alcancaveis(page, 'passo 1 em zoom 200%');
    for (const nome of ['Voltar', 'Continuar']) {
      const botao = page.getByRole('button', { name: nome });
      await botao.scrollIntoViewIfNeeded();
      await expect(botao, `${nome} em zoom 200%`).toBeVisible();
    }
    await irParaEnvio(page);
    await alcancaveis(page, 'passo 2 em zoom 200%');
    const doar = page.getByRole('button', { name: 'Doar', exact: true });
    await doar.scrollIntoViewIfNeeded();
    await expect(doar, 'Doar em zoom 200%').toBeVisible();
  });

  test('o banner nunca cobre Continuar nem Doar', async ({ page }) => {
    // Precisa do banner compacto da #546: sem ele o botão fica por baixo.
    await page.setViewportSize({ width: 390, height: 844 });
    await semEscolha(page);
    await page.goto('/doar');
    await botaoAcimaDoBanner(page, 'Continuar');
    await irParaEnvio(page);
    await botaoAcimaDoBanner(page, 'Doar');
  });

  test('360×640 e janela reduzida mantêm o CTA acima dos cookies', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await semEscolha(page);
    await page.goto('/doar');
    await expect(page.locator('section.ck')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--ck-banner-h')))
      .not.toBe('');
    await testInfo.attach('doar-360x640-cookies', { body: await page.screenshot(), contentType: 'image/png' });
    await botaoAcimaDoBanner(page, 'Continuar');

    // Reduzir o viewport simula o espaço visível que sobra quando o teclado
    // virtual está aberto num telemóvel.
    await page.setViewportSize({ width: 360, height: 400 });
    await expect(page.locator('.dn-stage')).toHaveCSS('height', '400px');
    await testInfo.attach('doar-360x400-teclado-cookies', { body: await page.screenshot(), contentType: 'image/png' });
    await botaoAcimaDoBanner(page, 'Continuar');
  });

  test('a foto grande é comprimida antes do POST e a nova tentativa é manual', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
    await page.goto('/doar');

    // Gera uma folha vertical de 12,96 MB: textura leve para evitar uma imagem
    // artificialmente fácil de comprimir, com linhas horizontais de texto.
    const originalBytes = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1800;
      canvas.height = 2400;
      const context = canvas.getContext('2d')!;
      const image = context.createImageData(canvas.width, canvas.height);
      let seed = 719;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const offset = (y * canvas.width + x) * 4;
          const isText = y % 72 < 8 && x > 180 && x < 1600 && (x + Math.floor(y / 72) * 19) % 97 < 72;
          const shade = isText ? 22 : 244 + (seed % 9);
          image.data[offset] = shade;
          image.data[offset + 1] = shade;
          image.data[offset + 2] = shade;
          image.data[offset + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), 'image/png'));
      const file = new File([blob], 'prova-grande.png', { type: 'image/png' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return file.size;
    });
    expect(originalBytes).toBeGreaterThan(2 * 1024 * 1024);
    await expect(page.locator('.dn-files__item')).toHaveCount(1);
    await expect(page.locator('.dn-files__size')).not.toHaveText('a reduzir…', { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();

    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Instituição').fill('Escola E2E');
    await page.getByLabel('Disciplina').fill('Matemática');
    await page.getByLabel('Tipo de prova').selectOption('Teste');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel(/Tenho direito/).check();

    let attempts = 0;
    const observed: { sentFile: { name: string; bytes: number; width: number; height: number } | null } = { sentFile: null };
    await page.route('**/api/doar', async (route) => {
      attempts++;
      if (attempts === 1) {
        await route.abort('failed');
        return;
      }
      const request = route.request();
      const boundary = /boundary=([^;]+)/.exec(request.headers()['content-type'] ?? '')?.[1];
      const body = request.postDataBuffer();
      if (!boundary || !body) throw new Error('O POST não contém multipart/form-data.');
      const fileHeader = Buffer.from('Content-Disposition: form-data; name="files"; filename="');
      const headerAt = body.indexOf(fileHeader);
      const dataAt = body.indexOf(Buffer.from('\r\n\r\n'), headerAt) + 4;
      const dataEnd = body.indexOf(Buffer.from(`\r\n--${boundary}`), dataAt);
      const bytes = body.subarray(dataAt, dataEnd);
      let width = 0;
      let height = 0;
      for (let i = 2; i + 9 < bytes.length;) {
        if (bytes[i] !== 0xff) { i++; continue; }
        const marker = bytes[i + 1];
        const length = bytes.readUInt16BE(i + 2);
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
          height = bytes.readUInt16BE(i + 5);
          width = bytes.readUInt16BE(i + 7);
          break;
        }
        i += length + 2;
      }
      const filename = /filename="([^"]+)"/.exec(body.subarray(headerAt, dataAt).toString())?.[1] ?? '';
      observed.sentFile = { name: filename, bytes: bytes.length, width, height };
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ reference: 'KD-AB12-CD34' }) });
    });

    await page.getByRole('button', { name: 'Doar', exact: true }).click();
    await expect(page.getByText(/Sem ligação/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
    await page.waitForTimeout(300);
    expect(attempts, 'não repete o POST automaticamente').toBe(1);
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('KD-AB12-CD34')).toBeVisible();
    expect(attempts, 'reenvia apenas após ação explícita').toBe(2);
    expect(observed.sentFile?.name).toBe('prova-grande.jpg');
    expect(observed.sentFile?.bytes).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(Math.max(observed.sentFile?.width ?? Infinity, observed.sentFile?.height ?? Infinity)).toBeLessThanOrEqual(1600);
    expect(Math.min(observed.sentFile?.width ?? 0, observed.sentFile?.height ?? 0)).toBeGreaterThanOrEqual(900);
  });

  test('o texto de privacidade é visível no mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await semEscolha(page);
    await page.goto('/doar');
    await irParaEnvio(page);
    // Era `display: none` abaixo de 899 px: doar sem se identificar é uma
    // promessa que o telemóvel também tem de ler.
    await expect(page.getByText('Podes doar sem dizer quem és')).toBeVisible();
  });

  test('a política abre noutra janela e anuncia isso', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/doar');
    await irParaEnvio(page);
    const policy = page.getByRole('link', { name: /Política de Privacidade.*abre noutra janela/ });
    await expect(policy).toHaveAttribute('target', '_blank');
    await expect(policy).toHaveAttribute('rel', 'noopener');
    const popupReady = page.waitForEvent('popup');
    await policy.click();
    const popup = await popupReady;
    await expect(popup).toHaveURL(/\/privacidade$/);
    await expect(page).toHaveURL(/\/doar$/);
    await expect(page.locator('.dn-files__item')).toHaveCount(1);
  });

  test('320×568: o primeiro ecrã é utilizável', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await semEscolha(page);
    await page.goto('/doar');
    await expect(page.getByRole('heading', { name: /Cada prova antiga/ })).toBeVisible();
    await expect(page.getByText('Toca para escolher fotos ou PDF')).toBeVisible();
    await botaoAcimaDoBanner(page, 'Continuar');
    const transborda = await page.evaluate(() => {
      const main = document.querySelector('.dn-main');
      return main ? main.scrollWidth > main.clientWidth + 1 : false;
    });
    expect(transborda, 'scroll horizontal a 320×568').toBe(false);
  });
});

/** Setas e movimento reduzido na landing (#513): as setas mantêm o passo nativo e,
 *  com movimento reduzido, a página não salta. A apresentação com scroll (1200 ecrãs)
 *  saiu com a migração para o design system; estes dois critérios continuam a valer. */
test.describe('setas e movimento da landing (#513)', () => {
  test('as setas mantêm o passo nativo', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
    await page.goto('/');
    await page.evaluate(() => window.scrollTo(0, 0));
    const antes = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(400);
    const delta = (await page.evaluate(() => window.scrollY)) - antes;
    expect(delta, 'a seta desce').toBeGreaterThan(0);
    // O passo nativo anda cerca de uma linha; o sequestro andava meio ecrã.
    expect(delta, 'passo nativo, não meio ecrã').toBeLessThan(200);
  });

  test.describe('movimento reduzido', () => {
    // `reducedMotion` não existe em `test.use` neste Playwright: vai por `contextOptions`.
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('sem salto de layout e com os passos à vista', async ({ page }) => {
      await page.addInitScript(() => {
        (window as unknown as { __cls?: number }).__cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const e = entry as unknown as { hadRecentInput?: boolean; value?: number };
            if (!e.hadRecentInput) (window as unknown as { __cls?: number }).__cls! += e.value ?? 0;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1000);
      await expect(page.locator('#como-funciona').getByRole('heading', { name: /Escolhes uma prova/ })).toBeVisible();
      // A troca de webfont (`font-display: swap`, decisão de produto) mexe ~0.1.
      const cls = await page.evaluate(() => (window as unknown as { __cls?: number }).__cls ?? 0);
      expect(cls, 'sem salto de layout').toBeLessThan(0.15);
    });
  });
});

/** O CTA de registo da landing (#512): antes o 1.º ecrã só tinha "Entrar" e o
 *  "Criar conta de aluno" morava ~18 ecrãs abaixo, com a barra de scroll escondida. */
test.describe('CTA de registo da landing (#512)', () => {
  const FRASE = 'O Kixi põe no teu telemóvel';

  async function semEscolha(page: Page) {
    await page.addInitScript(() => localStorage.removeItem('kixi-consent'));
  }

  /** O clique no CTA sai da landing para /aluno: um array em memória morria com
   *  a página, por isso o stub manda cada chamada `gtag` por sendBeacon para
   *  uma rota que o teste intercepta. */
  async function apanharCta(page: Page) {
    const eventos: unknown[][] = [];
    await page.route('**/__cta-teste', async (route) => {
      // Com consentimento também passam page_view e o `set` do contexto: contam só os cliques nos CTA.
      const args = route.request().postDataJSON() as unknown[];
      if (args[0] === 'event' && args[1] === 'cta_clique') eventos.push(args);
      await route.fulfill({ status: 200, body: 'ok' });
    });
    await page.addInitScript(() => {
      (window as unknown as { gtag?: unknown }).gtag = (...args: unknown[]) => {
        void navigator.sendBeacon('/__cta-teste', JSON.stringify(args));
      };
    });
    return eventos;
  }

  test('telemóvel 360x640: Criar conta e Entrar visíveis sem scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await semEscolha(page);
    await page.goto('/');
    const cabecalho = page.locator('header.site-header');
    const criar = cabecalho.getByRole('link', { name: 'Criar conta' });
    await expect(criar).toBeInViewport();
    await expect(criar).toHaveAttribute('href', '/aluno/cadastro');
    await expect(cabecalho.getByRole('link', { name: 'Entrar' })).toBeInViewport();
  });

  test('portátil 1366x768: registo, âncoras e herói com valor e saída', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await semEscolha(page);
    await page.goto('/');
    const cabecalho = page.locator('header.site-header');
    await expect(cabecalho.getByRole('link', { name: 'Criar conta' })).toBeInViewport();
    const solucao = cabecalho.getByRole('link', { name: 'Como funciona' });
    await expect(solucao).toBeVisible();
    await expect(solucao).toHaveAttribute('href', '#como-funciona');
    await expect(page.getByRole('heading', { name: /Treina com as provas reais da tua escola/ })).toBeVisible();
    await expect(page.getByText(FRASE)).toBeVisible();
    // O registo também está no herói, no primeiro ecrã, e não só no cabeçalho.
    await expect(page.locator('.hero').getByRole('link', { name: 'Criar conta de aluno' })).toBeInViewport();
  });

  test.describe('movimento reduzido', () => {
    // `reducedMotion` não existe em `test.use` neste Playwright: vai por `contextOptions`.
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('herói com valor e registo, sem animação', async ({ page }) => {
      await semEscolha(page);
      await page.goto('/');
      await expect(page.getByRole('heading', { name: /Treina com as provas reais da tua escola/ })).toBeVisible();
      await expect(page.getByText(FRASE)).toBeVisible();
      await expect(page.locator('.hero').getByRole('link', { name: 'Criar conta de aluno' })).toBeVisible();
    });
  });

  test('o clique regista a origem: header, hero e chamada final', async ({ page }) => {
    // Só se mede com consentimento (#517): sem escolha, `track` devolve `denied`.
    await page.addInitScript(() => localStorage.setItem('kixi-consent', 'all'));
    const eventos = await apanharCta(page);
    await page.goto('/');

    await page.locator('header.site-header').getByRole('link', { name: 'Criar conta' }).click();
    await expect.poll(() => eventos.length, 'clique no header').toBe(1);
    expect(eventos[0]).toEqual(['event', 'cta_clique', { origem: 'header', page_location: `${new URL(page.url()).origin}/`, page_referrer: '' }]);
    await page.goBack();

    await page.locator('.hero').getByRole('link', { name: 'Criar conta de aluno' }).click();
    await expect.poll(() => eventos.length, 'clique no herói').toBe(2);
    expect(eventos[1]).toEqual(['event', 'cta_clique', { origem: 'hero', page_location: `${new URL(page.url()).origin}/`, page_referrer: '' }]);
    await page.goBack();

    const final = page.locator('#comecar').getByRole('link', { name: 'Criar conta de aluno' });
    await final.scrollIntoViewIfNeeded();
    await final.click();
    await expect.poll(() => eventos.length, 'clique na chamada final').toBe(3);
    expect(eventos[2]).toEqual(['event', 'cta_clique', { origem: 'outro', page_location: `${new URL(page.url()).origin}/`, page_referrer: '' }]);
  });
});

/** A secção para escolas (#945): apresentação comercial sem acesso ao gestor e sem preços inventados. */
test.describe('secção para escolas da landing (#945)', () => {
  test('pedir proposta, planos sem valores e nenhuma ligação ao gestor', async ({ page }) => {
    await page.goto('/');
    const escolas = page.locator('#escolas');
    await expect(escolas.getByRole('heading', { name: 'Para professores e escolas', level: 2 })).toBeVisible();
    const proposta = escolas.getByRole('link', { name: 'Pedir proposta' }).first();
    await expect(proposta).toHaveAttribute('href', /^(\/contact|mailto:)/);
    const tabela = escolas.getByRole('table', { name: /Escola e Rede de escolas/ });
    await expect(tabela).toBeVisible();
    await expect(tabela.getByRole('cell', { name: 'Sob proposta' })).toHaveCount(2);
    expect(await tabela.innerText(), 'sem valores em moeda').not.toMatch(/\d\s*(Kz|AOA|\$|\u20ac)|\b(Kz|AOA)\s*\d/i);
    const hrefs = await page.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
    expect(hrefs.filter((h) => /manager|gestor/i.test(h)), 'a landing não liga ao gestor').toEqual([]);
    await expect(page.locator('main, footer').getByText(/gestor/i)).toHaveCount(0);
  });

  test('os números chegam com o valor final no HTML, sem JS, e a página não tem preços', async ({ request }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('0 a 20');
    expect(html).toContain('trimestres por ano letivo');
    expect(html).not.toMatch(/\b\d[\d .]*\s?(Kz|AOA)\b/);
  });

  test('em 375 px não há scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const folga = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(folga).toBeLessThanOrEqual(0);
  });
});

/** Animações de scroll (#945): o conteúdo existe sempre no estado final. Sem JS e com movimento reduzido
 *  nada fica escondido; com movimento, não há salto de layout e tudo acende quando chega ao ecrã. */
test.describe('animações de scroll da landing (#945)', () => {
  const SELETORES = ['.porque__item', '.frase', '.estacao__txt', '.estacao__frag', '.cena', '.planos__tabela tbody tr', '.final h2', '.contexto'];

  test.describe('sem JS', () => {
    test.use({ javaScriptEnabled: false });
    test('todo o conteúdo está visível, com os números no valor final', async ({ page }) => {
      await page.goto('/');
      for (const sel of SELETORES) {
        const todos = await page.locator(sel).all();
        expect(todos.length, sel).toBeGreaterThan(0);
        for (const el of todos) {
          await expect(el, sel).toBeVisible();
          await expect(el, sel).toHaveCSS('opacity', '1');
        }
      }
      await expect(page.locator('.contexto')).toContainText('0 a 20');
      await expect(page.locator('#porque')).toContainText('49');
      await expect(page.locator('#porque').getByRole('link', { name: /Anuário Estatístico da Educação 2022\/2023/ })).toBeVisible();
      await expect(page.locator('.percurso__line')).toBeVisible();
    });
  });

  test.describe('movimento reduzido', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });
    test('nada fica escondido nem se mexe ao descer a página', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
      });
      for (const sel of SELETORES) {
        for (const el of await page.locator(sel).all()) await expect(el, sel).toHaveCSS('opacity', '1');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  });

  test('com movimento: sem salto de layout, números no valor final e frases acesas', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __cls?: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const e = entry as unknown as { hadRecentInput?: boolean; value?: number };
          if (!e.hadRecentInput) (window as unknown as { __cls?: number }).__cls! += e.value ?? 0;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 300) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); }
    });
    await page.locator('.contexto').scrollIntoViewIfNeeded();
    await expect(page.locator('.contexto')).toContainText('0 a 20', { timeout: 5000 });
    await page.locator('.frase').first().scrollIntoViewIfNeeded();
    await page.locator('.frase').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(page.locator('.frase').first()).toHaveCSS('opacity', '1', { timeout: 5000 });
    expect(await page.evaluate(() => (window as unknown as { __cls?: number }).__cls ?? 0), 'sem salto de layout').toBeLessThan(0.02);
  });
});

/** Landing sem derreter o telemóvel (#514): o h1 vem no HTML e o scroll não deixa
 *  tarefas longas no fio principal, mesmo com o CPU lento. */
test.describe('landing sem derreter (#514)', () => {
  test('o h1 vem no HTML inicial, sem JS', async ({ request }) => {
    const res = await request.get('/');
    expect(res.ok()).toBeTruthy();
    const html = await res.text();
    expect(html).toContain('id="hero-title"');
    expect(html).toContain('Treina com as provas reais da tua escola');
  });

  test('scroll de uma ponta à outra sem tarefas longas em CPU fraca', async ({ page, context }) => {
    // Moto G4 aproximado: CPU 4× mais lenta. Aproximação ao INP p75 < 200 ms —
    // o p75 real é dado de campo; aqui trava-se o mecanismo (fio principal livre).
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    // Só a partir daqui: o que o carregamento (compiles, fontes) pesou antes
    // não é scroll e não entra na conta.
    const medida = await page.evaluate(() => new Promise<{ gaps: number[]; longas: number[] }>((done) => {
      const gaps: number[] = [];
      const longas: number[] = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) longas.push((e as PerformanceEntry & { duration: number }).duration);
      }).observe({ type: 'longtask' });
      const ts: number[] = [];
      const t0 = performance.now();
      const tick = (t: number) => {
        if (ts.length) gaps.push(t - ts[ts.length - 1]);
        ts.push(t);
        if (t - t0 < 8000) requestAnimationFrame(tick);
        else done({ gaps, longas });
      };
      requestAnimationFrame(tick);
      let i = 0;
      const passo = () => {
        if (i++ < 40) {
          window.scrollBy(0, window.innerHeight / 4);
          setTimeout(passo, 100);
        }
      };
      passo();
    }));
    const ordenados = [...medida.gaps].sort((a, b) => a - b);
    const p75 = ordenados[Math.floor(ordenados.length * 0.75)] ?? 0;
    expect(ordenados.length, 'houve frames com scroll').toBeGreaterThan(40);
    expect(Math.round(p75), 'p75 do intervalo entre frames').toBeLessThan(200);
    const maxima = medida.longas.length ? Math.max(...medida.longas) : 0;
    expect(Math.round(maxima), 'tarefa mais longa no scroll').toBeLessThan(200);
  });
});

/** As perguntas frequentes (#963): antes só estavam no `llms.txt`, e o contacto mandava lá as pessoas. */
test.describe('perguntas frequentes (#963)', () => {
  test('a /faq mostra as perguntas por público e o JSON-LD diz o mesmo que a página', async ({ page }) => {
    await page.goto('/faq');
    await expect(page.getByRole('heading', { level: 1, name: 'Perguntas frequentes' })).toBeVisible();
    for (const grupo of ['Professores', 'Alunos', 'Escolas', 'Todos']) {
      await expect(page.getByRole('heading', { level: 2, name: grupo, exact: true })).toBeVisible();
    }
    const perguntas = await page.locator('main h3').allTextContents();
    expect(perguntas.length, 'perguntas na página').toBeGreaterThanOrEqual(6);

    // O FAQPage só é honesto se as perguntas estiverem visíveis: as do JSON-LD são as do ecrã.
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}') as {
      '@graph': { '@type': string; '@id': string; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] }[];
    };
    const faq = ld['@graph'].find((n) => n['@type'] === 'FAQPage');
    expect(faq, 'o FAQPage').toBeTruthy();
    expect(faq!['@id']).toMatch(/\/faq#perguntas$/);
    expect(faq!.mainEntity!.map((q) => q.name)).toEqual(perguntas);
    const respostas = await page.locator('main h3 + p').allTextContents();
    expect(faq!.mainEntity!.map((q) => q.acceptedAnswer.text)).toEqual(respostas);
  });

  test('o rodapé leva à /faq, e o contacto indica-a em vez do llms.txt', async ({ page }) => {
    await page.goto('/contact');
    const texto = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    expect(texto).toMatch(/perguntas frequentes estão em \S+\/faq/);
    expect(texto).not.toContain('llms.txt');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Perguntas frequentes' }).click();
    await expect(page).toHaveURL(/\/faq$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Perguntas frequentes' })).toBeVisible();
  });

  test('as frases quebradas no texto não se partem no ecrã (/contact e /about)', async ({ page }) => {
    await page.goto('/contact');
    // Uma linha de continuação de um item de lista é a mesma frase, não um parágrafo dentro do item.
    await expect(page.locator('main li p')).toHaveCount(0);
    await expect(page.locator('main li').filter({ hasText: 'Quero doar uma prova' })).toContainText(/enunciado antigo\./);
    await page.goto('/about');
    // Num parágrafo de várias linhas, as linhas juntam-se com um espaço: «ITEL para alunos», e não «ITELpara».
    const sobre = await page.locator('main').innerText();
    expect(sobre).not.toContain('ITELpara');
    expect(sobre).toContain('ITEL para alunos');
  });

  test('no telemóvel cabe sem deslocação horizontal e sem violações graves de acessibilidade', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/faq');
    await expect(page.getByRole('heading', { level: 1, name: 'Perguntas frequentes' })).toBeVisible();
    const transborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(transborda, 'scroll horizontal na /faq').toBe(false);
    expect(await graves(page)).toEqual([]);
  });

  test('em Markdown, no sitemap e no llms.txt a /faq existe', async ({ request }) => {
    const md = await request.get('/faq', { headers: { Accept: 'text/markdown' } });
    expect(md.ok()).toBeTruthy();
    expect(md.headers()['content-type'] ?? '').toContain('text/markdown');
    const corpo = await md.text();
    expect(corpo).toContain('# Perguntas frequentes');
    expect(corpo).toContain('## Professores');
    expect(corpo).not.toContain('<html');
    expect(await (await request.get('/sitemap.xml')).text()).toMatch(/<loc>[^<]*\/faq<\/loc>/);
    expect(await (await request.get('/llms.txt')).text()).toMatch(/\/faq/);
  });
});

/** Cache da landing (#522): HTML público com s-maxage, Markdown e raiz sem cache
 *  partilhada. Tudo por `request`, sem browser: são cabeçalhos, não pixels. */
test.describe('cache da landing (#522)', () => {
  test('HTML público sai com s-maxage e stale-while-revalidate', async ({ request }) => {
    for (const rota of ['/doar', '/privacidade', '/cookies', '/about', '/contact', '/faq']) {
      const r = await request.get(rota, { headers: { Accept: 'text/html' } });
      expect(r.ok(), rota).toBeTruthy();
      const cc = r.headers()['cache-control'] ?? '';
      expect(cc, `${rota} s-maxage`).toContain('s-maxage');
      expect(cc, `${rota} swr`).toContain('stale-while-revalidate');
      expect(cc, `${rota} sem no-store`).not.toContain('no-store');
    }
  });

  test('Accept markdown recebe Markdown, nunca HTML em cache', async ({ request }) => {
    const r = await request.get('/doar', { headers: { Accept: 'text/markdown' } });
    expect(r.ok()).toBeTruthy();
    expect(r.headers()['content-type'] ?? '').toContain('text/markdown');
    // Servido no URL da página: uma cache por URL não o distingue do HTML,
    // por isso não se guarda em lado nenhum.
    expect(r.headers()['cache-control'] ?? '').toContain('no-store');
    expect(await r.text()).not.toContain('<html');
  });

  test('a rota Markdown direta também não se guarda', async ({ request }) => {
    const r = await request.get('/api/markdown/doar', { headers: { Accept: 'text/markdown' } });
    expect(r.ok()).toBeTruthy();
    expect(r.headers()['content-type'] ?? '').toContain('text/markdown');
    expect(r.headers()['cache-control'] ?? '').toContain('no-store');
  });

  test('a raiz sem sessão não vai para cache partilhada', async ({ request }) => {
    // Varia com o cookie (redirecionamento por sessão) e o `Vary` que o diria não
    // sobrevive à renderização do Next: na dúvida, não se partilha. O 307 com
    // sessão continua com no-store no código, mas precisa de APP_ORIGIN, que o
    // CI não define — por isso aqui trava-se o resguardo, não o desvio.
    const r = await request.get('/', { headers: { Accept: 'text/html' } });
    expect(r.ok()).toBeTruthy();
    expect(r.headers()['cache-control'] ?? '').toContain('no-store');
  });
});

/** Moderação com diálogo e nota a sério (#525): antes o painel nascia depois de
 *  toda a lista, fora do ecrã e sem foco, a nota "pedida" era opcional e o alvo
 *  não tinha ligação. Agora é diálogo modal com foco na nota, nota obrigatória
 *  para ocultar/suspender e alvo com saída. Nada aqui decide de verdade: abrir,
 *  validar e fechar não mutam nada, por isso os testes não se estragam entre si. */
test.describe('moderação com diálogo, nota e auditoria (#525)', () => {
  test('clicar numa decisão abre diálogo modal com foco na nota', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    await page.getByRole('button', { name: /^Ocultar/ }).first().click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await expect(page.getByLabel('Nota da decisão')).toBeFocused();
    expect(await graves(page), 'diálogo da decisão').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
  });

  test('ocultar não confirma sem nota de pelo menos 10 caracteres', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    await page.getByRole('button', { name: /^Ocultar/ }).first().click();
    const confirmar = page.getByRole('button', { name: /^Confirmar/ });
    await expect(confirmar).toBeDisabled();
    await expect(page.getByText(/pelo menos 10 caracteres/)).toBeVisible();
    await page.getByLabel('Nota da decisão').fill('curta');
    await expect(confirmar).toBeDisabled();
    await page.getByLabel('Nota da decisão').fill('fotografia com insultos repetidos');
    await expect(confirmar).toBeEnabled();
    await page.keyboard.press('Escape');
  });

  test('Esc fecha e devolve o foco ao botão que abriu', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    const botao = page.getByRole('button', { name: /^Ocultar/ }).first();
    await botao.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(botao).toBeFocused();
  });

  test('o cartão do alvo liga por id (escola ou conta)', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    // Escola: estrutura direta por id.
    const escola = page.getByRole('link', { name: 'Ver escola' }).first();
    await expect(escola).toHaveAttribute('href', /\/institutions\/\d+\/structure$/);
    // Pessoa: registo da conta por id — o nome da denúncia vive no registo da
    // pessoa, e na lista só há o username (homónimos incluídos), por isso o
    // `?q=nome` não chegava lá.
    const conta = page.getByRole('link', { name: 'Ver conta' }).first();
    await expect(conta).toHaveAttribute('href', /\/accounts\/\d+\/edit$/);
    await conta.click();
    await expect(page).toHaveURL(/\/accounts\/\d+\/edit$/);
    await expect(page.getByLabel(/Utilizador/)).toBeVisible();
  });

  test('a auditoria é alcançável em 1 clique, no topo e no menu', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    await expect(page.getByRole('link', { name: 'Auditoria', exact: true })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Ver auditoria' }).click();
    await expect(page).toHaveURL(/\/moderacao\/auditoria$/);
    await expect(page.getByRole('heading', { name: 'Auditoria' })).toBeVisible();
  });

  test('publicações denunciadas: o admin oculta e repõe uma publicação (S2)', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    await page.getByRole('main').getByRole('link', { name: 'Publicações denunciadas' }).click();
    await expect(page).toHaveURL(/\/moderacao\/publicacoes$/);
    await expect(page.getByRole('heading', { name: 'Publicações denunciadas', level: 1 })).toBeVisible();
    const cartao = page.getByTestId('post-denunciado-12');
    await expect(cartao).toContainText('1 denúncia');
    await cartao.getByTestId('post-ocultar-12').click();
    const oculta = page.getByTestId('post-denunciado-12');
    await expect(oculta.getByTestId('post-repor-12')).toBeVisible();
    await oculta.getByTestId('post-repor-12').click();
    await expect(page.getByTestId('post-denunciado-12').getByTestId('post-ocultar-12')).toBeVisible();
  });

  test('decisão falhada mostra o erro dentro do diálogo', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/moderacao');
    await page.getByRole('button', { name: /^Ocultar/ }).first().click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await page.getByLabel('Nota da decisão').fill('fotografia com insultos repetidos');
    // Só os POST (a decisão) falham; o GET da navegação passa.
    await page.route('**/manager/moderacao', (rota) =>
      rota.request().method() === 'POST' ? rota.abort() : rota.continue(),
    );
    await dialogo.getByRole('button', { name: /^Confirmar/ }).click();
    // O erro aparece dentro do diálogo e ele continua aberto — antes ficava
    // escondido atrás do overlay, com a página em `aria-hidden`.
    await expect(dialogo.getByRole('alert')).toContainText(/failed to fetch|contactar o servidor/i);
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');
  });
});

/** Erros que pareciam "estado vazio" (#529): a falha do servidor pintava "Nenhum
 *  ano letivo", lista vazia ou esqueleto infinito, sem "Tentar de novo". Agora a
 *  falha mostra erro com retry; vazio é só quando a leitura correu bem. */
test.describe('estados de erro, esqueletos e fronteiras (#529)', () => {
  // Só os POST — que é por onde vão as server actions — falham; o GET da
  // navegação passa, para a página abrir e a falha ser da leitura, não da rota.
  async function avariarPOST(page: Page, padrao: string) {
    await page.route(padrao, (rota) =>
      rota.request().method() === 'POST' ? rota.abort() : rota.continue(),
    );
  }

  /** N respostas POST com sucesso ao padrão: prova que a leitura terminou mesmo,
   *  não só que o erro se apagou ao clicar (o `load` limpa o erro antes de a
   *  resposta chegar). Conta pedidos distintos (pelo objeto do pedido), por isso
   *  a mesma instância serve para totais sucessivos; o ouvinte vive até ao fim
   *  do teste. */
  function esperarPosts(page: Page, padrao: string) {
    const concluidos = new Set<object>();
    let acorda: (() => void) | null = null;
    page.on('response', (resposta) => {
      const pedido = resposta.request();
      if (pedido.method() === 'POST' && pedido.url().includes(padrao) && resposta.ok()) {
        concluidos.add(pedido);
        acorda?.();
      }
    });
    return {
      async total(n: number, limite = 30000) {
        const inicio = Date.now();
        while (concluidos.size < n) {
          if (Date.now() - inicio > limite) {
            throw new Error(`só ${concluidos.size} de ${n} respostas POST com sucesso em ${padrao}`);
          }
          await new Promise<void>((resolve) => {
            acorda = resolve;
            setTimeout(resolve, 200);
          });
        }
      },
    };
  }

  test('gestor: ano letivo falhado mostra erro com retry, não "criar primeiro"', async ({ page }) => {
    await gestorLogin(page);
    await avariarPOST(page, '**/manager/school-year');
    await page.goto('/manager/school-year');
    const tentar = page.getByRole('button', { name: 'Tentar novamente' });
    await expect(tentar).toBeVisible();
    // O defeito era este CTA: a falha pintava "lista vazia" com "criar primeiro".
    await expect(page.getByRole('link', { name: 'Criar primeiro ano letivo' })).toHaveCount(0);
    expect(await graves(page), 'school-year em erro').toEqual([]);
    // Com a rede de volta, o retry traz a lista (ou o vazio verdadeiro, sem erro):
    // espera-se a resposta, não só o sumiço do botão, e valida-se o recuperado.
    const conta = esperarPosts(page, '/manager/school-year');
    await page.unroute('**/manager/school-year');
    await tentar.click();
    await conta.total(1);
    await expect(
      page
        .getByText('Nenhum ano letivo registado ainda.')
        .or(page.locator('tbody a[href*="/school-year/"]'))
        .first(),
      'lista ou vazio legítimo',
    ).toBeVisible();
    // Segunda falha a seguir ao retry: o erro volta, para não testar só o caminho feliz.
    await avariarPOST(page, '**/manager/school-year');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
    const conta2 = esperarPosts(page, '/manager/school-year');
    await page.unroute('**/manager/school-year');
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await conta2.total(1);
    await expect(
      page
        .getByText('Nenhum ano letivo registado ainda.')
        .or(page.locator('tbody a[href*="/school-year/"]'))
        .first(),
      'lista ou vazio legítimo após a segunda falha',
    ).toBeVisible();
  });

  test('professor: listas e scope falhados mostram erro com retry', async ({ page }) => {
    await gestorLogin(page);
    await avariarPOST(page, '**/manager/professor');
    await page.goto('/manager/professor');
    const tabelas = page.getByRole('table');
    await expect(tabelas.nth(0).getByRole('alert')).toContainText('Não foi possível carregar as simulações');
    await expect(tabelas.nth(1).getByRole('alert')).toContainText('Não foi possível carregar os enunciados por rever');
    // O scope falha pela mesma rede: sem o `catch` no hook, este painel nunca
    // aparecia e as listas ficavam no esqueleto para sempre.
    const scope = page.getByRole('alert').filter({ hasText: 'Não foi possível determinar as suas turmas' });
    await expect(scope).toBeVisible();
    expect(await graves(page), 'professor em erro').toEqual([]);
    await page.unroute('**/manager/professor');
    // O retry do scope volta a pedir (a falha de rede não fica em cache)...
    const contaScope = esperarPosts(page, '/manager/professor');
    await scope.getByRole('button', { name: 'Tentar novamente' }).click();
    await contaScope.total(1);
    await expect(scope).toHaveCount(0);
    // ...e o das listas também (duas leituras, uma por tabela).
    const contaListas = esperarPosts(page, '/manager/professor');
    await tabelas.nth(0).getByRole('button', { name: 'Tentar novamente' }).click();
    await contaListas.total(2);
    await expect(tabelas.nth(0).getByRole('alert')).toHaveCount(0);
    await expect(tabelas.nth(1).getByRole('alert')).toHaveCount(0);
    // Recuperado a sério: cada tabela pinta linhas ou o vazio legítimo.
    await expect(tabelas.nth(0).locator('tbody tr').first(), 'tabela de simulações').toBeVisible();
    await expect(tabelas.nth(1).locator('tbody tr').first(), 'tabela por rever').toBeVisible();
  });

  test('gestor: enunciados falhados (lista e scope) mostram erro com retry', async ({ page }) => {
    await gestorLogin(page);
    await avariarPOST(page, '**/manager/statements');
    await page.goto('/manager/statements');
    // A falha da lista tem prioridade no painel e esconde a do scope: só há um
    // retry de cada vez. Primeiro sai o da lista (com resposta à espera)...
    const tentar = page.getByRole('button', { name: 'Tentar novamente' });
    await expect(tentar.first()).toBeVisible();
    expect(await graves(page), 'enunciados em erro').toEqual([]);
    const contaLista = esperarPosts(page, '/manager/statements');
    await page.unroute('**/manager/statements');
    await tentar.first().click();
    await contaLista.total(1);
    // ...depois aparece o do scope, que também sai com retry (e resposta).
    const scope = page.getByRole('alert').filter({ hasText: 'Não foi possível determinar as suas turmas' });
    await expect(scope).toBeVisible();
    const contaScope = esperarPosts(page, '/manager/statements');
    await scope.getByRole('button', { name: 'Tentar novamente' }).click();
    await contaScope.total(1);
    await expect(tentar).toHaveCount(0);
  });

  test('gestor: lista genérica falhada (simulações) mostra erro com retry', async ({ page }) => {
    await gestorLogin(page);
    await avariarPOST(page, '**/manager/simulations');
    await page.goto('/manager/simulations');
    const tentar = page.getByRole('button', { name: 'Tentar novamente' });
    await expect(tentar.first()).toBeVisible();
    const conta = esperarPosts(page, '/manager/simulations');
    await page.unroute('**/manager/simulations');
    // Primeiro a lista; o scope falhado aparece a seguir e sai com retry.
    await tentar.first().click();
    await conta.total(1);
    const scope = page.getByRole('alert').filter({ hasText: 'Não foi possível determinar as suas turmas' });
    await expect(scope).toBeVisible();
    await scope.getByRole('button', { name: 'Tentar novamente' }).click();
    await conta.total(2);
    await expect(tentar).toHaveCount(0);
    await expect(page.locator('tbody tr').first(), 'tabela recomposta').toBeVisible();
  });

  test('gestor: sala inexistente mostra erro com retry (sem fingir vazio)', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/exam-rooms/999999');
    const tentar = page.getByRole('button', { name: 'Tentar novamente' });
    await expect(tentar).toBeVisible();
    expect(await graves(page), 'sala em erro').toEqual([]);
    // O id continua a não existir: o retry volta a tentar e o erro mantém-se,
    // que é o honesto — nunca um ecrã vazio.
    await tentar.click();
    await expect(tentar).toBeVisible();
  });

  test('gestor: enunciado inexistente mostra erro com retry (sem fingir vazio)', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/statements/999999');
    const tentar = page.getByRole('button', { name: 'Tentar novamente' });
    await expect(tentar).toBeVisible();
    expect(await graves(page), 'enunciado em erro').toEqual([]);
    await tentar.click();
    await expect(tentar).toBeVisible();
  });

  test('landing: /nao-existe devolve 404 em PT, com marca e saída', async ({ page }) => {
    const resposta = await page.goto('/nao-existe');
    expect(resposta?.status(), 'estado do /nao-existe').toBe(404);
    await expect(page.getByRole('heading', { name: 'Esta página não existe' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir para o início' })).toBeVisible();
    // "Entrar" existe no cabeçalho, no corpo e no rodapé: o que conta é o do corpo.
    await expect(page.locator('#conteudo').getByRole('link', { name: 'Entrar' })).toBeVisible();
    expect(await graves(page), 'landing 404').toEqual([]);
  });

  test('aluno: 404 autenticado é vazio sem live region, com saída', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/rota-que-nao-existe');
    await expect(page.getByText('Esta página não existe')).toBeVisible();
    // Vazio não é acontecimento: o texto não vive dentro de status nem de alert.
    await expect(page.locator('[role="status"], [role="alert"]', { hasText: 'Esta página não existe' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Voltar ao início' })).toBeVisible();
    expect(await graves(page), 'aluno 404').toEqual([]);
  });
});

/** Listagens CRUD com estado no endereço (#526): antes a pesquisa casava com
 *  JSON de campos invisíveis, tudo se renderizava e editar voltava sem a vista.
 *  Agora `?q=&sort=&dir=&page=` guarda a vista; só o visível casa e só a página
 *  se renderiza. */
test.describe('listagens com pesquisa, ordenação e paginação (#526)', () => {
  test('recarregar mantém pesquisa, ordenação e página', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/simulations?q=sem-igual-xy9&sort=Aluno&dir=desc&page=3');
    await expect(page.getByLabel('Pesquisar')).toHaveValue('sem-igual-xy9');
    await expect(page.locator('th').first()).toHaveAttribute('aria-sort', 'descending');
    expect(page.url(), 'página no endereço').toContain('page=3');
    await expect(page.getByText('Nada corresponde à pesquisa.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Pesquisar')).toHaveValue('sem-igual-xy9');
    await expect(page.locator('th').first()).toHaveAttribute('aria-sort', 'descending');
    expect(page.url(), 'página após recarregar').toContain('page=3');
  });

  test('voltar do criar restaura a pesquisa', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/subjects/new?q=volta-aqui');
    // O voltar é o 2.º nível do breadcrumb, com o nome da lista.
    const voltar = page
      .getByRole('navigation', { name: 'Navegação estrutural' })
      .getByRole('link', { name: 'Disciplinas' });
    await expect(voltar).toHaveAttribute('href', /q=volta-aqui/);
    await voltar.click();
    await expect(page.getByLabel('Pesquisar')).toHaveValue('volta-aqui');
    expect(page.url(), 'pesquisa no endereço').toContain('q=volta-aqui');
  });

  test('só se renderiza a página e só a coluna ordenada anuncia', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/simulations?sort=Nota');
    await expect(page.locator('th[aria-sort="ascending"]')).toHaveCount(1);
    expect(await graves(page), 'simulações ordenadas').toEqual([]);
    // Janela de renderização: nunca mais linhas no DOM que as da página.
    expect(await page.locator('tbody tr').count(), 'linhas renderizadas').toBeLessThanOrEqual(25);
  });
});

/** O número de processo do aluno na escola (kixi#512): o administrador escreve-o na ligação aluno–escola, e as pautas
 *  do gestor e do aluno mostram-no; quem não tem número aparece sem ele, sem erro. */
test.describe('número de processo do aluno (#512)', () => {
  test('gestor: escreve o número na escola, vê o erro de formato e o número fica guardado', async ({ page }) => {
    const numero = `E2E-${Date.now().toString(36).toUpperCase()}`;
    await gestorLogin(page);
    await page.goto('/manager/institutions');
    await page.getByRole('row', { name: /ITEL/ }).first().getByRole('button', { name: 'Afiliações' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.getByRole('tab', { name: 'Alunos' }).click();

    // Só os alunos ligados à escola têm campo: o aluno semeado está ligado ao ITEL.
    const campo = dialogo.getByLabel(/Número de processo de/).first();
    await expect(campo).toBeVisible();

    // O que não se imprime numa pauta fica escrito por baixo, ligado ao campo, e nada vai ao servidor.
    await campo.fill('<script>');
    await campo.press('Enter');
    await expect(dialogo.getByRole('alert').filter({ hasText: 'Só letras' })).toBeVisible();
    await expect(campo).toHaveAttribute('aria-invalid', 'true');

    await campo.fill(numero);
    await campo.press('Enter');
    await expect(page.getByText('Número de processo guardado').first()).toBeVisible();
    expect(await graves(page), 'diálogo dos alunos').toEqual([]);

    // Fecha e volta a abrir: o número veio do servidor, não do estado do ecrã.
    await page.keyboard.press('Escape');
    await page.getByRole('row', { name: /ITEL/ }).first().getByRole('button', { name: 'Afiliações' }).click();
    await page.getByRole('dialog').getByRole('tab', { name: 'Alunos' }).click();
    await expect(page.getByRole('dialog').getByLabel(/Número de processo de/).first()).toHaveValue(numero);

    // Vazio apaga-o (e deixa a base como estava para a repetição do teste).
    await page.getByRole('dialog').getByLabel(/Número de processo de/).first().fill('');
    await page.getByRole('dialog').getByLabel(/Número de processo de/).first().press('Enter');
    await expect(page.getByText('Número de processo removido').first()).toBeVisible();
  });

  test('gestor: a pauta mostra o número de quem o tem e «sem número» a quem não tem', async ({ page }) => {
    await gestorLogin(page);
    await page.goto('/manager/pautas');
    await page.getByRole('button', { name: /Redes/ }).first().click();
    const tabela = page.getByRole('table', { name: /Pauta de/ });
    await expect(tabela.getByRole('columnheader', { name: 'Processo' })).toBeVisible();
    await expect(tabela.getByRole('cell', { name: 'P-2026/0042' })).toBeVisible();
    await expect(tabela.getByLabel('sem número').first()).toBeVisible();
    expect(await graves(page), 'pauta do gestor').toEqual([]);
  });

  test('aluno: as suas pautas mostram o seu número de processo', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/pautas');
    await expect(page.getByTestId('pautas-processo')).toContainText('Nº de processo');
    await expect(page.getByTestId('pautas-processo')).toContainText(/P-\d{4}\/\d{4}/);
    expect(await graves(page), 'pautas do aluno').toEqual([]);
  });
});

test.describe('avisos dentro das notificações (#935)', () => {
  test('os avisos são um separador das notificações e /avisos redireciona para lá', async ({ page }) => {
    await alunoLogin(page);
    await page.goto('/aluno/avisos');
    await expect(page).toHaveURL(/\/aluno\/notificacoes\?aba=avisos/);
    await expect(page.getByRole('heading', { name: 'Notificações', level: 1 })).toBeVisible();
    await expect(page.getByRole('tab', { name: /^Avisos/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('aviso').first()).toBeVisible();
    // Os avisos não se repetem como linhas da atividade.
    await page.getByRole('tab', { name: /^Atividade/ }).click();
    await expect(page).not.toHaveURL(/aba=avisos/);
    await expect(page.getByRole('link', { name: /^Aviso de / })).toHaveCount(0);
  });
});
