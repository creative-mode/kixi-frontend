/** Landing copy, taken from the Kixi concept document (@creativemode, 2026). */

/** O app do aluno vive no mesmo endereço, em /aluno (gateway). NEXT_PUBLIC_APP_URL só é preciso se estiver noutro domínio. */
const APP = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
export const LOGIN_URL = `${APP}/aluno/entrar`;
export const SIGNUP_URL = `${APP}/aluno/cadastro`;

/** Endereço público da landing, para o canonical, o Open Graph e o sitemap. Entra no build (ARG do Dockerfile); vazio cai no de produção. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://kixi.creativemode.ao').replace(/\/$/, '');

/** Só aparece no rodapé quando está definido: não inventamos um endereço de contacto. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '';

/**
 * Morada postal e telefone, para o `Organization` que os agentes usam para responder a
 * perguntas de contacto (#218).
 *
 * <p>Saem do build e não estão no código porque são dados de uma entidade real: quem os
 * escrever aqui é que os declara. Sem eles o JSON-LD vai sem `address` e sem telefone —
 * meio contacto é pior do que nenhum, porque parece verificado quando não está.</p>
 */
export const CONTACT_POSTAL_ADDRESS = {
  street: process.env.NEXT_PUBLIC_CONTACT_STREET ?? '',
  locality: process.env.NEXT_PUBLIC_CONTACT_LOCALITY ?? '',
  postalCode: process.env.NEXT_PUBLIC_CONTACT_POSTAL_CODE ?? '',
  addressCountry: process.env.NEXT_PUBLIC_CONTACT_COUNTRY ?? 'AO',
} as const;

export const CONTACT_PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE ?? '';

/**
 * As páginas de confiança (#218).
 *
 * <p>Entram no rodapé de todas as páginas, e não só no `sitemap.xml`: uma página que
 * ninguém consegue encontrar a partir da navegação é uma página que ninguém lê. São
 * as duas que faltavam para um agente poder verificar quem está por trás da
 * plataforma antes de a recomendar a uma escola — a privacidade e os cookies já têm
 * página e ligação no rodapé desde o #300, e não são repetidas aqui.</p> */
export const TRUST_LINKS = [
  { href: '/about', label: 'Sobre' },
  { href: '/contact', label: 'Contacto' },
] as const;

export const NAV = [
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#alunos', label: 'Para alunos' },
  { href: '#escolas', label: 'Para escolas' },
] as const;

/** Herói: o que o Kixi é e para quem, numa frase. */
export const HERO_TITLE = 'Treina com as provas reais da tua escola.';
export const HERO_SUB = 'O Kixi é a plataforma de simulações de prova, correção com explicação e salas de prova para alunos, professores e escolas de Angola.';

/** Como funciona, para o aluno, em três passos. */
export const FLOW = [
  { id: 'escolher', head: 'Escolhe uma prova', line: 'Vês as provas da tua escola e do teu ano e abres a que queres treinar.' },
  { id: 'simulacao', head: 'Faz a simulação', line: 'Respondes com o tempo da prova. No fim recebes a nota e a explicação de cada questão.' },
  { id: 'rever', head: 'Revê o que falhaste', line: 'Percebes onde erraste e voltas a treinar o que ainda não dominas.' },
] as const;

export const MODULES = [
  { n: 'I', title: 'OCR', headline: 'Fotografa a prova. O Kixi lê-a.', text: 'Converte fotos ou PDF em texto editável e estruturado. Identifica o cabeçalho, separa as perguntas das opções e reconhece as pontuações, sem erros de transcrição.' },
  { n: 'II', title: 'Gestão pedagógica', headline: 'Salas de prova em tempo real.', text: 'O professor carrega o enunciado e a chave (P1, Exame…), liga-o a escola, ano letivo, classe e disciplina e cria salas de prova. As notas saem em decimais, com feedback instantâneo.' },
  { n: 'III', title: 'Social learning', headline: 'Estudar deixa de ser solitário.', text: 'O teu feed mostra o que é da tua escola e do teu currículo. Simulas, estudas com a IA e comparas resoluções e desempenho com alunos de outras instituições.' },
  { n: 'IV', title: 'Tutor de IA', headline: 'Um tutor que conhece cada questão.', text: 'Trabalha só com os conteúdos oficiais da plataforma. Analisa uma questão, sugere exercícios parecidos e tira dúvidas sobre conceitos complexos.' },
  { n: 'V', title: 'Dashboard', headline: 'O centro de comando.', text: 'Visão 360º e controlo em tempo real para professores, alunos e instituições: tempo de entrega, desempenho individual e da turma.' },
] as const;

