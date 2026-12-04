# Estudo do valor do Kixi

> Data: 4 de dezembro de 2026. Issue: kixi-frontend#947.
> Para quê: dar à landing (alunos e escolas) uma base **factual**. Tudo o que o Kixi «faz» foi lido no código; tudo o que se diz do ensino em Angola tem fonte com URL.
> Código lido: `creative-mode/kixi` (ramo `dev`, 4/12/2026), `creative-mode/kixi-frontend` (`DEV`, `d5313dd`) e `creative-mode/schoolops` (motor de pautas e correção, repositório privado, último commit 24/11/2026).
> Convenção: **[CONFIRMADO]** = visto no código ou numa fonte citável. **[HIPÓTESE]** = plausível, sem prova. **[SEM PROVA]** = não usar em público.

## 0. Resumo de uma página

- **Proposta de valor (uma frase):** o Kixi leva para o telemóvel as provas da própria escola, corrige-as na hora com explicação, e dá ao professor e à coordenação a pauta do trimestre quase pronta.
- **O que é, de facto:** uma plataforma web (aluno, professor/coordenador, landing) com ~399 operações de API, 99 migrações de base de dados, 4 papéis de utilizador e um motor de pautas à parte. Está em fase de **demonstração/piloto**: a última demo registada foi a 13/11/2026 com **4 alunos** (`conceptual/product/nome-do-produto.md`). Não há, no repositório, número de escolas nem de alunos reais.
- **Porque faz sentido:** o ensino angolano tem turmas grandes (49 alunos/turma e 56 alunos/professor no primário), 18% de reprovados e 10–12% de desistentes no secundário, falta de manuais e professores; e uma estrutura de avaliação (MAC, NPP, NPT, MT, 3 trimestres) que gera muito trabalho de pauta que se repete igual em todas as escolas.
- **Diferencial real:** (1) a prova é a da própria escola e do próprio professor, não um exercício genérico; (2) a pauta trimestral segue a lógica do Decreto Executivo 276/20; (3) correção com justificação + reclamação decidida por pessoas; (4) o tutor só trabalha com o material da prova/disciplina e não dá a resposta; (5) ranking com consentimento.
- **O que NÃO se pode prometer:** uso offline (não existe), «leve para dados móveis» (nunca medido), «dados em Angola» (a IA usa um serviço externo), «encarregados recebem notas no Kixi» (não há papel de encarregado), «supervisão anti-cópia» (só deteta saídas do ecrã), número de utilizadores/escolas (não existe prova).

## 1. Inventário real do produto

### 1.1 Números verificáveis

| Número | Valor | Onde se confirma |
|---|---|---|
| Migrações Flyway | 99 (V1 a V99) | `kixi/services/backend-api/src/main/resources/db/migration/` |
| Controladores REST no backend | 68 | `find ... -name '*Controller.java'` em `services/backend-api/src/main/java/ao/creativemode/kixi` |
| Operações HTTP (`@Get/Post/Put/Patch/DeleteMapping`) | 399 | mesma pasta (contagem por `grep`; é ordem de grandeza, não contrato) |
| Módulos do backend | 20 pastas: academic, analytics, chat, classwork, dashboard, donations, examrooms, exams, feed, gamification, identity, institutions, moderation, notices, ocr, plan, register, shared, simulations, training | pasta acima |
| Papéis na base de dados | 5: ADMIN, TEACHER, STUDENT (V17), INTEGRATION (V67, conta de serviço do motor), COORDINATOR (V70) | `V17__seed_reference_data.sql`, `V67__integration_role.sql`, `V70__term_plans_and_coordinators.sql` |
| Papéis visíveis a pessoas | 4 (admin, professor, coordenador, aluno). O «vigilante» é sempre um professor, não tem papel próprio | `kixi-frontend/lib/roles.ts`; comentário em `V70` |
| Formatos de questão | 4: escolha múltipla, verdadeiro/falso, aberta (dissertativa) e grupo com alíneas | `ManualStatementService.java` (`LEAF_TYPES` + `Question.GROUP`) |
| Trimestres | 3, no seed | `V17__seed_reference_data.sql` |
| Disciplinas no seed | 9 (Mat, Port, Fís, Quím, Bio, Hist, Geo, Ing, Fil) | `V17` |
| Medalhas | 4: Primeira prova, 30 dias de estudo, Tema dominado, Mentor da turma | `V42__create_gamification_tables.sql`, `V77__mentor_badge.sql` |
| Modos do tutor | 4: geral, explicar questão, exercícios semelhantes, conceito | `chat/model/TutorMode.java` |
| Âmbitos do ranking | turma, escola, amigos, global (este só com consentimento) | `README.md` do backend; `ADR-0013` |
| Páginas do aluno | 25 rotas (`student/app`) | `find student/app -name page.tsx` |
| Páginas do gestor | cerca de 40 rotas (`app/`) | `find app -name page.tsx` |
| Processos do motor de pautas | 7 modelos BPMN: pauta trimestral, mini-pauta de prova, mini-pauta da avaliação contínua, correção de prova, correção de simulação, reclamação de nota, entrega de eventos | `schoolops/src/main/resources/bpmn/` (o README do motor diz 5; está desatualizado) |
| Regras de negócio configuráveis | 7 tabelas de decisão (prazos, fórmula da média trimestral, política de homologação, segunda correção, alertas, escala da rubrica, prazos da pauta) | `schoolops/src/main/resources/dmn/` |
| Formulários de tarefas humanas | 12 | `schoolops/src/main/resources/forms/` |
| Etapas nos 7 processos | cerca de 71: 12 tarefas humanas e cerca de 59 automáticas (34 chamadas a serviços, 8 regras de decisão, 12 cálculos, 5 sub-processos) | contagem de elementos nos `.bpmn` (aproximada) |
| Etapas na pauta trimestral | 18 elementos de trabalho, só 2 humanos (rever/confirmar e homologar) | `pauta-trimestral.bpmn` |

