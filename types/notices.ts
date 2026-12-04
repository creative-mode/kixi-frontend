export type NoticeAudience = 'TEACHERS' | 'STUDENTS' | 'BOTH';
export type NoticePriority = 'NORMAL' | 'IMPORTANT';
export type TargetKind = 'CLASS' | 'COURSE' | 'GRADE';

export type NoticeTarget = { kind: TargetKind; refId: number };

/** O aviso visto por quem o gere: com os destinatários e quantos já leram. */
export type ManagedNotice = {
  id: number;
  institutionId: number;
  title: string;
  body: string;
  audience: NoticeAudience;
  priority: NoticePriority;
  expiresAt: string | null;
  linkUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  targets: NoticeTarget[];
  createdAt: string;
  updatedAt: string | null;
  expired: boolean;
  recipients: number;
  readers: number;
};

/** O aviso visto por quem o recebe (o professor). */
export type MyNotice = {
  id: number;
  institutionId: number;
  institutionName: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  priority: NoticePriority;
  expiresAt: string | null;
  linkUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  createdAt: string;
  read: boolean;
};

export type InstitutionRef = { id: number; name: string };
export type ClassOption = { id: number; code: string; grade: number | null; courseId: number | null; courseName: string | null; schoolYear: string | null };
export type NoticeOptions = { classes: ClassOption[]; courses: { id: number; name: string }[]; grades: number[] };

/** O que o formulário guarda; `expiresAt` é a data (AAAA-MM-DD) escolhida, o fim do dia vale como validade. */
export type NoticeDraft = {
  institutionId: number;
  title: string;
  body: string;
  audience: NoticeAudience;
  priority: NoticePriority;
  expiresOn: string;
  linkUrl: string;
  attachmentUrl: string;
  attachmentName: string;
  targets: NoticeTarget[];
};
