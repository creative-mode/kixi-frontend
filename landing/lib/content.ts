/** Landing copy, taken from the Kixi concept document (@creativemode, 2026). */

/** O app do aluno vive no mesmo endereço, em /aluno (gateway). NEXT_PUBLIC_APP_URL só é preciso se estiver noutro domínio. */
const APP = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
export const LOGIN_URL = `${APP}/aluno/entrar`;
export const SIGNUP_URL = `${APP}/aluno/cadastro`;
/** O gestor (professores e escolas) vive em /manager, atrás do mesmo gateway. */
export const MANAGER_URL = '/manager/login';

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
  { href: '#solucao', label: 'Como funciona' },
  { href: '#para-quem', label: 'Para quem' },
  // #762: doar deixa de viver só no rodapé. No telemóvel a navegação está escondida,
  // e é o CTA do herói que cumpre o mesmo papel sem espremer o cabeçalho.
  { href: '/doar', label: 'Doar um enunciado' },
] as const;

/** Herói: a promessa, presa ao que o Kixi faz — as provas reais da tua escola. */
export const HERO_TITLE = 'Estuda a prova que vai mesmo sair.';
export const HERO_SUB = 'O Kixi junta as provas reais da tua escola, simulações com o tempo da prova e um tutor que explica cada questão.';

/** Do papel à simulação: o percurso de um enunciado no Kixi, em três passos. */
export const FLOW = [
  { id: 'foto', head: 'Fotografa o enunciado.', line: 'Uma foto ou um PDF da prova chega. O Kixi lê as questões, as opções e as cotações.' },
  { id: 'simulacao', head: 'Faz a simulação com o tempo da prova.', line: 'A nota sai no fim, corrigida pela IA, com as regras que o professor definiu.' },
  { id: 'tutor', head: 'Aprende com cada erro.', line: 'O tutor explica a questão, sugere outra parecida e mostra-te o que ainda tens de rever.' },
] as const;

export const MODULES = [
  { n: 'I', title: 'OCR', headline: 'Fotografa a prova. O Kixi lê-a.', text: 'Converte fotos ou PDF em texto editável e estruturado. Identifica o cabeçalho, separa as perguntas das opções e reconhece as pontuações, sem erros de transcrição.' },
  { n: 'II', title: 'Gestão pedagógica', headline: 'Salas de prova em tempo real.', text: 'O professor carrega o enunciado e a chave (P1, Exame…), liga-o a escola, ano letivo, classe e disciplina e cria salas de prova. As notas saem em decimais, com feedback instantâneo.' },
  { n: 'III', title: 'Social learning', headline: 'Estudar deixa de ser solitário.', text: 'O teu feed mostra o que é da tua escola e do teu currículo. Simulas, estudas com a IA e comparas resoluções e desempenho com alunos de outras instituições.' },
  { n: 'IV', title: 'Tutor de IA', headline: 'Um tutor que conhece cada questão.', text: 'Trabalha só com os conteúdos oficiais da plataforma. Analisa uma questão, sugere exercícios parecidos e tira dúvidas sobre conceitos complexos.' },
  { n: 'V', title: 'Dashboard', headline: 'O centro de comando.', text: 'Visão 360º e controlo em tempo real para professores, alunos e instituições: tempo de entrega, desempenho individual e da turma.' },
] as const;

export const AUDIENCES = [
  { id: 'alunos', title: 'Alunos', line: 'Estuda o que a tua escola já perguntou.', items: ['Simulações das provas reais, com o tempo da prova e a nota no fim.', 'Um tutor que explica cada questão e te sugere outra parecida.', 'O feed «Para ti», a tua turma e as pautas num só sítio.'] },
  { id: 'professores', title: 'Professores', line: 'Menos tempo a corrigir, mais a ensinar.', items: ['Cria a prova à mão ou a partir de uma foto.', 'Abre uma sala de prova: a IA corrige e tu revês antes de fechar a nota.', 'Vê o desempenho da turma e o que ficou por aprender.'] },
  { id: 'instituicoes', title: 'Escolas', line: 'A camada pedagógica, ao lado do que a escola já usa.', items: ['Turmas, trimestres e pautas organizados por ano letivo.', 'Materiais e avisos da escola, à mão de quem estuda.', 'Não substitui o sistema de gestão: junta-se a ele.'] },
] as const;

export const FAQ = [
  { group: 'Professores', q: 'Como funciona o carregamento de provas e enunciados?', a: 'Carregas o enunciado e a chave (P1, Exame, etc.) diretamente no sistema. A IA processa esses parâmetros para criares salas virtuais, aplicares provas em tempo real e obteres a correção e o lançamento de notas em frações de segundo.' },
  { group: 'Professores', q: 'Posso monitorizar o desempenho da minha turma?', a: 'Sim. O Kixi dá métricas precisas sobre o tempo de entrega e o desempenho individual e coletivo, para identificares lacunas de aprendizagem antes mesmo da próxima aula.' },
  { group: 'Alunos', q: 'Como é que o Kixi me ajuda a preparar um exame específico?', a: 'No teu feed tens as provas carregadas pelos teus professores e, no repositório, os enunciados dos anos anteriores filtrados por tipo de prova e ano letivo. Fazes simulações reais com os parâmetros definidos por eles e usas o assistente de IA para estudar os pontos onde tiveste dificuldade.' },
  { group: 'Alunos', q: 'Posso interagir com alunos de outras escolas?', a: 'Sim. Vês como alunos de outras instituições resolveram a mesma prova, comparas desempenhos e trocas conhecimento, numa rede de estudo nacional e internacional.' },
  { group: 'Instituições', q: 'O Kixi substitui o sistema de gestão escolar?', a: 'Não, complementa-o. O foco é a camada pedagógica e de avaliação. A rapidez das notas e o feedback direcionado reduzem a burocracia e aceleram o ciclo de aprendizagem.' },
  { group: 'Instituições', q: 'Como é garantida a integridade das provas?', a: 'O sistema é blindado por regras definidas pelo professor, como o tempo de entrega e parâmetros específicos, para que a tecnologia avalie o conhecimento real de forma justa e transparente.' },
] as const;