### 1.2 Capacidades, para quem, problema e maturidade

Legenda: **Funciona** = existe no código com testes/regras e fluxo completo; **Parcial** = existe mas depende de configuração, não está medido ou tem lacunas; **Planeado** = só em documentação.

| Capacidade | Para quem | Problema que resolve | Maturidade | Evidência |
|---|---|---|---|---|
| Construtor de provas (4 formatos, gabarito, imagens nas questões) | Professor | Montar a prova à mão num editor só | Funciona | `ManualStatementService.java`; gestor `exam-builder`, `statements` |
| Importar enunciado por foto (OCR) com revisão humana | Professor | Reescrever provas antigas em papel | Parcial: existe, com fila de trabalhos e proveniência guardada; sem taxa de acerto publicada | `V57`, `V62`, `ocr/controller`, ADR-0006 (PaddleOCR-VL), `ocr-service` |
| Ler **folhas de resposta** em papel por OCR | Professor/escola | Corrigir provas feitas em papel | Parcial: caminho provado com letra simulada; o próprio documento diz que só se dá por pronto com folhas reais (meta: 30 folhas, 3 caligrafias) | `ocr-service/docs/folhas-reais.md` |
| Salas de prova (turma, janela de horas em Africa/Luanda, fecho automático a cada 60 s, simulações pendentes submetidas no fim) | Professor, coordenador, aluno | Aplicar a mesma prova à turma com hora certa | Funciona | `README.md` do backend; `V36`, `V37` |
| Enunciado da sala retido até ser corrigido | Professor | Prova vazar depois de feita | Funciona | `V69__statement_embargo_until_graded.sql` |
| Tempo extra de acessibilidade (+25%, só um administrador o ativa) | Aluno | Alunos que precisam de mais tempo | Funciona | `V35__add_account_accessibility_extra_time.sql` |
| Registo de saídas do ecrã na prova («nota para o professor») | Professor | Indício de distração/cópia | Funciona mas é limitado: não é proctoring, só vê o que o navegador mostra | `docs/modo-avaliacao.md` |
| Simulação com correção imediata das objetivas pelo gabarito | Aluno | Esperar dias pela nota | Funciona | `docs/simulacoes-schoolops.md`; `V34` |
| Correção das dissertativas por IA com justificação, em simulações | Aluno | Treinar respostas abertas com retorno | Parcial: só liga com o motor configurado (`SCHOOLOPS_URL`); sem revisão humana nas simulações | `docs/simulacoes-schoolops.md`; `schoolops/docs/protecao-de-dados-groq.md` |
| Correção em massa das abertas da sala pelo professor («corrigir pela chave» + nota por aluno) | Professor | Corrigir 40 provas abertas à mão | Funciona | `components/exam-rooms/room-correction.tsx` |
| Correção de provas com IA + 2.ª passagem independente (fica a mais favorável ao aluno) + reclamação decidida por pessoas | Professor, aluno, coordenador | Nota injusta, sem recurso | Parcial: modelada e testada no motor; não há prova de uso em escola real | `correcao-prova.bpmn`, `reclamacao-nota.bpmn`, `politica-segunda-correcao.dmn` |
| Plano do trimestre (P1, P2, avaliações contínuas) e coordenação | Professor, coordenador | Planear e vigiar prazos | Funciona | `V70`, `V71`, `V72`; gestor `planos`, `coordenacao` |
| Pauta trimestral (NPP + NPT + MAC → MT), homologação por exceção, relatório em PDF, publicação, reclamações | Professor, coordenador, direção | Pauta manual, erros de cálculo, atrasos | Parcial: processo completo e testado no motor; regras «a validar com a escola» | `schoolops/docs/arquitectura.md`, `enquadramento-legal.md`; `V68`, `V90`; PDF registado |
| Tarefas de pauta no gestor (validar, corrigir, decidir reclamação, digitalizar folhas) | Professor, coordenador | Saber o que falta fazer | Funciona (depende do motor ligado) | `docs/tarefas-schoolops.md`; gestor `tarefas` |
| Tutor com IA (por prova, disciplina ou tema; só usa o material fornecido; não revela a opção certa; fechado durante uma simulação da mesma disciplina) | Aluno | Dúvida sem ninguém a quem perguntar | Funciona. Usa um serviço de IA externo (Groq) | `chat/service/TutorSystemPrompt.java`, `TutorExamGuard.java`, ADR-0010 |
| Matriz da prova e treino por temas (o aluno treina só o que sai) | Professor, aluno | Estudar sem saber o que sai | Funciona | `docs/matriz-e-treino-por-temas.md`; `V80` |
| Catálogo de provas só da escola do aluno | Aluno | Treinar com a prova certa da sua escola | Funciona | commit `b00120cb` (#674); `V25` |
| Feed «Para ti» (pontuação por afinidade, frescura, qualidade, amigos, âmbito; diversidade; só conteúdo partilhado publicamente) | Aluno | Descobrir provas e dúvidas relevantes | Funciona | `FeedRecommendationScorer.java`; `V95` |
| Comunidade: publicações, comentários, resposta aceite, amigos, perfis | Aluno | Estudar em grupo | Funciona. Não há mensagens privadas entre alunos | `feed/`, `V43`, `V44`, `V76` |
| XP, níveis, medalhas, ranking com consentimento | Aluno | Motivação | Funciona | `GamificationService.java`, ADR-0013, `V45`, `V89` |
| Materiais da turma e avisos da escola | Professor, coordenador, aluno | Avisos e materiais espalhados em grupos de mensagens | Funciona (recente: V97, V98) | `classwork/`, `notices/`; `V97`, `V98` |
| Desempenho do aluno (métricas) e indicadores do professor (9 pontos na API de analytics) | Aluno, professor | Saber onde falha | Funciona | `analytics/`, `docs/desempenho-aluno.md` |
| Estrutura académica: instituições (com selo de verificação), anos letivos, trimestres, cursos, turmas, matrículas, códigos de inscrição | Escola, administração | Organizar quem pertence a que turma | Funciona | `institutions/`, `academic/`; `V52`, `V55` |
| Moderação (denúncias, bloqueios, decisões, auditoria) | Administração | Conteúdo impróprio na comunidade | Funciona | `moderation/`; `V66`, `V83`, `V94` |
| Doação pública de enunciados (qualquer pessoa envia fotos/PDF; um administrador revê) | Comunidade | Provas antigas perdidas | Funciona. O IP nunca é guardado, só um hash | `V51`; landing `/doar` |
| Instalável no telemóvel (PWA) | Aluno | Atalho no ecrã | Parcial: há manifesto; **não há modo offline** (o service worker existente só se desregista) | `student/public/manifest.json`; `public/sw.js` |
| Conta/papel de **encarregado de educação** | Família | Ver notas | **Não existe** no Kixi. O motor fala em «publicar a alunos e encarregados», mas o Kixi só tem os 4 papéis acima | `lib/roles.ts` |
| Reabrir uma resposta já corrigida | Professor | Corrigir erro | Planeado/ausente (o motor documenta a lacuna) | `schoolops/docs/integracao-kixi.md` |

Próximos candidatos do motor (planeados, não existem): conselho de notas, provas de recuperação, matrícula, certificados e declarações, propinas, transferências (`schoolops/README.md`).

### 1.3 Perfis e papéis (como a escola os conhece)

- **Aluno:** faz provas, simulações, treina por temas, vê notas, fala com o tutor, participa na turma.
- **Professor:** cria provas, salas, planos, corrige, decide reclamações, atribui materiais e avisos.
- **Coordenador (por instituição):** acompanha planos e pautas, homologa, dispensa componentes, vê as salas da escola.
- **Administração:** estrutura da escola, verificação, doações, moderação, acessibilidade.
- **Vigilante:** é um professor numa sala.

## 2. Contexto: o que se sabe do ensino em Angola

### 2.1 Dados confirmados

| # | Dado | Fonte | Data da fonte |
|---|---|---|---|
| D1 | Ensino primário: **49 alunos por turma, 86 por sala, 56 alunos por professor** (2022/2023). I Ciclo secundário: 27 por turma, 29 por professor. II Ciclo: 36 por turma, 27 por professor. Iniciação: 17 por turma, 45 por professor | Ministério da Educação (GEPE), *Anuário Estatístico da Educação 2022/2023*, p. 21 (PDF p. 24): https://www.ine.gov.ao/Arquivos/arquivosCarregados/Carregados/Publicacao_638732654035305545.pdf | Jan. 2025 |
| D2 | 2022/2023: **8 800 047 alunos** e **205 784 professores** na educação não superior; 107 962 salas de aula | mesmo anuário, pp. 16-18 | Jan. 2025 |
| D3 | Aproveitamento 2022/2023. Primário: 75,2% aprovados, 13,3% reprovados, 11,5% não chegaram ao fim do ano. I Ciclo: 71,8% / 18,2% / 10,0%. II Ciclo: 69,7% / 18,3% / 12,1% | mesmo anuário, p. 19 (PDF p. 22) | Jan. 2025 |
| D4 | Cerca de **uma em cada dez** turmas do primário funciona ao ar livre: 11 849 de 109 142 (10,9%) | Lusa/Ver Angola sobre o mesmo anuário: https://www.verangola.net/va/pt/022025/Educacao/43429/Uma-em-cada-dez-crianças-tem-aulas-ao-ar-livre.htm | 20/2/2025 |
| D5 | A ministra da Educação apontou um défice de **2573 escolas** e de **mais de 60 mil professores** | Ver Angola: https://www.verangola.net/va/pt/052025/Educacao/44364/Ministra-da-Educa%C3%A7%C3%A3o-diz-que-pa%C3%ADs-tem-d%C3%A9fice-de-mais-de-2500-escolas-e-60-mil-professores.htm | 9/5/2025 |
| D6 | **17,6 milhões** de utilizadores de internet (44,8% da população); **30,6 milhões** de ligações móveis (77,8%); 5,5 milhões de identidades em redes sociais (14,0%); população 39,3 milhões | DataReportal, *Digital 2026: Angola*: https://datareportal.com/reports/digital-2026-angola | publicado 8/11/2025 (dados de out.-dez. 2025) |
| D7 | Calendário letivo 2025/2026: início a 2/9/2025, fim a 31/7/2026; **10 dias úteis reservados** às provas trimestrais; III trimestre de 13/4 a 31/7/2026 | Decreto Executivo 686/25 (lex.ao): https://lex.ao/docs/ministerio-da-educacao/2025/decreto-executivo-n-o-686-25-de-26-de-agosto/ | 26/8/2025 |
| D8 | Avaliação: Prova do Professor, Prova Trimestral e exames; escala de 0 a 20 no secundário; média trimestral aritmética e ponderada (MT, MAC, NPP) | Decreto Executivo 276/20, arts. 5.º, 9.º, 10.º, 13.º (lex.ao): https://lex.ao/docs/ministerio-da-educacao/2020/decreto-executivo-n-o-276-20-de-24-de-novembro/ | 24/11/2020 |
| D9 | Os alunos aprendem «apenas três ou quatro anos» em oito de escola (atribuído a dados do Banco Mundial pelo diretor do IAVE); cerca de 2 milhões de crianças fora da escola | Lusa/Ver Angola: https://www.verangola.net/va/pt/052024/Educacao/40168/Em-oito-anos-de-escola-alunos-aprendem-apenas-o-equivalente-a-tr%C3%AAs-ou-quatro.htm | 28/5/2024 |
| D10 | «89% das crianças da África subsariana não sabem ler um texto simples aos 10 anos»; a IA sem orientação pode «reduzir competências» e deve ser adaptada a línguas e currículos locais | UNICEF Innocenti (S. Vosloo): https://www.unicef.org/innocenti/stories/how-ai-can-transform-africas-learning-crisis-development-opportunity | 13/11/2025 |
| D11 | Manuais: no início do ano letivo 2025/2026 o presidente do Movimento de Estudantes Angolanos disse à Lusa que há alunos que chegam à 9.ª classe sem livros e professores que copiam o texto no quadro. É **testemunho de associação de estudantes**, não estatística oficial | Ver Angola: https://www.verangola.net/va/pt/092025/Educacao/45712/Falta-de-condi%C3%A7%C3%B5es-nas-escolas-marca-arranque-lectivo-alerta-associacao.htm | 1/9/2025 |

Notas de leitura:

- D1 é média nacional. Uma média de 49 esconde escolas muito acima; não dá para dizer «turmas de 100».
- A escola-alvo do Kixi (ITEL, ensino técnico, 12.ª classe) está no II Ciclo, onde a média é 36 por turma e 18,3% reprovam. Esse recorte é o mais honesto para falar a alunos de secundário.
- D6 diz-nos que há mais ligações móveis do que pessoas na internet: **muitos alunos não têm internet**. O Kixi é uma aplicação web; não chega a quem não tem dados.

### 2.2 Hipóteses (não usar em público sem confirmar)

- **H1.** A pauta trimestral manual consome muito tempo do professor. Não encontrámos estudo angolano sobre horas gastas. O que existe é a estrutura (3 componentes por turma e disciplina por trimestre, D8) e o que o motor automatiza.
- **H2.** Provas antigas das escolas perdem-se e os alunos pedem-nas aos colegas. Vem da origem do projeto no ITEL (`README` do Kixi) e não de dados.
- **H3.** Os alunos estudam por fotografias e grupos de mensagens. Observação do dia a dia, sem fonte.
- **H4.** Treinar com provas reais da própria escola melhora a nota. É plausível (prática de recuperação, ver `docs/matriz-e-treino-por-temas.md`), mas o Kixi **não tem resultados medidos**.
- **H5.** O preço dos dados móveis limita o uso. Não confirmámos um número atual de fonte citável (A4AI/ITU) para Angola.

### 2.3 O que não conseguimos confirmar

- Preço atual de 1 GB em Angola como % do rendimento.
- Percentagem de alunos com smartphone.
- Horas de trabalho administrativo do professor.
- Taxa de aprovação nos exames nacionais por ano.
- Qualquer estudo rigoroso de impacto de EdTech/IA em Angola (UNESCO e UNICEF dizem que a evidência em África é ainda escassa e mista).

## 3. Cruzamento: dor → capacidade → força da ligação

| Quem | Dor (dado) | Capacidade do Kixi | Ligação | Porquê |
|---|---|---|---|---|
| Aluno | Turmas grandes, pouca atenção por aluno (D1) | Tutor que explica passo a passo sem dar a resposta; simulação com nota na hora | **Média** | Responde à dúvida fora da aula. Não substitui o professor e nunca foi medido o efeito |
| Aluno | Falta de manuais (D11) | Provas e materiais da escola e da turma no telemóvel; treino por temas | **Média** | Dá material, não dá o manual. Só serve a quem tiver internet (D6) |
| Aluno | Reprovação 18% no secundário (D3) | Treino por temas com o que ele falha; matriz do que sai | **Média (hipótese de efeito)** | A ligação é lógica, sem prova de impacto |
| Aluno | Não saber a nota nem o porquê | Correção com justificação; resultado só aparece depois de corrigido | **Forte** | Existe e está descrito no código |
| Aluno | Desmotivação | XP, medalhas, ranking opcional | **Fraca a média** | Existe; sem dados de retenção |
| Professor | Provas em papel, reescrever enunciados | Construtor + importar por foto (OCR com revisão) | **Forte** (construtor) / **Média** (OCR) | OCR sem taxa de acerto publicada |
| Professor | Corrigir dezenas de provas abertas | «Corrigir pela chave» e nota por aluno; IA como apoio | **Forte** | Funciona no gestor; IA depende de configuração |
| Professor | Pauta trimestral à mão (3 componentes, prazos, reclamações) | Pauta com cálculo da MT, prazos por regra, alertas, PDF, publicação | **Forte na lógica, média na prova de uso** | Processo completo no motor; falta caso real em escola |
| Coordenador | Vigiar planos e prazos de várias turmas | Plano do trimestre, painel de coordenação, homologação por exceção | **Forte** | Existe (`coordenacao`, `planos`, `tarefas`) |
| Escola/direção | Reclamações de notas sem rasto | Reclamação com prazo, decisão humana, nota retificada e relatório reemitido; registo de quem exportou o relatório | **Forte** | `reclamacao-nota.bpmn`, `V90` |
| Escola/direção | Avisos e materiais dispersos | Avisos da instituição e materiais da turma | **Média** | Recente; falta avaliar uso |
| Escola/direção | Prova vazar | Enunciado retido até estar corrigido; sala com janela de horas | **Forte** | `V69`, `V36` |
| Alunos com necessidades | Mais tempo na prova | +25% ativado pelo administrador | **Média** | Só uma regra de tempo; não cobre outras necessidades |
| Família | Saber como o filho está | Nada próprio | **Inexistente** | Não há papel de encarregado |

### 3.1 O que só o Kixi faz (e o que não faz)

Comparação com alternativas. Aqui não houve pesquisa de mercado; a coluna de «alternativas» é conhecimento geral e deve ser revista antes de se publicar.

| Alternativa | O que faz bem | Onde o Kixi é diferente |
|---|---|---|
| Caderno de exercícios / manual | Offline, barato | Não tem correção nem retorno; não é a prova da escola |
| Grupos de mensagens | Imediatos, já usados | Provas e fotos perdem-se; sem correção, sem pauta |
| Khan Academy, Google Classroom, Moodle | Conteúdos, gestão de turmas | Não conhecem a MAC/NPP/NPT/MT nem o calendário angolano; não trabalham com as provas da escola; (hipótese) pouco adaptados ao currículo local |
| Sistemas de gestão escolar | Matrículas, finanças | Não tratam correção com retorno ao aluno nem treino |

Diferenciais afirmáveis, cada um ancorado no código:

1. **Prova da própria escola:** o catálogo mostra ao aluno só enunciados da sua escola (#674); doação e OCR trazem provas antigas.
2. **Pauta feita para a lei angolana:** MAC, NPP, NPT, MT, 0-20, três trimestres, homologação (`enquadramento-legal.md`). Os valores concretos estão marcados «a validar com a escola».
3. **Correção com explicação e recurso humano:** nota com justificação; a reclamação é decidida por pessoas. Atenção: **a IA corrige sozinha as dissertativas das simulações**, e nas provas oficiais a «revisão do professor» é a reclamação e a correção em massa na sala, não uma validação obrigatória antes de a nota sair. O próprio documento de proteção de dados diz que isto exige validação da escola antes de provas oficiais.
4. **Tutor que não dá a resposta:** regra escrita no prompt de sistema.
5. **Ranking com consentimento e mínimo de alunos por escola** (ADR-0013).

Limites que se devem assumir:

- **Offline:** não existe. O service worker só se desregista (`public/sw.js`).
- **Leve para dados móveis:** não há medição de peso de página nem de consumo no repositório. Não afirmar.
- **Dados em Angola:** o tutor e a correção usam um serviço de IA externo (Groq); o texto das respostas do aluno sai do Kixi, sem nome nem identificador (`protecao-de-dados-groq.md`). O motor também não tem prazo de retenção configurado.
- **Anti-cópia:** só regista saídas do separador; não é vigilância (`docs/modo-avaliacao.md`).

## 4. Entregáveis

### (a) Proposta de valor numa frase

> O Kixi põe no telemóvel do aluno as provas da sua própria escola, corrige-as na hora com explicação, e dá ao professor a pauta do trimestre quase pronta.

Versão curta para aluno: «Treina com as provas da tua escola e sabe logo onde erraste.»
Versão curta para escola: «Menos horas em pautas e provas; mais tempo com os alunos.» (a segunda metade é promessa de resultado, ver (h))

### (b) Porque faz sentido o Kixi existir

1. **Turmas grandes, pouca atenção individual.** No primário há em média 49 alunos por turma e 56 por professor; no II Ciclo, 36 por turma (D1). Um tutor e uma correção imediata dão retorno que o professor não consegue dar a cada um.
2. **Muitos alunos não completam o ano.** No secundário, 18% reprovam e 10 a 12% desistem (D3). Treino dirigido ao que falha é a resposta lógica (efeito por medir).
3. **Faltam professores e salas.** Défice de mais de 60 mil professores e de 2573 escolas (D5). Tudo o que tira trabalho repetitivo ao professor (corrigir, calcular a MT) liberta horas.
4. **Falta de material de estudo.** Há relatos de alunos sem manuais (D11). Provas reais da escola e materiais da turma no telemóvel suprem parte da falta, para quem tem acesso.
5. **O telemóvel já está lá.** 30,6 milhões de ligações móveis e 17,6 milhões de pessoas na internet (D6). Condição: o acesso à internet ainda deixa mais de metade da população de fora, e é aí que o Kixi não chega.

Razão de prudência: a evidência sobre IA na educação africana é mista (D10); o desenho do tutor (não dá a resposta) responde a esse risco, mas não o elimina.

### (c) Por público: dor → o que o Kixi faz → resultado

**Aluno**
- Dor: dúvidas sem resposta e provas sem retorno. → Faz: simulações corrigidas, tutor, treino por temas, turma e ranking. → Resultado: vê a nota e o porquê, treina o que falha. (Resultado em notas: por medir.)

**Professor**
- Dor: escrever, aplicar e corrigir provas e fechar a pauta. → Faz: construtor, OCR, salas, correção em massa, plano e pauta. → Resultado: menos trabalho repetido; a pauta chega calculada para rever e confirmar.

**Coordenador**
- Dor: controlar prazos e homologar. → Faz: plano do trimestre, painel, homologação só em exceção (alertas: ajustes sem motivo, mais de 50% de negativas, média abaixo de 8 ou acima de 17, mais de 20% de ausências). → Resultado: vê só o que precisa de atenção.

**Escola/direção**
- Dor: reclamações, registo, avisos. → Faz: reclamação com prazo e decisão, PDF da pauta com registo de quem o exportou, avisos, verificação da escola. → Resultado: rasto do que foi feito.

**Encarregado**
- O Kixi **não tem** conta própria para encarregados. A publicação de notas «a alunos e encarregados» é do motor e depende de integração que não existe no Kixi. Não prometer.

### (d) O que há realmente

Ver a tabela da secção 1.2 (mesma estrutura: capacidade, para quem, maturidade, evidência).

### (e) Números seguros para a landing

| Número | Fonte | Formulação sugerida |
|---|---|---|
| 49 alunos por turma no primário (2022/2023) | Anuário Estatístico da Educação 2022/2023, p. 21 | «Em média, uma turma do primário em Angola tem 49 alunos (Ministério da Educação, 2022/2023).» |
| 56 alunos por professor no primário; 27 no II Ciclo | idem | «Cada professor do primário tem em média 56 alunos.» |
| 36 alunos por turma no II Ciclo do secundário | idem | «No fim do secundário, 36 por turma.» |
| 18,2% reprovados no I Ciclo e 18,3% no II Ciclo | idem, p. 19 | «Quase 1 em cada 5 alunos do secundário reprova.» (dizer «reprovados no ano letivo 2022/2023») |
| 10,0% e 12,1% não chegaram ao fim do ano (I e II Ciclo) | idem | «1 em cada 10 não chega ao fim do ano.» |
| 8,8 milhões de alunos e 205 784 professores | idem | Só para contexto. |
| Mais de 60 mil professores em falta | Ver Angola, 9/5/2025 (ministra) | «A própria ministra fala em mais de 60 mil professores em falta.» |
| 30,6 milhões de ligações móveis; 17,6 milhões de internautas (44,8%) | DataReportal 2026 | «Há mais telemóveis do que pessoas. Quase metade já está na internet.» |
| 3 trimestres, 10 dias úteis para provas trimestrais | Decreto Executivo 686/25 | Calendário. |
| 4 formatos de questão | `ManualStatementService.java` | «Escolha múltipla, verdadeiro/falso, resposta aberta e alíneas.» |
| 4 papéis de utilizador | `lib/roles.ts` | «Aluno, professor, coordenador e administração.» |
| 4 medalhas | `V42`, `V77` | Só se for exato (pode crescer). |
| 3 componentes da média trimestral (MAC, NPP, NPT) | `arquitectura.md` do motor, DE 276/20 | «A pauta do trimestre calcula a média das três componentes.» |
| Correção de dissertativas com justificação; 2.ª passagem favorável ao aluno; reclamação decidida por pessoas | `correcao-prova.bpmn`, `politica-segunda-correcao.dmn` | Só como descrição do desenho, com «quando a escola ativa a correção assistida». |

### Números que NÃO se podem usar

| Número/afirmação | Porquê |
|---|---|
| Nº de alunos, escolas ou provas no Kixi | Não há prova nenhuma. Só existe a demo de 13/11/2026 com 4 alunos |
| «Poupa X horas por semana ao professor» | Nenhuma medição; é hipótese H1 |
| «Sobe a nota em X%» | Sem estudo de impacto (H4) |
| «Funciona sem internet / offline» | Não existe |
| «Leve», «gasta pouco dados», «abre em X segundos» | Nunca medido |
| «OCR lê X% das folhas» | Sem taxa publicada; as folhas reais ainda por medir |
| «Dados guardados em Angola» | A IA usa serviço externo |
| «Corrige como um professor» / «IA 100% justa» | Sem comparação com notas humanas |
| «Mais de 9 milhões de crianças fora da escola» | Número de uma associação de estudantes, não oficial |
| «2 milhões fora da escola» | Atribuído a um responsável do IAVE em 2024, números divergem entre fontes (UNICEF/Banco Mundial dão outros valores). Evitar |
| Taxas de conclusão (61% primário, 44% 1.º ciclo) | Vieram de resumos de pesquisa; não verificámos a fonte original |
| Taxas de 2019 (21,6% repetição, 10,3% abandono) | Substituídas pelas de 2022/2023 |
| Comparações «Kixi vs Khan/Classroom/Moodle» com números | Sem pesquisa de mercado |
| Nº de utilizadores de smartphones | Não confirmado |

### (f) Mensagens-chave (português de Angola, sem jargão)

- «As provas da tua escola, no teu telemóvel.»
- «Faz a prova e vê logo a nota e porque erraste.»
- «Treina só o que vai sair na prova.»
- «Dúvida? O tutor explica o caminho, não dá a resposta feita.»
- «Para o professor: a prova, a correção e a pauta do trimestre num só sítio.»
- «A pauta calcula a média como manda a lei: prova do professor, prova trimestral e avaliação contínua.»
- «Quem reclama da nota tem resposta com prazo e uma pessoa decide.»
- «Para a direção: sabe o que está atrasado e o que precisa da tua assinatura.»
- «A tua posição no ranking só aparece se quiseres.»

Termos a evitar: SchoolOps, Camunda, workflow, BPMN, motor, OCR (dizer «lê a foto da prova»), IA (dizer «ajuda automática» e explicar quando é preciso).

**Narrativa sugerida para a landing (ordem das cenas)**
1. **O problema, em duas frases e um número:** turma cheia, professor sozinho (49 alunos por turma, 56 por professor).
2. **Aluno:** abre a prova da sua escola, faz, vê a nota e a explicação.
3. **Aluno:** treina o que errou; o tutor explica sem dar a resposta.
4. **Professor:** fotografa uma prova antiga e ela entra no sistema; marca uma sala para a turma.
5. **Professor:** corrige as abertas de uma vez, com a chave ao lado.
6. **Coordenação:** o plano do trimestre e a pauta chegam calculados; só o que está fora do normal pede decisão.
7. **Escola:** reclamação, relatório em PDF, avisos.
8. **Confiança:** ranking só se quiseres, dados e tutor com regras claras; o que o Kixi ainda não faz (sem offline).
9. **Chamada:** alunos: criar conta; escolas: falar connosco; todos: doar provas antigas.

Cenas 6 e 7 dependem de haver uma escola real a usar. Enquanto não houver, apresentá-las como «o que o Kixi faz» e não como «o que as escolas já fazem».

### (g) Lacunas e perguntas para o dono do produto

1. Quantas escolas, professores e alunos usam o Kixi hoje (ou usaram nos pilotos)? Só consta a demo de 13/11/2026 com 4 alunos.
2. Há depoimentos ou formulários (a #615 prevê grelhas de feedback) que se possam citar com autorização?
3. O motor de pautas e a correção assistida estão ligados em produção? Qual a escola do primeiro cliente (a matriz da demo fala em ITEL «depois do pagamento do plano de infra»)?
4. Preços, plano gratuito, quem paga (escola, aluno, parceiros)? Nada no repositório.
5. Parcerias (Ministério, escolas, operadoras de telecom para dados patrocinados)? Nada confirmado.
6. Metas (escolas e alunos em 2027)?
7. Há dados de uso (provas feitas, tempo de resposta, falhas) em analytics? Existe `docs/analytics-events.md`; precisam ser agregados e autorizados.
8. Foi feita avaliação com a escola das regras «a validar» (prazos de reclamação 48 h, arredondamento, alertas)?
9. A escola e os encarregados aceitam correção automática de dissertativas em provas oficiais (Lei n.º 22/11, art. 29.º)? Há parecer jurídico?
10. Pretendem criar o papel de encarregado?
11. Peso e desempenho: vale a pena medir o tamanho de página e o consumo de dados em 3G para a landing poder dizer «leve»?
12. Dados em Angola: há plano para hospedagem local ou IA local?
13. O nome «Kixi» mantém-se? (decisão adiada para a próxima demo.)
14. Fontes oficiais mais recentes: pode haver um anuário 2023/2024; verificar antes de publicar números.

### (h) Riscos de comunicação

| Promessa a evitar | Estado real |
|---|---|
| «Funciona offline» | Não funciona |
| «Leve/poupa dados» | Nunca medido |
| «Os teus dados ficam em Angola» | O tutor e a correção usam um serviço de IA no estrangeiro |
| «A IA corrige como um professor» | Sem validação contra notas humanas; sem revisão obrigatória antes da nota |
| «Elimina a cópia nas provas» | Só regista saídas do separador |
| «Os encarregados recebem as notas» | Não há conta de encarregado |
| «Já usado por X escolas» | Sem dados |
| «Faz subir as notas» | Sem estudo |
| «Feito para o currículo angolano» | A estrutura de avaliação segue o DE 276/20; há 9 disciplinas de seed e conteúdos de demonstração do ITEL. Não há banco de conteúdos curriculares oficial. Dizer «segue a forma de avaliar das escolas angolanas» |
| «Lê qualquer prova em papel» | O OCR depende da qualidade da foto; as folhas de resposta ainda não foram medidas com letra real |
| «Chat entre alunos» | Não há mensagens privadas; há comentários e perguntas na turma |
| «Gratuito para sempre» | Não há decisão de preços registada |
| «Substitui o professor/tutor humano» | Contradiz o desenho e o aviso do UNICEF sobre IA sem orientação |

## 5. Método e limites

- Código lido em 4/12/2026. O repositório do motor (`schoolops`) é privado; as contagens de processos usam os ficheiros `.bpmn`, `.dmn` e `.form`. O README do motor está desatualizado (indica 5 processos e 13 formulários; há 7 e 12).
- Os números do Anuário foram lidos diretamente do PDF oficial (texto extraído das páginas 17 a 22). Os outros foram abertos nas páginas citadas. Os resultados de pesquisa que não conseguimos abrir (taxas de conclusão do Banco Mundial/UNICEF, taxas de 2019 do Expansão, preço dos dados) não foram usados.
- O estado «Funciona» significa que o código e os testes existem; não significa que tenha sido validado numa escola real.
- Rever este documento quando houver o anuário seguinte e quando existirem dados de uso.
