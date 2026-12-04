import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { Audiences } from '@/components/sections/Audiences';
import { Escolas } from '@/components/sections/Escolas';
import { Scroll } from '@/components/Scroll';
import { Final } from '@/components/sections/Final';
import { Footer } from '@/components/sections/Footer';
import { Header } from '@/components/sections/Header';
import { Porque } from '@/components/sections/Porque';
import { Hero } from '@/components/sections/Hero';
import { Flow } from '@/components/sections/Flow';
import { organizationLd, serviceLd, webPageLd, webSiteLd } from '@/lib/structured-data';

const OG_IMAGE = { url: '/opengraph-image', width: 1200, height: 630, alt: 'Kixi: simulações de provas reais da escola, correção com explicação e salas de prova.' };
const TITLE = 'Kixi · Treina com as provas reais da tua escola';
const DESCRIPTION =
  'Treina com as provas reais da tua escola, recebe a correção com explicação e faz a prova na sala. Para alunos, professores e escolas de Angola.';

/** #764: reavaliado e mantido dinâmico. A raiz varia com o cookie de sessão (o
 *  proxy redireciona quem tem sessão) e o `Vary: Cookie` que o diria não sobrevive
 *  à renderização — uma página estática/ISR com `s-maxage` deixaria uma cache
 *  partilhada servir a landing a quem já tem sessão. Enquanto o Caddy da frente
 *  não fizer cache, o custo é um render por pedido. */
export const dynamic = 'force-dynamic';

/** `twitter` repetir-se aqui é o que impede que o layout o ponha de fora: o Next
 *  substitui os campos do pai em vez de os juntar, e sem isto a raiz fica sem
 *  `twitter:card` nenhum. */
export const metadata: Metadata = {
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  openGraph: { images: [OG_IMAGE], title: TITLE, description: DESCRIPTION, url: '/', locale: 'pt_AO', type: 'website', siteName: 'Kixi' },
  twitter: { card: 'summary_large_image', images: [OG_IMAGE.url], title: TITLE, description: DESCRIPTION },
};

export default function Landing() {
  return (
    <>
      <JsonLd nodes={[organizationLd(), webSiteLd(), webPageLd(TITLE, '/', DESCRIPTION), serviceLd()]} />
      <a href="#conteudo" className="skip">Saltar para o conteúdo</a>
      <Header />
      <main id="conteudo" tabIndex={-1}>
        <Hero />
        <Porque />
        <Flow />
        <Audiences />
        <Escolas />
        <Final />
      </main>
      <Footer />
      <Scroll />
    </>
  );
}
