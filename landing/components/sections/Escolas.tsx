import { AUDIENCES, ESCOLAS_BLOCOS, ESCOLAS_NUMEROS, PLANOS, PLANOS_LINHAS, PROPOSTA_URL } from '@/lib/content';
import { textoDoPreco } from '@/lib/precos';
import { CountUp, Reveal } from '@/components/motion';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/** Para professores e escolas: apresentação comercial. Proposta de valor, quatro vantagens, os números que se
 *  confirmam no produto e os planos. Os preços vêm de `lib/precos.ts` (hoje, «Sob proposta»).
 *  Recorte: professora com folha na mão, foto de Katerina Holmes (Pexels License), fundo removido. */
export function Escolas() {
  const a = AUDIENCES[1];
  return (
    <section className="sec sec--line escolas" id="escolas" aria-labelledby="escolas-title">
      <div className="wrap g12">
        <Reveal className="feature__copy feature__copy--left">
          <h2 id="escolas-title" className="h2">Para professores e escolas</h2>
          <p className="feature__lead">{a.line}</p>
          <div className="actions feature__actions">
            <Cta href={PROPOSTA_URL} origem="outro">Pedir proposta</Cta>
            <a className="feature__link" href="#planos">Ver planos</a>
          </div>
        </Reveal>
        <Stage
          forma="escolas"
          className="feature__stage feature__stage--right"
          src="/img/recorte-escolas.webp"
          width={731}
          height={831}
          sizes="(min-width: 960px) 440px, 90vw"
          alt="Professora de casaco castanho e blusa branca, com uma folha na mão, em frente a um quadro."
        />

        <ul className="blocos">
          {ESCOLAS_BLOCOS.map((b, i) => (
            <li key={b.head} className="blocos__item">
              <Reveal delay={i * 80}>
                <h3 className="blocos__head">{b.head}</h3>
                <p className="blocos__text">{b.text}</p>
              </Reveal>
            </li>
          ))}
        </ul>

        <dl className="numeros" aria-label="O Kixi em números">
          {ESCOLAS_NUMEROS.map((n) => (
            <div key={n.rotulo} className="numeros__item">
              <dt className="numeros__valor"><CountUp valor={n.valor} prefixo={'prefixo' in n ? n.prefixo : ''} /></dt>
              <dd className="numeros__rotulo">{n.rotulo}</dd>
            </div>
          ))}
        </dl>

        <Reveal className="planos" >
          <div id="planos" className="planos__in">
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
        </Reveal>
      </div>
    </section>
  );
}
