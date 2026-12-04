import { AUDIENCES, ESCOLAS_BLOCOS, ESCOLAS_NUMEROS, PLANOS, PLANOS_LINHAS, PROPOSTA_URL } from '@/lib/content';
import { textoDoPreco } from '@/lib/precos';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/** Para professores e escolas: apresentação comercial. À esquerda, o título e o pedido de proposta ficam à vista
 *  (sticky) enquanto, à direita, o recorte e quatro cenas passam; depois os números do produto, numa frase, e os
 *  planos. Os preços vêm de `lib/precos.ts` (hoje, «Sob proposta»).
 *  Recorte: professora com uma folha na mão, foto de Katerina Holmes (Pexels License), fundo removido. */
export function Escolas() {
  const a = AUDIENCES[1];
  const n = ESCOLAS_NUMEROS;
  return (
    <section className="sec sec--line escolas" id="escolas" aria-labelledby="escolas-title">
      <div className="wrap g12">
        <div className="escolas__dupla">
        <div className="escolas__fixo">
          <h2 id="escolas-title" className="h2">Para professores e escolas</h2>
          <p className="feature__lead">{a.line}</p>
          <div className="actions feature__actions">
            <Cta href={PROPOSTA_URL} origem="outro">Pedir proposta</Cta>
            <a className="feature__link" href="#planos">Ver planos</a>
          </div>
        </div>
        <div className="escolas__cenas">
          <Stage
            forma="escolas"
            morfaDe="alunos"
            className="escolas__stage"
            src="/img/recorte-escolas.webp"
            width={731}
            height={831}
            sizes="(min-width: 960px) 440px, 90vw"
            alt="Professora de casaco castanho e blusa branca, com uma folha na mão, em frente a um quadro."
          />
          <ol className="cenas">
            {ESCOLAS_BLOCOS.map((b, i) => (
              <li key={b.head} className="cena">
                <span className="cena__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="cena__head">{b.head}</h3>
                <p className="cena__text">{b.text}</p>
              </li>
            ))}
          </ol>
        </div>
        </div>

        <p className="contexto">
          <span className="contexto__n" data-count={n.trimestres}>{n.trimestres}</span> trimestres por ano letivo,{' '}
          <span className="contexto__n" data-count={n.formatos}>{n.formatos}</span> formatos de pergunta,{' '}
          <span className="contexto__n" data-count={n.perfis}>{n.perfis}</span> perfis (aluno, professor, coordenação e administração) e notas de{' '}
          <span className="contexto__n" data-count={n.notaMaxima} data-prefix="0 a ">{`0 a ${n.notaMaxima}`}</span>.
        </p>

        <div className="planos" id="planos">
          <h3 className="planos__title">Planos para escolas</h3>
          <p className="planos__sub">Os valores são enviados em proposta, depois de conhecermos a escola.</p>
          <div className="planos__scroll">
            <table className="planos__tabela">
              <caption className="sr-only">Comparação dos planos Escola e Rede de escolas</caption>
              <colgroup><col className="planos__c1" /><col /><col /></colgroup>
              <thead>
                <tr>
                  <td />
                  {PLANOS.map((p) => (
                    <th key={p.id} scope="col">{p.nome}<span className="planos__para">{p.para}</span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PLANOS_LINHAS.map((l, i) => (
                  <tr key={l}>
                    <th scope="row">{l}</th>
                    {PLANOS.map((p) => (
                      <td key={p.id}>{p.inclui[i] ? 'Incluído' : <><span aria-hidden="true">—</span><span className="sr-only">Não incluído</span></>}</td>
                    ))}
                  </tr>
                ))}
                <tr className="planos__preco">
                  <th scope="row">Preço</th>
                  {PLANOS.map((p) => {
                    const t = textoDoPreco(p.id);
                    return <td key={p.id}>{t.principal}{t.detalhe ? <span className="planos__para">{t.detalhe}</span> : null}</td>;
                  })}
                </tr>
                <tr className="planos__acao">
                  <td />
                  {PLANOS.map((p) => <td key={p.id}><Cta href={PROPOSTA_URL} origem="outro" size="sm">Pedir proposta</Cta></td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
