import { translateError } from './exam-rules.ts';
import { translateRoomError } from './exam-room-rules.ts';

/** Frases em português para os estados HTTP que o backend devolve.
 *  O texto do servidor (`detail`) está em inglês e é técnico: serve para registos, não para o aluno. */
export function messageForStatus(status: number): string {
  if (status === 401) return 'A sessão expirou. Entra novamente.';
  if (status === 403) return 'Não tens permissão para fazer isto.';
  if (status === 404) return 'Não encontrámos o que procuravas. Pode já não estar disponível.';
  if (status === 408) return 'O servidor demorou a responder. Tenta de novo.';
  if (status === 409) return 'Isto já existe ou foi alterado entretanto. Atualiza a página e tenta de novo.';
  if (status === 400 || status === 422) return 'Há dados que não estão certos. Verifica e tenta de novo.';
  if (status === 413) return 'O ficheiro é grande demais.';
  if (status === 429) return 'Foram feitos pedidos a mais. Espera um momento e tenta de novo.';
  if (status >= 500) return 'O servidor teve um problema. Tenta de novo daqui a pouco.';
  return 'Não foi possível concluir. Tenta de novo.';
}

/** O 409 de um pedido de amizade a quem já é amigo: o ecrã actualiza-se para mostrar a amizade. */
export const ALREADY_FRIENDS = 'Já são amigos.';

/** O 403 de um enunciado usado numa prova que ainda não terminou. */
export const EMBARGO = 'Ainda não está disponível: este enunciado faz parte de uma prova que ainda não terminou. Abre quando a prova terminar.';

/** Os textos do feed, das amizades e das contas que o backend devolve em inglês (S9): têm frase própria, que diz a causa. */
const FEED: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Class not found, or you do not belong to it/i, () => 'Essa turma não existe ou não é a tua.'],
  [/^Class not found/i, () => 'A turma não existe ou foi removida.'],
  [/^Content must have at least (\d+) characters/i, (m) => `Escreve pelo menos ${m[1]} caracteres.`],
  [/^Content must have (\d+) to (\d+) characters/i, (m) => `O texto tem de ter entre ${m[1]} e ${m[2]} caracteres.`],
  [/^Account is inactive/i, () => 'Esta conta está desativada. Fala com a tua escola para a reativar.'],
  [/^Too many feed requests/i, () => 'Pediste o feed vezes de mais. Espera um momento e tenta de novo.'],
  [/^Post not found/i, () => 'A publicação já não existe.'],
  [/^Comment not found/i, () => 'O comentário já não existe.'],
  [/^You have already reported this post/i, () => 'Já denunciaste esta publicação.'],
  [/^You cannot follow yourself/i, () => 'Não podes enviar um pedido de amizade a ti próprio.'],
  // Amizades e bloqueio (kixi#656): o 409 diz a causa; o 404 de quem me bloqueou não revela o bloqueio.
  [/^Já são amigos/i, () => ALREADY_FRIENDS],
  [/^Bloqueaste esta pessoa/i, () => 'Bloqueaste esta pessoa. Desbloqueia-a (em Definições, «Pessoas bloqueadas») antes de enviar um pedido de amizade.'],
  [/^Pessoa não encontrada/i, () => 'Não foi possível concluir. Esta pessoa já não está disponível.'],
  [/^You cannot block yourself/i, () => 'Não podes bloquear-te a ti.'],
  [/^Could not update the block state/i, () => 'O bloqueio mudou entretanto. Atualiza a página e tenta de novo.'],
  // Anexos das publicações (kixi#678): o tipo recusado diz a causa, para o aluno saber o que enviar em vez.
  [/^Files with macros/i, () => 'Ficheiros com macros não são aceites. Guarda o documento sem macros.'],
  [/contains a program or a script/i, () => 'O zip tem um programa ou um script lá dentro, e isso não se pode partilhar.'],
  [/^The PDF carries script/i, () => 'O PDF tem script ou ficheiros embutidos. Envia fotos das páginas ou um PDF simples.'],
  [/^This file type is not accepted|^Only MP4, MOV and WebM|^The file is empty or too small|^The zip /i, () => 'Este tipo de ficheiro não é aceite. Envia uma imagem, um vídeo (MP4, MOV ou WebM), um PDF, um documento Office ou OpenDocument, um zip, um txt ou um csv.'],
  [/^The file is larger than (\d+) MB/i, (m) => `O ficheiro tem de ter no máximo ${m[1]} MB.`],
  [/^Publish or remove the files you already sent/i, () => 'Tens ficheiros enviados à espera. Publica ou retira alguns antes de enviar mais.'],
  [/^An attachment was not found|^An attachment was already used/i, () => 'Um dos anexos já não está disponível. Retira-o e envia o ficheiro outra vez.'],
  [/^A post has at most \d+ (attachments|images|links)/i, () => 'Passaste o limite de anexos de uma publicação.'],
  [/^A link must/i, () => 'Um dos links não é válido. Usa um endereço http:// ou https:// de um site público.'],
  // Enunciado de uma prova por terminar (kixi#659): as perguntas e opções, e a simulação ou o treino que as usam, abrem no fim.
  [/prova que ainda não terminou/i, () => EMBARGO],
];

export function translateFeedError(serverText: string): string {
  for (const [re, to] of FEED) {
    const m = serverText.match(re);
    if (m) return to(m);
  }
  return serverText;
}

/** A frase para o aluno. Os textos do servidor que já conhecemos têm tradução própria (exam-rules,
 *  exam-room-rules) porque dizem a causa exacta ("a prova já foi entregue"); tudo o resto cai na
 *  frase genérica do estado, nunca no texto em inglês. */
export function friendlyMessage(status: number, serverText: string): string {
  const exam = translateError(serverText);
  if (exam !== serverText) return exam;
  const room = translateRoomError(serverText);
  if (room !== serverText) return room;
  const feed = translateFeedError(serverText);
  if (feed !== serverText) return feed;
  return messageForStatus(status);
}

/** Só faz sentido tentar de novo quando a falha pode passar sozinha. */
export function isRetryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
