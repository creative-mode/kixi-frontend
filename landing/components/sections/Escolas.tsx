import { AUDIENCES, ESCOLAS_BLOCOS, ESCOLAS_NUMEROS, PLANOS, PLANOS_LINHAS, PROPOSTA_URL } from '@/lib/content';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/** Para professores e escolas: apresentação comercial. O que a escola ganha, os números que se
 *  confirmam no produto e os planos, sem valores (não há preços oficiais): o preço é «sob proposta».
 *  Recorte: professora com portátil, foto de Katerina Holmes (Pexels License), fundo removido. */
export function Escolas() {
  const a = AUDIENCES[1];
  return (
    <section className="sec sec--line escolas" id="escolas" aria-labelledby="escolas-title">
      <div className="wrap">
        <div className="feature__in feature--flip">
          <Stage
            shape="block"
            src="/img/recorte-professora-portatil.webp"
            width={954}
            height={1100}
            sizes="(min-width: 960px) 480px, 90vw"
            alt="Professora de casaco axadrezado, sentada com um portátil, a sorrir."
          />
          <div className="feature__copy">
            <h2 id="escolas-title" className="h2">Para professores e escolas</h2>
            <p className="feature__lead">{a.line}</p>
            <div className="actions feature__actions">
              <Cta href={PROPOSTA_URL} origem="outro">Pedir proposta</Cta>
              <a className="feature__link" href="#planos">Ver planos</a>
            </div>
          </div>
        </div>

        <div className="blocos">
          {ESCOLAS_BLOCOS.map((b) => (
            <div key={b.head} className="blocos__item">
              <h3 className="blocos__head">{b.head}</h3>
              <p className="blocos__text">{b.text}</p>
            </div>
          ))}
        </div>

        <dl className="numeros" aria-label="O Kixi em números">
          {ESCOLAS_NUMEROS.map((n) => (
            <div key={n.rotulo} className="numeros__item">
              <dt className="numeros__valor">{n.valor}</dt>
              <dd className="numeros__rotulo">{n.rotulo}</dd>
            </div>
          ))}
        </dl>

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
                <tr>
                  <th scope="row">Preço</th>
                  {PLANOS.map((p) => <td key={p.id}>Sob proposta</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="actions planos__cta">
            <Cta href={PROPOSTA_URL} origem="outro">Pedir proposta</Cta>
          </div>
        </div>
      </div>
    </section>
  );
}
