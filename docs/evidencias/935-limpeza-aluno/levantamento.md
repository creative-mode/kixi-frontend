# Limpeza da app do aluno (#935)

Escrutínio página a página, a 375 px e no computador, contra o mock (`KIXI_MOCK=true`). Fora do âmbito (tratado por
outros agentes): perfil e cabeçalho do nome em `/u/[id]`, enunciado/folha/resultado/espera, Início/feed, Pesquisa,
Provas/Salas e Turma.

| Rota | Problema | Decisão |
| --- | --- | --- |
| `/notificacoes` | Os avisos da escola apareciam como linhas da lista **e** numa página própria, com um link «Ver os avisos da escola» só para lá chegar | Avisos passam a separador (`?aba=avisos`) das Notificações, no padrão da Turma; as linhas de aviso saem da lista de atividade; «Marcar tudo como lido» marca também os avisos (o sino conta os dois) |
| `/avisos` | Página a mais | Redireciona para `/notificacoes?aba=avisos`; o destaque do Início e as notificações apontam já para o novo endereço |
| Cartão de aviso | O nome da escola repetia-se em todos os cartões (o aluno só tem uma) | Sai do cabeçalho do cartão; fica «Importante · há 3 h» |
| `/pautas` | Subtítulo explicativo por baixo do título; estado vazio a explicar duas vezes; coluna «Estado» cortada a 375 px | Subtítulo removido, mensagem do vazio encurtada, margens da tabela apertadas para caber sem deslizar |
| `/tutor` (escolha de prova) | Título + subtítulo + título de secção + subtítulo da secção a dizerem o mesmo | Ficam «Tutor» e os títulos das listas; sem descrições |
| `/escola/[id]` | Nome repetido três vezes (cabeçalho, kicker, herói); «Escola verificada pela Kixi» ao lado do selo; duas linhas de separação seguidas; «Denunciar» antes do conteúdo | Cabeçalho só com o código; frase de verificação só quando **não** é verificada; denúncia passa para o fim da página; estados vazios sem frase |
| `/u/[id]` (corpo) | «Professor» em três sítios (kicker, etiqueta); Denunciar e Bloquear a ocupar o topo antes do conteúdo; vazios verbosos | Etiqueta «Professor» removida (fica a especialidade); ações de moderação no fim; vazios com uma linha |
| `/discussao/[id]` | «0 RESPOSTAS» por cima de nada | O contador só aparece com respostas |
| `/provas/preparar` (O que sai na prova) | Subtítulo «Clica numa prova…»; «Ainda não treinaste» em todas as linhas | Subtítulo removido; só se escreve o estado de quem já o tem |
| `/provas/montar` | Frase sob «Correção» a repetir o rótulo da opção; «Por treinar» em todos os temas | Frase removida; só aparece «Feita · nota» ou «Em curso» |
| Coluna da direita | «O que tens de treinar, do mais fraco ao mais forte» sob «Os teus temas» | Só fica a dica quando ainda não há temas |
| `EmptyState` | Texto por omissão «Quando houver, aparece neste ecrã. Bom ritmo — continua assim.» em todo o vazio sem mensagem | A mensagem passa a ser opcional |

Verificadas sem alterações: `/materiais` e `/ranking` (redirecionam para a Turma), `/publicar` (em redesenho noutro PR),
`/sala/[id]`, `/prova/[id]/detalhe` (apresentação fora do âmbito).
