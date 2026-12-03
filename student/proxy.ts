import { NextResponse, type NextRequest } from 'next/server';
import { verificarSessao } from '@/lib/jwt';
import { managerUrl as configuredManagerUrl, resolveOrigin } from '@/lib/origin';
import { studentNext } from '@/lib/safe-next';

/** Public: the entrance screens and the password-recovery instructions. Everything else needs a live session. */
const PUBLIC = ['/entrar', '/cadastro', '/recuperar'];
/** O manager vive no mesmo endereço, em /manager (fora do basePath deste app). */
/** Atrás do gateway/Docker o origin visto pelo Next é o interno: usa o endereço público
 *  (configuração primeiro, cabeçalhos do gateway como recurso).
 *
 *  Devolve null quando não há origem de confiança. Em produção `resolveOrigin` recusa sem
 *  `APP_ORIGIN`, por isso este null só acontece em desenvolvimento, onde o pedido é a
 *  única fonte disponível. */
function publicOrigin(req: NextRequest): string | null {
  return resolveOrigin(req.headers, req.nextUrl.protocol);
}

/**
 * Para onde vai quem é do gestor.
 *
 * Sem `APP_ORIGIN` e sem `NEXT_PUBLIC_MANAGER_URL` não há endereço de confiança para outra
 * app. O `nextUrl` deste proxy é relativo ao basePath, portanto `/manager` aqui daria
 * `/aluno/manager`, que é um 404 dentro do app do aluno — o gestor vive na raiz do gateway.
 * E reconstruir a URL a partir do host do pedido seria um open redirect. Fica então no
 * `/403`, que é um ecrã terminal, tal como o `guard.ts` faz depois do login.
 */
function gotoManager(req: NextRequest) {
  const configured = configuredManagerUrl();
  if (configured) return NextResponse.redirect(configured);
  const confiavel = publicOrigin(req);
  return confiavel
    ? NextResponse.redirect(new URL('/manager', confiavel).toString())
    : go(req, '/403?reason=manager');
}

/**
 * Redireciona dentro deste app (mantém o basePath /aluno). Aceita `?a=b` no path.
 *
 * A porta vai também: `url.host` muda o nome mas deixa a porta que o Next já tinha, que
 * por trás do gateway é a interna da app. Com `APP_ORIGIN=https://kixi.ao`, sem porta,
 * isso dava `https://kixi.ao:3003/...`. `URL.port` é uma string vazia quando a origem não
 * tem porta, e atribuí-la limpa a que lá estava.
 */
function go(req: NextRequest, destino: string) {
  const [caminho, pesquisa] = destino.split('?');
  const url = req.nextUrl.clone();
  const confiavel = publicOrigin(req);
  if (confiavel) {
    const alvo = new URL(confiavel);
    url.host = alvo.host;
    url.protocol = alvo.protocol;
    url.port = alvo.port;
  }
  url.pathname = caminho;
  url.search = pesquisa ?? '';
  return NextResponse.redirect(url);
}

/** Deixa seguir, mas deixa também o caminho público à vista de `guard.ts` (Server Components). */
function pass(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set('x-pathname', `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

/** Login com o destino original, para o aluno voltar à página que tentou abrir. */
function goLogin(req: NextRequest, reason: 'required' | 'session-expired') {
  const next = studentNext(`${req.nextUrl.pathname}${req.nextUrl.search}`);
  const query = new URLSearchParams({ reason });
  if (next) query.set('next', next);
  return go(req, `/entrar?${query.toString()}`);
}

async function roles(token?: string): Promise<string[] | null> {
  // A assinatura é verificada aqui: o cookie é de quem o escreve, e é este proxy que decide quem tem sessão.
  return (await verificarSessao(token))?.roles ?? null;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const r = await roles(req.cookies.get('auth_token')?.value);
  // A página 403 é uma tela estática do manual: segura de mostrar a qualquer
  // visitante (paridade com o manager, que também deixa abrir /403 sem sessão).
  if (pathname === '/403' || pathname.startsWith('/403/')) return pass(req);
  // O callback do SchoolOps vem de uma máquina, sem sessão: quem o autentica é a assinatura do evento, na própria rota.
  if (pathname === '/api/schoolops/eventos') return pass(req);
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'));

  if (isPublic) {
    // Quem tem sessão de gestor (o cookie é partilhado no mesmo endereço) continua a ver o formulário:
    // redirecioná-lo para o gestor impedia de entrar como aluno. Entrar substitui a sessão.
    if (r && !r.includes('ADMIN') && !r.includes('TEACHER')) return go(req, '/inicio');
    return pass(req);
  }
  if (!r) return goLogin(req, 'required');
  if (r.includes('ADMIN')) return gotoManager(req);
  return pass(req);
}

// `api/anexos` fica fora: o proxy copia o corpo do pedido (limite `proxyClientMaxBodySize`, 3 MB), e um vídeo tem até 20 MB. A rota
// verifica a sessão ela própria e o backend verifica o token outra vez.
export const config = { matcher: ['/((?!_next|favicon.ico|api/anexos|.*\\..*).*)'] };
