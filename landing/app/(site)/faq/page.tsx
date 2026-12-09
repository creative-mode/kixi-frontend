import type { Metadata } from 'next';
import Link from 'next/link';
import { Footer } from '@/components/sections/Footer';
import { Header } from '@/components/sections/Header';
import { JsonLd } from '@/components/JsonLd';
import { FAQ_DESCRIPTION, FAQ_TITLE, faqGroups } from '@/lib/faq';
import { faqPageLd, webPageLd } from '@/lib/structured-data';

/**
 * As perguntas frequentes (#963). Antes só existiam no `llms.txt`, que é um ficheiro para
 * agentes: um aluno ou uma escola com uma dúvida não tinha onde a ler.
 *
 * O texto vem de `FAQ` (`content.ts`) através de `lib/faq.ts`, o mesmo caminho do Markdown e do
 * JSON-LD `FAQPage`, que só pode existir porque as perguntas estão todas visíveis aqui.
 */

const TITLE = `${FAQ_TITLE} · Kixi`;

/** Cache partilhada (#522): HTML público igual para toda a gente. */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: TITLE,
  description: FAQ_DESCRIPTION,
  alternates: { canonical: '/faq' },
  robots: { index: true, follow: true },
  openGraph: { title: TITLE, description: FAQ_DESCRIPTION, url: '/faq', locale: 'pt_AO', type: 'website', siteName: 'Kixi' },
  twitter: { card: 'summary_large_image', title: TITLE, description: FAQ_DESCRIPTION },
};

export default function Faq() {
  return (
    <div className="wrap">
      <a href="#conteudo" className="skip">Saltar para o conteúdo</a>
      <Header />
      <JsonLd nodes={[webPageLd(TITLE, '/faq', FAQ_DESCRIPTION), faqPageLd('/faq')]} />
      <main id="conteudo" tabIndex={-1} className="lp-stack trust">
        <h1>{FAQ_TITLE}</h1>
        <p>{FAQ_DESCRIPTION}</p>
        {faqGroups().map((g) => (
          <section key={g.slug} aria-labelledby={`faq-${g.slug}`}>
            <h2 id={`faq-${g.slug}`}>{g.group}</h2>
            {g.items.map((i) => (
              <div key={i.q}>
                <h3>{i.q}</h3>
                <p>{i.a}</p>
              </div>
            ))}
          </section>
        ))}
        <h2>Não encontraste a tua pergunta?</h2>
        <p className="actions">
          <Link href="/contact" className="kx-btn kx-btn--lg">
            <span className="kx-btn__label">Falar connosco</span>
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
