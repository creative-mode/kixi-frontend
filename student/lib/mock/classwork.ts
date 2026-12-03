/**
 * Materiais e notas do aluno no mock: deterministas, derivados da conta e das disciplinas semeadas. Puro, para se testar
 * sem arrancar o mock. O ficheiro é sempre o mesmo PDF de demonstração (ver app/(app)/materiais/ficheiro).
 */
export interface MockClasswork {
  materials: Record<string, unknown>[];
  grades: Record<string, unknown>[];
}

const day = (n: number) => new Date(Date.UTC(2026, 2, 20) - n * 86_400_000).toISOString();

export function ownClasswork(input: { accountId: number; subjects: { id: number; name: string }[]; enrolled: boolean }): MockClasswork {
  if (!input.enrolled || input.subjects.length === 0) return { materials: [], grades: [] };
  const [a, b, c] = [input.subjects[0], input.subjects[1] ?? input.subjects[0], input.subjects[2] ?? input.subjects[0]];
  return {
    materials: [
      { id: 1, classId: 1, subjectId: a.id, subjectName: a.name, title: 'Resumo do capítulo 3', note: 'Lê até à próxima aula e anota as dúvidas.', authorName: 'Helena Costa', createdAt: day(1),
        links: [{ url: 'https://pt.khanacademy.org/', label: 'Vídeo de apoio' }], files: [{ id: 11, name: 'resumo-capitulo-3.pdf', mimeType: 'application/pdf', size: 482_000 }] },
      { id: 2, classId: 1, subjectId: a.id, subjectName: a.name, title: 'Exercícios de revisão', note: null, authorName: 'Helena Costa', createdAt: day(6), links: [],
        files: [{ id: 12, name: 'exercicios.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 91_000 }, { id: 13, name: 'notas.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 24_500 }] },
      { id: 3, classId: 1, subjectId: b.id, subjectName: b.name, title: 'Para ti: reforço da matéria', note: 'Só tu recebeste este material. Fala comigo se precisares.', authorName: 'Carlos Mendes', createdAt: day(3), links: [], files: [] },
      { id: 4, classId: 1, subjectId: c.id, subjectName: c.name, title: 'Apresentação da aula', note: null, authorName: 'Rui Tavares', createdAt: day(9), links: [{ url: 'https://exemplo.ao/slides', label: null }], files: [] },
    ],
    grades: [
      { id: 1, subjectId: a.id, subjectName: a.name, title: 'Teste 1', kind: 'TESTE', score: 15 - (input.accountId % 4), maxScore: 20, weight: 40, percent: (15 - (input.accountId % 4)) * 5, gradeComment: null, assessmentComment: null, teacherName: 'Helena Costa', gradedAt: day(2) },
      { id: 2, subjectId: a.id, subjectName: a.name, title: 'Trabalho de pesquisa', kind: 'TRABALHO', score: 7.5, maxScore: 10, weight: null, percent: 75, gradeComment: 'Boa estrutura, falta bibliografia.', assessmentComment: null, teacherName: 'Helena Costa', gradedAt: day(7) },
      { id: 3, subjectId: b.id, subjectName: b.name, title: 'Participação', kind: 'PARTICIPACAO', score: 4, maxScore: 10, weight: null, percent: 40, gradeComment: null, assessmentComment: null, teacherName: 'Carlos Mendes', gradedAt: day(4) },
    ],
  };
}
