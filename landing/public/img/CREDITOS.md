# Créditos das imagens

## Fotografias (Pexels)

Todas vêm do Pexels e estão ao abrigo da [Pexels License](https://www.pexels.com/license/): uso comercial permitido, sem atribuição obrigatória, modificação permitida, sem restrição editorial. Verificado em 2026-12-04 na página de cada fotografia (a página diz «Free», liga à licença e não indica «model release» nem restrições). Não há indicação de consentimento dos fotografados (model release) em nenhuma das páginas; fica por confirmar.

| Ficheiro | Onde se usa | Autor (Pexels) | Página da fotografia | Licença | Verificada em |
| --- | --- | --- | --- | --- | --- |
| `recorte-hero.webp` (601x1000), e `assets/og/aluno-recorte.png` (imagem Open Graph) | Herói | Daniel Banks (`daniel-banks-1498638298`), carregada em 5 abr 2025 | https://www.pexels.com/photo/confident-african-teen-in-school-uniform-31503252/ | Pexels License | 2026-12-04 |
| `recorte-alunos.webp` (778x1000) | «Para alunos» | GLADISTONE PHOTOGRAPHER (`gladistone-photographer-2163907611`) | https://www.pexels.com/photo/confident-school-student-in-uniform-smiling-41302517/ | Pexels License | 2026-12-04 |
| `recorte-escolas.webp` (731x831) | «Para professores e escolas» | Katerina Holmes (`katerina-holmes`), carregada em 17 nov 2020 | https://www.pexels.com/photo/focused-black-female-teacher-explaining-class-plan-to-pupils-5905444/ | Pexels License | 2026-12-04 |

Critérios aplicados: sem imagens geradas por IA, sem marcas ou logótipos de terceiros visíveis (a fotografia dos alunos trazia um brasão de escola na camisa, que foi retocado), sem licença «editorial». Nenhuma criança em situação sensível: são adolescentes e adultos em contexto escolar.

### Tratamento
O fundo foi removido localmente com `@imgly/background-removal-node` (modelo `medium`, ONNX), seguido de retoques: preenchimento de zonas internas que o modelo deixou transparentes (colarinho, blusa), remoção de restos do fundo e de um objeto de outra pessoa (por cor e por região), erosão de 1 px da máscara e suavização de 0,6 px para tirar o contorno claro, retoque do brasão da camisa e recorte da base. Cada recorte foi inspecionado sobre o verde da marca. Exportados em WebP com transparência (`sharp`, qualidade 84, até 90 KB cada).

## Fragmentos de ecrã (capturas do próprio Kixi)

| Ficheiro | Origem |
| --- | --- |
| `ecra-sala-de-prova.webp` | Recorte de `docs/visual-evidence/872-sala-prova-latex/depois-mobile.png`: só as três opções de resposta, sem moldura de telemóvel e sem cortes |
| `ecra-nota.webp` | Recorte de `docs/visual-evidence/794/resultado.png` (só o anel com a nota, sem nomes) |

São do produto da própria equipa: sem terceiros. A sala de prova usa uma prova de demonstração.
