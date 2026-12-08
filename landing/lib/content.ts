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
 * página e ligação no rodapé desde o #300, e não são repetidas aqui. As perguntas
 * frequentes (#963) juntam-se a elas: são a resposta a «o que é isto», para pessoas.</p> */
export const TRUST_LINKS = [
  { href: '/about', label: 'Sobre' },
  { href: '/contact', label: 'Contacto' },
  { href: '/faq', label: 'Perguntas frequentes' },
] as const;

export const NAV = [
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#alunos', label: 'Para alunos' },
  { href: '#escolas', label: 'Para escolas' },
] as const;

/** Herói: a proposta de valor do estudo (docs/estudo-valor-kixi.md, 4.a), em palavras simples. */
export const HERO_TITLE = 'Treina com as provas reais da tua escola.';
export const HERO_SUB = 'O Kixi põe no teu telemóvel as provas da tua escola, corrige-as na hora com explicação e dá ao professor a pauta do trimestre quase pronta.';

/** O problema, com números do Anuário Estatístico da Educação 2022/2023 (estudo, D1 e D3). */
export const PORQUE = {
  titulo: 'Turmas cheias, professores sozinhos.',
  texto: 'Em média, uma turma do primário em Angola tem 49 alunos e cada professor tem 56. No fim do secundário, quase 1 em cada 5 alunos reprova. Quem estuda precisa de retorno rápido; quem ensina precisa de tempo.',
  numeros: [
    { valor: 49, rotulo: 'alunos por turma, em média, no primário' },
    { valor: 56, rotulo: 'alunos por professor, em média, no primário' },
    { valor: 18, sufixo: '%', rotulo: 'de reprovados no II Ciclo do secundário (2022/2023)' },
  ],
  fonte: { texto: 'Ministério da Educação, Anuário Estatístico da Educação 2022/2023', href: 'https://www.ine.gov.ao/Arquivos/arquivosCarregados/Carregados/Publicacao_638732654035305545.pdf' },
} as const;

/** O percurso do aluno, da prova à nota e ao treino, em quatro cenas. */
export const FLOW = [
  { id: 'escolher', head: 'Escolhes uma prova da tua escola', line: 'Só aparecem as provas da tua escola e do teu ano.' },
  { id: 'simulacao', head: 'Fazes a simulação', line: 'Com o tempo da prova, como se estivesses na sala.' },
  { id: 'nota', head: 'Vês a nota e porque erraste', line: 'A nota sai na hora, com a explicação de cada resposta.' },
  { id: 'treino', head: 'Treinas o que falhaste', line: 'O tutor explica o caminho, não dá a resposta feita.' },
] as const;

export const MODULES = [
  { n: 'I', title: 'Provas da escola', headline: 'Fotografa a prova e o Kixi lê-a.', text: 'O professor cria o enunciado no ecrã ou a partir de uma foto, que revê antes de usar. Há quatro formatos de pergunta: escolha múltipla, verdadeiro ou falso, resposta aberta e perguntas com alíneas.' },
  { n: 'II', title: 'Salas de prova', headline: 'A prova na sala, à hora certa.', text: 'O professor abre a prova à turma numa janela de horas. O enunciado fica guardado até estar corrigido, e um administrador pode dar tempo extra a quem precisa.' },
  { n: 'III', title: 'Treino e explicação', headline: 'Treinas só o que vai sair.', text: 'O aluno faz simulações com as provas da sua escola, vê a nota na hora com a explicação de cada resposta e treina por temas o que falhou. O tutor explica o caminho e não dá a resposta feita.' },
  { n: 'IV', title: 'Pauta do trimestre', headline: 'A pauta chega quase pronta.', text: 'Cada turma e disciplina tem o plano do trimestre. A pauta calcula a média da prova do professor, da prova trimestral e da avaliação contínua, e o professor revê e confirma. Quem reclama da nota tem resposta com prazo, decidida por uma pessoa.' },
  { n: 'V', title: 'Turma e escola', headline: 'Estudar em turma e a escola a acompanhar.', text: 'Materiais da turma e avisos da escola, uma comunidade de estudo com ranking só para quem quiser, e para a coordenação o que está atrasado e o que precisa de decisão.' },
] as const;

/** Quem lê e o que ganha. As listas aparecem tal e qual no ecrã e no JSON-LD; o detalhe das escolas está em `ESCOLAS_BLOCOS`. */
export const AUDIENCES = [
  { id: 'alunos', title: 'Alunos', line: 'As provas da tua escola, no teu telemóvel.', items: ['Faz a prova e vê logo a nota e porque erraste.', 'Treina só o que vai sair na prova.', 'Dúvida? O tutor explica o caminho, não dá a resposta feita.', 'A tua posição no ranking só aparece se quiseres.'] },
  { id: 'escolas', title: 'Professores e escolas', line: 'A prova, a correção e a pauta do trimestre num só sítio.', items: ['Provas da escola', 'Salas de prova e correção', 'Pauta do trimestre', 'Coordenação, avisos e materiais'] },
] as const;

/** Para escolas: o que a escola ganha, em quatro cenas. Só afirma o que o produto faz (docs/estudo-valor-kixi.md). */
export const ESCOLAS_BLOCOS = [
  { head: 'Provas da escola', text: 'O professor cria a prova no ecrã ou fotografa uma prova antiga e revê o que o Kixi leu. Há escolha múltipla, verdadeiro ou falso, resposta aberta e perguntas com alíneas.' },
  { head: 'Salas de prova e correção', text: 'A turma faz a prova numa janela de horas e o enunciado fica guardado até estar corrigido. As respostas de escolha saem corrigidas na hora e as abertas corrigem-se de uma vez, com a chave ao lado.' },
  { head: 'Pauta do trimestre', text: 'O plano do trimestre de cada turma e disciplina leva à pauta, que chega calculada para o professor rever e confirmar. Quem reclama da nota tem resposta com prazo, decidida por uma pessoa.' },
  { head: 'Coordenação, avisos e materiais', text: 'A coordenação vê os prazos e só decide o que foge do normal. Os avisos da escola e os materiais da turma chegam aos alunos.' },
] as const;

/** Números que se confirmam no produto (estudo, 1.1): trimestres, formatos de pergunta, perfis e escala das notas. */
export const ESCOLAS_NUMEROS = {
  trimestres: 3,
  formatos: 4,
  perfis: 4,
  notaMaxima: 20,
} as const;

/** Planos: estrutura sem valores. Não há preços oficiais no projeto, por isso o preço é «sob proposta». */
export const PLANOS = [
  { id: 'escola', nome: 'Escola', para: 'Uma instituição', inclui: [true, true, true, true, false] },
  { id: 'rede', nome: 'Rede de escolas', para: 'Duas ou mais instituições', inclui: [true, true, true, true, true] },
] as const;
export const PLANOS_LINHAS = [
  'Provas da escola e simulações dos alunos',
  'Salas de prova e correção',
  'Plano e pauta do trimestre',
  'Coordenação, avisos e materiais',
  'Condições combinadas para o conjunto das escolas',
] as const;

/** Pedido de proposta: usa o contacto do site quando está definido; sem ele, a página de contacto. */
export const PROPOSTA_URL = CONTACT_EMAIL
  ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Proposta do Kixi para a nossa escola')}`
  : '/contact';

export const FAQ = [
  { group: 'Professores', q: 'Como crio uma prova?', a: 'No ecrã, ou a partir de uma foto da prova em papel. O Kixi lê a foto e tu revês antes de usar. Depois crias a sala de prova para a turma.' },
  { group: 'Professores', q: 'Como se corrige?', a: 'As respostas de escolha saem corrigidas na hora. As abertas corrigem-se de uma vez, com a chave ao lado. Quando a escola ativa a correção assistida, os alunos recebem também uma explicação automática nas simulações.' },
  { group: 'Alunos', q: 'Como é que o Kixi me ajuda a preparar uma prova?', a: 'No catálogo só aparecem as provas da tua escola. Fazes a simulação com o tempo da prova, vês a nota na hora com a explicação e treinas por temas o que falhaste. O tutor explica o caminho e não dá a resposta feita.' },
  { group: 'Alunos', q: 'Posso estudar com colegas?', a: 'Sim, com publicações, comentários e perguntas na turma. Não há mensagens privadas. A tua posição no ranking só aparece se quiseres.' },
  { group: 'Escolas', q: 'O Kixi substitui o sistema de gestão da escola?', a: 'Não, junta-se a ele. O Kixi trata das provas, da correção, do plano e da pauta do trimestre e do retorno ao aluno.' },
  { group: 'Todos', q: 'Funciona sem internet?', a: 'Não. O Kixi precisa de internet. Os encarregados de educação ainda não têm conta própria.' },
] as const;
