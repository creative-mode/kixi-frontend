import 'server-only';

import { apiGet, type Result } from './api';
import { parseMaterials, type MyMaterial } from './classwork-rules';

/** Os materiais que o professor deu à turma do aluno ou só a ele. O backend filtra pela conta da sessão. */
export async function getMyMaterials(): Promise<Result<MyMaterial[]>> {
  const result = await apiGet<unknown>('/me/classwork/materials');
  if (!result.ok) return result;
  try {
    return { ...result, data: parseMaterials(result.data) };
  } catch {
    return { ok: false, status: 502, message: 'Não foi possível ler os materiais. Tenta mais tarde.' };
  }
}
