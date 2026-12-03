/** Contrato dos materiais e das notas de turma (backend `/api/v1/classwork`). */

export type Audience = 'CLASS' | 'STUDENTS';
export type AssessmentKind = 'TESTE' | 'TRABALHO' | 'PARTICIPACAO' | 'OUTRO';

export interface Assignment {
  id: number;
  classId: number;
  className: string;
  courseName: string;
  subjectId: number;
  subjectName: string;
  schoolYearId: number;
  studentCount: number;
  /** O coordenador lê e não escreve. */
  canWrite: boolean;
}

export interface ClassStudent { accountId: number; name: string }
export interface LinkItem { url: string; label: string | null }
export interface FileItem { id: number; name: string; mimeType: string; size: number }

export interface Material {
  id: number;
  assignmentId: number;
  className: string;
  subjectName: string;
  audience: Audience;
  title: string;
  note: string | null;
  links: LinkItem[];
  files: FileItem[];
  recipients: ClassStudent[];
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialPayload {
  assignmentId: number;
  title: string;
  note: string | null;
  audience: Audience;
  studentIds: number[];
  links: LinkItem[];
  fileIds: number[];
}

export interface GradeEntry { accountId: number; score: number; comment: string | null }
export interface GradeRow { accountId: number; name: string; score: number; comment: string | null; gradedBy: string; updatedAt: string }

export interface Assessment {
  id: number;
  assignmentId: number;
  className: string;
  subjectName: string;
  audience: Audience;
  title: string;
  kind: AssessmentKind;
  maxScore: number;
  weight: number | null;
  comment: string | null;
  gradedCount: number;
  studentCount: number;
  averagePercent: number | null;
  grades: GradeRow[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentPayload {
  assignmentId: number;
  title: string;
  kind: AssessmentKind;
  maxScore: number;
  weight: number | null;
  comment: string | null;
  audience: Audience;
  sameScore: number | null;
  grades: GradeEntry[];
  removeAccountIds: number[];
}