/** Quem lê e o que ganha. As listas aparecem tal e qual no ecrã e no JSON-LD; o detalhe das escolas está em `ESCOLAS_BLOCOS`. */
export const AUDIENCES = [
  { id: 'alunos', title: 'Alunos', line: 'Treina com o que a tua escola já perguntou.', items: ['Simulações de provas reais da tua escola, com o tempo da prova.', 'Correção por IA, com explicação de cada resposta.', 'Sala de prova, quando o professor abre uma prova à turma.', 'A tua turma e o ranking, para veres como estás.'] },
  { id: 'escolas', title: 'Professores e escolas', line: 'A avaliação da escola num só sítio, com o professor a decidir a nota.', items: ['Provas e salas de prova', 'Correção com revisão do professor', 'Pautas e tarefas por trimestre', 'Turma, materiais e avisos'] },
] as const;

/** Para escolas: o que a escola ganha, em quatro blocos. Só afirma o que o produto faz hoje. */
export const ESCOLAS_BLOCOS = [
  { head: 'Provas e salas de prova', text: 'Cria enunciados à mão ou a partir de uma foto, com questões de escolha múltipla, verdadeiro ou falso e resposta aberta. Abre uma sala de prova para a turma, e os alunos simulam com os enunciados da própria escola.' },
  { head: 'Correção com revisão do professor', text: 'O motor SchoolOps corrige as respostas e o professor revê antes de fechar a nota. A correção das respostas abertas deixa de ser trabalho de fim de semana.' },
  { head: 'Pautas e tarefas por trimestre', text: 'O plano do trimestre de cada turma e disciplina gera a pauta, com as componentes P1, P2, MAC e MD. As tarefas que pedem o professor, como validar uma pauta ou corrigir uma resposta aberta, chegam-lhe organizadas.' },
  { head: 'Turma, materiais e avisos', text: 'Turmas por ano letivo, materiais e avisos da escola à mão dos alunos, e relatórios de desempenho individual e da turma.' },
] as const;

/** Números que se confirmam no produto: trimestres semeados, componentes da pauta, tipos de questão, escala de notas e perfis. */
export const ESCOLAS_NUMEROS = [
  { valor: '3', rotulo: 'trimestres por ano letivo' },
  { valor: '4', rotulo: 'componentes na pauta: P1, P2, MAC e MD' },
  { valor: '3', rotulo: 'tipos de questão: escolha múltipla, verdadeiro ou falso e resposta aberta' },
  { valor: '0 a 20', rotulo: 'escala das notas' },
  { valor: '3', rotulo: 'perfis: administrador, professor e aluno' },
] as const;

/** Planos: estrutura sem valores. Não há preços oficiais no projeto, por isso o preço é «sob proposta». */
export const PLANOS = [
  { id: 'escola', nome: 'Escola', para: 'Uma instituição', inclui: [true, true, true, false] },
  { id: 'rede', nome: 'Rede de escolas', para: 'Duas ou mais instituições', inclui: [true, true, true, true] },
] as const;
export const PLANOS_LINHAS = [
  'Provas, salas de prova e correção com revisão do professor',
  'Pautas e planos por trimestre',
  'Turma, materiais, avisos e relatórios',
  'Condições combinadas para o conjunto das escolas',
] as const;

/** Pedido de proposta: usa o contacto do site quando está definido; sem ele, a página de contacto. */
export const PROPOSTA_URL = CONTACT_EMAIL
  ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Proposta do Kixi para a nossa escola')}`
  : '/contact';

export const FAQ = [
  { group: 'Professores', q: 'Como funciona o carregamento de provas e enunciados?', a: 'Carregas o enunciado e a chave (P1, Exame, etc.) diretamente no sistema. A IA processa esses parâmetros para criares salas virtuais, aplicares provas em tempo real e obteres a correção e o lançamento de notas em frações de segundo.' },
  { group: 'Professores', q: 'Posso monitorizar o desempenho da minha turma?', a: 'Sim. O Kixi dá métricas precisas sobre o tempo de entrega e o desempenho individual e coletivo, para identificares lacunas de aprendizagem antes mesmo da próxima aula.' },
  { group: 'Alunos', q: 'Como é que o Kixi me ajuda a preparar um exame específico?', a: 'No teu feed tens as provas carregadas pelos teus professores e, no repositório, os enunciados dos anos anteriores filtrados por tipo de prova e ano letivo. Fazes simulações reais com os parâmetros definidos por eles e usas o assistente de IA para estudar os pontos onde tiveste dificuldade.' },
  { group: 'Alunos', q: 'Posso interagir com alunos de outras escolas?', a: 'Sim. Vês como alunos de outras instituições resolveram a mesma prova, comparas desempenhos e trocas conhecimento, numa rede de estudo nacional e internacional.' },
  { group: 'Instituições', q: 'O Kixi substitui o sistema de gestão escolar?', a: 'Não, complementa-o. O foco é a camada pedagógica e de avaliação. A rapidez das notas e o feedback direcionado reduzem a burocracia e aceleram o ciclo de aprendizagem.' },
  { group: 'Instituições', q: 'Como é garantida a integridade das provas?', a: 'O sistema é blindado por regras definidas pelo professor, como o tempo de entrega e parâmetros específicos, para que a tecnologia avalie o conhecimento real de forma justa e transparente.' },
] as const;
