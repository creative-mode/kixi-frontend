# Plano da landing (#945)

Curto, para ler antes do código. Parte do que já existia (cinco secções, recortes sobre formas orgânicas, grelha de 12 colunas); muda a forma de contar e de animar.

## Base do conteúdo
Texto e números vêm de `docs/estudo-valor-kixi.md` (estudo do valor, #947): só factos confirmados no código ou numa fonte citável. Ficaram de fora todas as promessas que o estudo manda evitar (offline, «leve», dados em Angola, encarregados, nota a subir, número de escolas ou alunos). A landing diz que o Kixi precisa de internet.

## Narrativa por secção (uma ideia por cena)
1. **Herói**: o que o Kixi é e para quem, numa frase. Estático (é o LCP). Ao sair do ecrã, o recorte afasta-se e esmorece.
1b. **O problema** (`#porque`): duas frases e três números com fonte (49 alunos por turma e 56 por professor no primário; 18% de reprovados no II Ciclo; Anuário Estatístico da Educação 2022/2023), que contam ao entrar no ecrã.
2. **Do papel à nota** (percurso do aluno): uma linha vertical que se desenha com o scroll, com quatro paragens (escolher a prova, fazer a simulação, receber a correção, ver a nota). Duas paragens levam um fragmento real do ecrã do Kixi (as opções de resposta da sala de prova e o anel da nota, sem molduras de telemóvel), que entra com revelação por máscara.
3. **Para alunos**: a forma orgânica transforma-se (morph) a partir da do herói, o recorte sobe para ela e quatro frases-âncora grandes acendem uma a uma com o scroll.
4. **Para professores e escolas**: título e CTA fixos à esquerda (sticky), quatro cenas a passar à direita (cada uma entra ao chegar perto do centro); uma frase com os três números do produto a contar; planos «Escola» e «Rede de escolas» com «Pedir proposta». Preços em `lib/precos.ts` (hoje «Sob proposta»).
5. **Final**: criar conta ou entrar.

## Linguagem
Sem «SchoolOps», «motor», «IA», «OCR», «P1/P2/MAC», «workflow», «dashboard». Fala-se de «provas da escola», «correção com explicação», «sala de prova», «pauta do trimestre», «o professor revê», «acompanhar a turma». Revistos: página, `llms.txt`/Markdown, metadados, JSON-LD, páginas Sobre e Contacto.

## Números (só do produto)
Do produto (estudo, 1.1): 3 trimestres por ano letivo, 4 formatos de pergunta (escolha múltipla, verdadeiro ou falso, aberta e alíneas), 4 perfis (aluno, professor, coordenação e administração), notas de 0 a 20. Do contexto (estudo, D1 e D3): 49 alunos por turma e 56 por professor no primário, 18% de reprovados no II Ciclo, todos do Anuário 2022/2023. Sem preços: não existem em nenhum documento do projeto.

## Mapa de animações (GSAP + ScrollTrigger)
| Cena | Efeito | Gatilho |
| --- | --- | --- |
| Herói | parallax e fade do recorte ao sair | scrub |
| Percurso | linha desenha-se (scaleY), paragens acendem, fragmentos com `clip-path` inset | scrub e `once` |
| Alunos | morph do contorno (MorphSVG) da forma do herói para a sua, recorte sobe, frases do cinzento de leitura ao tom de título (cor, para manter o contraste AA) | `once` e scrub |
| Escolas | cenas a entrar (opacidade 0 a 1, nunca a meia opacidade) ao chegar perto do centro; forma morfa da dos alunos; números a contar; linhas da tabela | scrub e `once` |
| Final | título e botões entram | `once` |

Nota: o `loading.tsx` do grupo `(site)` foi retirado: com a página dinâmica, o Next mostrava o esqueleto até o JavaScript trocar o conteúdo, e sem JS ficava só o esqueleto. Agora o HTML chega completo.

Regras: só `transform`, `opacity` e `clip-path`; o conteúdo existe no HTML do servidor no estado final (nada depende de JS); o cliente só prepara o estado inicial de quem está abaixo do primeiro ecrã; `gsap.matchMedia()` com `prefers-reduced-motion: no-preference` (reduzido: nada corre); no telemóvel sem morph, sem parallax e sem scrub das cenas; `ScrollTrigger.refresh()` depois de fontes e imagens; limpeza no desmontar; sem pin longo nem `scroll-snap` (sem sequestro do scroll); teclado e leitores de ecrã não são afetados.

Carregamento: `gsap`, `ScrollTrigger` e `MorphSVGPlugin` entram por `import()` quando alguém começa a descer (ou ao fim de 6 s), num único componente cliente (`components/Scroll.tsx`). Nada disto está no HTML inicial nem no caminho do LCP.

## Licença do GSAP
`gsap` 3.15 (npm) está sob a «Standard 'no charge' license» (https://gsap.com/standard-license): uso comercial gratuito, incluindo os plugins (ScrollTrigger, MorphSVG, SplitText) desde a 3.13. Não usamos o `SplitText`: a divisão é manual. Condição da licença: não usar para construir ferramentas visuais de animação concorrentes (não é o caso).

## Referências estudadas
Linear e Stripe (tipografia grande, linhas finas, animação só onde explica), páginas de produto da Apple (cenas curtas, texto que acende com o scroll), Toddle (pricing de escolas: duas colunas, «contacte-nos», sem valores públicos; lido para a estrutura dos planos). Aplicado: uma ideia por cena, movimento curto e com significado, muito espaço, sem sombras.

## Imagens
Três fotografias do Pexels (Pexels License), recortadas: herói (Daniel Banks), alunos (GLADISTONE PHOTOGRAPHER) e escolas (Katerina Holmes). Registo completo (página, autor, licença, data de verificação em 2026-12-04) em `public/img/CREDITOS.md`. A fotografia dos alunos tinha um brasão de escola na camisa: foi retocado. As páginas do Pexels não indicam «model release». Os fragmentos de ecrã são capturas reais do Kixi (docs/visual-evidence).

## Riscos
- Morph e scrub em telemóveis fracos: desligados abaixo de 960 px.
- Fonte e imagens a mudar o layout depois do cálculo dos gatilhos: `refresh()` nos eventos certos.
- O Pexels não indica «model release» nas páginas das fotografias: está registado como não confirmado.
- Lighthouse (máquina partilhada e carregada): variação de cerca de 5 pontos entre corridas.
