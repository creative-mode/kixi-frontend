# Créditos das fotografias

Todas as fotografias vêm do Pexels e estão ao abrigo da [Pexels License](https://www.pexels.com/license/): uso comercial permitido, sem atribuição obrigatória (e a licença permite modificar as imagens). Os créditos ficam aqui por boa prática.

**As imagens foram recortadas**: o fundo foi removido localmente com `@imgly/background-removal-node` (modelo `medium`, ONNX), seguido de retoques: preenchimento de zonas internas que o modelo deixou transparentes (colarinho, blusa), remoção de restos do fundo e de um objeto de outra pessoa (por cor e por região), erosão de 1 px da máscara e suavização de 0,6 px para tirar o contorno claro, e recorte da base. Cada recorte foi inspecionado sobre o verde da marca. Exportados em WebP com transparência (`sharp`, qualidade 84). Os originais vêm do CDN do Pexels (`auto=compress`, 1400 a 1600 px de largura).

| Ficheiro | Onde se usa | Fotógrafo (nome de utilizador no Pexels) | Fonte |
| --- | --- | --- | --- |
| `recorte-hero.webp` (601x1000), e `assets/og/aluno-recorte.png` para a imagem Open Graph | Herói | Daniel Banks (`daniel-banks-1498638298`) | https://www.pexels.com/photo/confident-african-teen-in-school-uniform-31503252/ |
| `recorte-alunos.webp` (778x1000) | «Para alunos» | `gladistone-photographer` | https://www.pexels.com/photo/confident-school-student-in-uniform-smiling-41302517/ |
| `recorte-escolas.webp` (731x831) | «Para professores e escolas» | Katerina Holmes (`katerina-holmes`) | https://www.pexels.com/photo/focused-black-female-teacher-explaining-class-plan-to-pupils-5905444/ |

Os nomes seguem o identificador que aparece no endereço da foto no Pexels. Confirmar na página de origem antes de qualquer publicação que os cite. O brasão que se vê na camisa da aluna em «Para alunos» é o da escola da fotografia original.
