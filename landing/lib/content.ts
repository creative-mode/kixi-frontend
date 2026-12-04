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
export const HERO_SUB = 'O Kixi é a plataforma onde treinas com as provas da tua escola, recebes a correção com explicação e fazes a prova na sala, enquanto a escola acompanha a turma.';

/** O percurso do aluno, do enunciado à nota, em quatro cenas. */
export const FLOW = [
  { id: 'escolher', head: 'Escolhes uma prova', line: 'As provas da tua escola e do teu ano, num só sítio.' },
  { id: 'simulacao', head: 'Fazes a simulação', line: 'Com o tempo da prova, como se estivesses na sala.' },
  { id: 'correcao', head: 'Recebes a correção', line: 'Cada resposta vem com a explicação do que acertaste e do que falhaste.' },
  { id: 'nota', head: 'Vês a tua nota', line: 'De 0 a 20, e o que ainda tens de rever antes da prova a sério.' },
] as const;

export const MODULES = [
  { n: 'I', title: 'Provas da escola', headline: 'Fotografa a prova e o Kixi lê-a.', text: 'Transforma uma foto ou um PDF da prova num enunciado que se pode editar, com as perguntas, as opções e as cotações separadas.' },
  { n: 'II', title: 'Salas de prova', headline: 'A prova na sala, com a turma.', text: 'O professor carrega o enunciado e as respostas certas, liga-o à escola, ao ano letivo, à classe e à disciplina e abre a sala de prova. As notas saem de 0 a 20, com explicação.' },
  { n: 'III', title: 'Estudar em turma', headline: 'Estudar deixa de ser solitário.', text: 'O teu feed mostra o que é da tua escola e do teu ano. Fazes simulações, estudas e comparas as tuas resoluções e o teu desempenho com alunos de outras escolas.' },
  { n: 'IV', title: 'Explicação de cada questão', headline: 'Percebes porque erraste.', text: 'Cada resposta vem com a explicação, o Kixi sugere perguntas parecidas e tira dúvidas sobre os conteúdos da plataforma.' },
  { n: 'V', title: 'Acompanhar a turma', headline: 'O professor e a escola veem como a turma vai.', text: 'Relatórios com o tempo de entrega e o desempenho de cada aluno e da turma, para o professor e para a escola.' },
] as const;

/** Quem lê e o que ganha. As listas aparecem tal e qual no ecrã e no JSON-LD; o detalhe das escolas está em `ESCOLAS_BLOCOS`. */
export const AUDIENCES = [
  { id: 'alunos', title: 'Alunos', line: 'Treina com o que a tua escola já perguntou.', items: ['Provas reais da tua escola, com o tempo da prova.', 'Correção com a explicação de cada resposta.', 'Sala de prova, quando o professor abre a prova à turma.', 'A tua turma e o ranking, para veres como estás.'] },
  { id: 'escolas', title: 'Professores e escolas', line: 'Prepara as provas, corrige e fecha a pauta de cada trimestre, com o professor a decidir a nota.', items: ['Provas da escola', 'Sala de prova e correção', 'Pauta do trimestre', 'Avisos e materiais'] },
] as const;

/** Para escolas: o que a escola ganha, em quatro cenas. Só afirma o que o produto faz hoje. */
export const ESCOLAS_BLOCOS = [
  { head: 'Provas da escola', text: 'Cria o enunciado no ecrã ou fotografa a prova em papel. Podes pôr perguntas de escolha múltipla, de verdadeiro ou falso e de resposta aberta.' },
  { head: 'Sala de prova e correção', text: 'Abres a prova à turma e os alunos respondem no telemóvel ou no computador. A correção é automática, com explicação, e o professor revê antes de fechar a nota.' },
  { head: 'Pauta do trimestre', text: 'Cada turma e disciplina tem o plano do trimestre, e a pauta fecha-se sem folhas de cálculo. O que pede o professor, como validar a pauta ou rever uma resposta aberta, chega-lhe organizado.' },
  { head: 'Avisos e materiais', text: 'Os materiais e os avisos da escola chegam aos alunos, e os relatórios mostram como vão cada aluno e a turma.' },
] as const;

/** Números que se confirmam no produto: trimestres semeados no backend, tipos de pergunta e escala das notas. */
export const ESCOLAS_NUMEROS = {
  trimestres: 3,
  tiposDePergunta: 3,
  notaMaxima: 20,
} as const;

/** Planos: estrutura sem valores. Não há preços oficiais no projeto, por isso o preço é «sob proposta». */
export const PLANOS = [
  { id: 'escola', nome: 'Escola', para: 'Uma instituição', inclui: [true, true, true, true, false] },
  { id: 'rede', nome: 'Rede de escolas', para: 'Duas ou mais instituições', inclui: [true, true, true, true, true] },
] as const;
export const PLANOS_LINHAS = [
  'Provas da escola e simulações dos alunos',
  'Sala de prova, correção e revisão do professor',
  'Pauta do trimestre e relatórios',
  'Avisos e materiais',
  'Condições combinadas para o conjunto das escolas',
] as const;

/** Pedido de proposta: usa o contacto do site quando está definido; sem ele, a página de contacto. */
export const PROPOSTA_URL = CONTACT_EMAIL
  ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Proposta do Kixi para a nossa escola')}`
  : '/contact';

export const FAQ = [
  { group: 'Professores', q: 'Como carrego as provas e os enunciados?', a: 'Carregas o enunciado e as respostas certas no Kixi, a partir de uma foto, de um PDF ou escrevendo no ecrã. Depois crias a sala de prova para a turma, os alunos respondem e a correção sai com explicação, para reveres antes de fechar a nota.' },
  { group: 'Professores', q: 'Posso acompanhar o desempenho da minha turma?', a: 'Sim. O Kixi mostra o tempo de entrega e o desempenho de cada aluno e da turma, para veres onde estão as dificuldades antes da próxima aula.' },
  { group: 'Alunos', q: 'Como é que o Kixi me ajuda a preparar uma prova?', a: 'No teu feed tens as provas carregadas pelos teus professores e os enunciados de anos anteriores, por tipo de prova e ano letivo. Fazes simulações com o tempo da prova e vês a explicação das respostas onde tiveste dificuldade.' },
  { group: 'Alunos', q: 'Posso comparar-me com alunos de outras escolas?', a: 'Sim. Vês como alunos de outras escolas resolveram a mesma prova, comparas desempenhos e trocas ideias.' },
  { group: 'Escolas', q: 'O Kixi substitui o sistema de gestão da escola?', a: 'Não, junta-se a ele. O Kixi trata das provas, da correção, das pautas e do feedback. As notas saem mais depressa e a escola gasta menos tempo em papéis.' },
  { group: 'Escolas', q: 'Como se garante que a prova é justa?', a: 'O professor define as regras da prova, como o tempo de entrega, e o Kixi aplica-as a toda a turma da mesma maneira.' },
] as const;
