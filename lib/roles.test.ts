// Testes das rotas do professor no gestor:  node --test lib/roles.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { coordinatorMayOpen, isCoordinatorOnly, mayOpenCoordination, normalizeRoles, canAccessManager, seesInstitutionRooms, teacherRoute, managerRoleLabels } from './roles.ts';

test('o professor abre o seu início, o exam-builder, as listas e o fluxo do enunciado', () => {
  for (const p of [
    '/professor',
    '/professor/tutor',
    '/exam-rooms',
    '/exam-rooms/new',
    '/exam-rooms/12',
    '/tarefas',
    '/pautas',
    '/materiais',
    '/notas',
    '/planos',
    '/tarefas/2251799813726180',
    '/desempenho',
    '/exam-builder',
    '/exam-builder/x',
    '/statements',
    '/statements/import',
    '/statements/42',
    '/simulations',
    '/classes',
    '/avisos',
  ]) {
    assert.equal(teacherRoute(p), 'allow', p);
  }
});

test('a gestão dá 403, para ele saber porque não entra', () => {
  for (const p of ['/accounts', '/accounts/1/edit', '/roles', '/institutions', '/teachers', '/teaching-assignments', '/school-year/new', '/donations', '/donations/3', '/donations/3/files/1', '/verification']) {
    assert.equal(teacherRoute(p), 'forbidden', p);
  }
});

test('lixeiras, formulários e o resto voltam ao início dele', () => {
  for (const p of [
    '/',
    '/statements/trash',
    '/statements/42/x',
    '/statements-x',
    '/simulations/trash',
    '/classes/new',
    '/classes/3/edit',
    '/simulation-answers',
    '/simulation-answers/9/edit',
    '/exam-builderx',
    '/assign',
    '/assignment-settings',
    '/professorx',
    '/professor/tutor/1',
    '/exam-rooms/12/edit',
    '/desempenho/1',
  ]) {
    assert.equal(teacherRoute(p), 'home', p);
  }
});

test('isStructureEntity: a estrutura académica é só do ADMIN', async () => {
  const { isStructureEntity } = await import('./roles.ts');
  for (const k of ['classes', 'courses', 'subjects', 'school-years', 'terms', 'institutions']) assert.equal(isStructureEntity(k), true, k);
  for (const k of ['statements', 'simulations', 'accounts']) assert.equal(isStructureEntity(k), false, k);
});

test('o professor não abre uma tarefa que não é um número (a chave do Camunda)', () => {
  for (const p of ['/tarefas/abc', '/tarefas/12/outra', '/tarefas/']) assert.notEqual(teacherRoute(p), 'allow', p);
  for (const p of ['/pautas/1', '/pautas/PT-1/editar']) assert.notEqual(teacherRoute(p), 'allow', p);
});

test('o coordenador entra no gestor e só abre o plano e as pautas', () => {
  const roles = normalizeRoles(['COORDINATOR']);
  assert.deepEqual(roles, ['COORDINATOR']);
  assert.equal(canAccessManager(roles), true);
  assert.equal(isCoordinatorOnly(roles), true);
  assert.equal(isCoordinatorOnly(normalizeRoles(['COORDINATOR', 'TEACHER'])), false);
  assert.equal(isCoordinatorOnly(normalizeRoles(['ADMIN', 'COORDINATOR'])), false);
  assert.equal(coordinatorMayOpen('/planos'), true);
  assert.equal(coordinatorMayOpen('/avisos'), true);
  assert.equal(coordinatorMayOpen('/avisos/novo'), false);
  assert.equal(coordinatorMayOpen('/tarefas'), true);
  assert.equal(coordinatorMayOpen('/tarefas/2251799813687487'), true);
  assert.equal(coordinatorMayOpen('/tarefas/abc'), false);
  assert.equal(coordinatorMayOpen('/pautas'), true);
  assert.equal(coordinatorMayOpen('/materiais'), true);
  assert.equal(coordinatorMayOpen('/notas'), true);
  assert.equal(coordinatorMayOpen('/coordenacao'), true);
  assert.equal(coordinatorMayOpen('/coordenacao/12'), true);
  assert.equal(coordinatorMayOpen('/exam-rooms'), false);
  assert.equal(coordinatorMayOpen('/accounts'), false);
});

test('a coordenação é do coordenador e do ADMIN, mas o menu só a mostra ao coordenador', () => {
  const admin = normalizeRoles(['ADMIN']);
  const coordinator = normalizeRoles(['COORDINATOR']);
  const teacher = normalizeRoles(['TEACHER']);

  assert.equal(mayOpenCoordination(admin), true);
  assert.equal(mayOpenCoordination(coordinator), true);
  assert.equal(mayOpenCoordination(teacher), false);

  assert.equal(seesInstitutionRooms(admin), false);
  assert.equal(seesInstitutionRooms(coordinator), true);
  assert.equal(seesInstitutionRooms(teacher), false);
});

test('a barra lateral mostra o papel real do gestor, venham os papéis pela ordem que vierem', () => {
  // O coordenador do 1C vinha com STUDENT à frente e a barra dizia «Admin / student».
  assert.deepEqual(managerRoleLabels(['STUDENT', 'COORDINATOR']), { title: 'Coordenador', others: [] });
  assert.deepEqual(managerRoleLabels(['COORDINATOR']), { title: 'Coordenador', others: [] });
  assert.deepEqual(managerRoleLabels(['TEACHER']), { title: 'Professor', others: [] });
  assert.deepEqual(managerRoleLabels(['ADMIN']), { title: 'Admin', others: [] });
  assert.deepEqual(managerRoleLabels(['TEACHER', 'ADMIN', 'STUDENT']), { title: 'Admin', others: ['Professor'] });
  assert.deepEqual(managerRoleLabels(['COORDINATOR', 'TEACHER']), { title: 'Coordenador', others: ['Professor'] });
});

test('sem papel de gestão não se inventa um: nem «Admin» por omissão', () => {
  assert.equal(managerRoleLabels(['STUDENT']), null);
  assert.equal(managerRoleLabels([]), null);
  assert.equal(managerRoleLabels(['ROLE_X']), null);
  assert.equal(managerRoleLabels(undefined), null);
});
