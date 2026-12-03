'use server';

import { call, fail, guard, message, ok, type Result } from '@/lib/crud/http';
import { MAX_FILE_BYTES, fileProblem } from '@/lib/classwork';
import type { Assessment, AssessmentPayload, Assignment, ClassStudent, Material, MaterialPayload } from '@/types/classwork';

const BASE = '/api/v1/classwork';
const id = (value: number) => Number(value);

async function read<T>(path: string): Promise<Result<T>> {
  return guard(async () => {
    const res = await call(`${BASE}${path}`);
    if (!res.ok) return fail(await message(res));
    return ok((await res.json()) as T);
  });
}

async function send<T>(method: 'POST' | 'PUT', path: string, body: object): Promise<Result<T>> {
  return guard(async () => {
    const res = await call(`${BASE}${path}`, { method, body: JSON.stringify(body) });
    if (!res.ok) return fail(await message(res));
    return ok((await res.json()) as T);
  });
}

/** As turmas e disciplinas que o utilizador pode trabalhar; o backend decide (professor: as suas atribuições). */
export async function listAssignments(): Promise<Result<Assignment[]>> {
  return read<Assignment[]>('/assignments');
}

export async function listClassStudents(assignmentId: number): Promise<Result<ClassStudent[]>> {
  return read<ClassStudent[]>(`/assignments/${id(assignmentId)}/students`);
}

export async function listMaterials(assignmentId: number): Promise<Result<Material[]>> {
  return read<Material[]>(`/materials?assignmentId=${id(assignmentId)}`);
}

export async function saveMaterial(materialId: number | null, payload: MaterialPayload): Promise<Result<Material>> {
  return send<Material>(materialId ? 'PUT' : 'POST', materialId ? `/materials/${id(materialId)}` : '/materials', payload);
}

export async function deleteMaterial(materialId: number): Promise<Result> {
  return guard(async () => {
    const res = await call(`${BASE}/materials/${id(materialId)}`, { method: 'DELETE' });
    return res.ok ? ok(undefined) : fail(await message(res));
  });
}

/** Um ficheiro de cada vez: o servidor decide o que ele é pelos bytes. Aqui só se poupa o envio do que já se vê que não serve. */
export async function uploadMaterialFile(form: FormData): Promise<Result<{ id: number; name: string; mimeType: string; size: number }>> {
  return guard(async () => {
    const file = form.get('file');
    if (!(file instanceof File)) return fail('Escolha um ficheiro.');
    const problem = fileProblem(file.name, file.size);
    if (problem) return fail(problem);
    if (file.size > MAX_FILE_BYTES) return fail('O ficheiro é grande demais.');
    const out = new FormData();
    out.append('file', file, file.name);
    const res = await call(`${BASE}/files`, { method: 'POST', body: out });
    if (!res.ok) return fail(await message(res));
    return ok((await res.json()) as { id: number; name: string; mimeType: string; size: number });
  });
}

export async function listAssessments(assignmentId: number): Promise<Result<Assessment[]>> {
  return read<Assessment[]>(`/assessments?assignmentId=${id(assignmentId)}`);
}

export async function getAssessment(assessmentId: number): Promise<Result<Assessment>> {
  return read<Assessment>(`/assessments/${id(assessmentId)}`);
}

export async function saveAssessment(assessmentId: number | null, payload: AssessmentPayload): Promise<Result<Assessment>> {
  return send<Assessment>(assessmentId ? 'PUT' : 'POST', assessmentId ? `/assessments/${id(assessmentId)}` : '/assessments', payload);
}

export async function deleteAssessment(assessmentId: number): Promise<Result> {
  return guard(async () => {
    const res = await call(`${BASE}/assessments/${id(assessmentId)}`, { method: 'DELETE' });
    return res.ok ? ok(undefined) : fail(await message(res));
  });
}
