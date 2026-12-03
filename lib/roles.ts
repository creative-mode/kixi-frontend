// ⚠️ Espelho de student/lib/roles.ts (apps Next separadas, sem import partilhado).
// Se alterares a regra de papéis aqui, altera lá também.
export const ROLES = ['ADMIN', 'TEACHER', 'COORDINATOR', 'STUDENT'] as const;

export type Role = (typeof ROLES)[number];

export function normalizeRoles(value: unknown): Role[] {
  if (!Array.isArray(value)) return [];
  return value.filter((role): role is Role => typeof role === 'string' && ROLES.includes(role as Role));
}

export function hasRole(roles: readonly Role[], role: Role): boolean {
  return roles.includes(role);
}

export function canAccessManager(roles: readonly Role[]): boolean {
  return hasRole(roles, 'ADMIN') || hasRole(roles, 'TEACHER') || hasRole(roles, 'COORDINATOR');
}

/** O coordenador (sem ADMIN nem TEACHER) só abre o plano, as pautas e as tarefas de homologação da sua instituição (kixi#513, #772). */
export function isCoordinatorOnly(roles: readonly Role[]): boolean {
  return hasRole(roles, 'COORDINATOR') && !hasRole(roles, 'ADMIN') && !hasRole(roles, 'TEACHER');
}

export function coordinatorMayOpen(pathname: string): boolean {
  // As tarefas: a homologação das mini-pautas e da pauta é do coordenador (kixi-frontend#772); só vê as que lhe estão atribuídas.
  return pathname === '/planos' || pathname === '/pautas' || pathname === '/materiais' || pathname === '/notas' || pathname === '/avisos' || pathname === '/coordenacao' || pathname.startsWith('/coordenacao/') || pathname === '/tarefas' || /^\/tarefas\/\d+$/.test(pathname);
}

/** `coordenacao` é do coordenador (a sua instituição) e do ADMIN (todas), como o `CoordinationController` do backend (#759). */
export function mayOpenCoordination(roles: readonly Role[]): boolean {
  return hasRole(roles, 'ADMIN') || isCoordinatorOnly(roles);
}

/** O menu dá «Salas da instituição» só ao coordenador; o ADMIN e o professor usam «Salas de prova» (#759). */
export function seesInstitutionRooms(roles: readonly Role[]): boolean {
  return isCoordinatorOnly(roles);
}

export function isStudentOnly(roles: readonly Role[]): boolean {
  return roles.length === 1 && hasRole(roles, 'STUDENT');
}

// ── só do gestor (não tem espelho no aluno) ─────────────────────────────────

const MANAGER_ROLE_LABEL: Record<'ADMIN' | 'COORDINATOR' | 'TEACHER', string> = { ADMIN: 'Admin', COORDINATOR: 'Coordenador', TEACHER: 'Professor' };

/**
 * O papel que a barra lateral mostra, tirado dos papéis da sessão (JWT): o mais forte primeiro (ADMIN, coordenador, professor),
 * e os restantes de gestão como `others`. A ordem dos papéis no token não conta (o coordenador chegou com STUDENT à frente) e um
 * papel desconhecido nunca vira «Admin». `null` quando não há nenhum papel de gestão.
 */
export function managerRoleLabels(roles: readonly string[] | null | undefined): { title: string; others: string[] } | null {
  const have = (['ADMIN', 'COORDINATOR', 'TEACHER'] as const).filter((r) => roles?.includes(r));
  if (have.length === 0) return null;
  return { title: MANAGER_ROLE_LABEL[have[0]], others: have.slice(1).map((r) => MANAGER_ROLE_LABEL[r]) };
}

/** Rotas de administração: um professor que lá chegue vê a 403 com o motivo. */
const ADMIN_ONLY_ROUTES = [
  '/school-year',
  '/terms',
  '/subjects',
  '/courses',
  '/institutions',
  '/teachers',
  '/teaching-assignments',
  '/enrollments',
  '/roles',
  '/accounts',
  '/users',
  '/sessions',
  '/donations',
  '/verification',
];

const isUnder = (pathname: string, route: string) => pathname === route || pathname.startsWith(`${route}/`);

/**
 * As rotas do gestor que um professor (sem ADMIN) pode abrir.
 *
 * As listas abrem-se sem subrotas: `/classes/new`, as edições e as lixeiras são
 * gestão, e sem esta distinção o professor abria o formulário e só descobria o
 * bloqueio ao gravar. Os enunciados abrem também o import e a revisão de um
 * enunciado, porque a #22 é o professor a fotografar, rever e publicar a sua
 * prova; a escrita continua limitada no backend às turmas e disciplinas que ele dá.
 */
export function teacherMayOpen(pathname: string): boolean {
  return (
    pathname === '/professor' ||
    pathname === '/professor/tutor' ||
    pathname === '/desempenho' ||
    isUnder(pathname, '/exam-builder') ||
    pathname === '/exam-rooms' ||
    pathname === '/exam-rooms/new' ||
    /^\/exam-rooms\/\d+$/.test(pathname) ||
    pathname === '/statements' ||
    pathname === '/statements/import' ||
    /^\/statements\/\d+$/.test(pathname) ||
    pathname === '/simulations' ||
    pathname === '/classes' ||
    pathname === '/tarefas' ||
    pathname === '/avisos' ||
    pathname === '/pautas' ||
    pathname === '/materiais' ||
    pathname === '/notas' ||
    pathname === '/planos' ||
    pathname === '/moderacao/publicacoes' ||
    /^\/tarefas\/\d+$/.test(pathname)
  );
}

/** O que fazer com um professor (sem ADMIN) que pede `pathname` no gestor. */
export function teacherRoute(pathname: string): 'allow' | 'forbidden' | 'home' {
  if (ADMIN_ONLY_ROUTES.some((route) => isUnder(pathname, route))) return 'forbidden';
  return teacherMayOpen(pathname) ? 'allow' : 'home';
}

/** Estrutura académica: só o ADMIN a altera (o backend responde 403 ao professor), por isso o gestor não lhe mostra botões de escrita. */
const STRUCTURE_ENTITIES = ['school-years', 'terms', 'subjects', 'courses', 'classes', 'institutions', 'teaching-assignments'];
export const isStructureEntity = (key: string) => STRUCTURE_ENTITIES.includes(key);
