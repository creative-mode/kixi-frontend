import { Logo } from '@/components/kixi';

/** Esqueleto da landing: cabeçalho e herói (texto e fotografia), com o Skeleton do design system. */
export default function Loading() {
  return (
    <>
      <header className="site-header">
        <div className="wrap site-header__in">
          <span className="site-header__logo"><Logo size={28} wordmark /></span>
          <span className="site-header__nav" aria-hidden="true">
            <i className="lp-sk" style={{ width: 96, height: 14 }} /><i className="lp-sk" style={{ width: 88, height: 14 }} /><i className="lp-sk" style={{ width: 160, height: 14 }} />
          </span>
          <span className="site-header__actions" aria-hidden="true">
            <i className="lp-sk" style={{ width: 72, height: 34 }} /><i className="lp-sk" style={{ width: 104, height: 34 }} />
          </span>
        </div>
      </header>
      <main role="status" aria-label="A carregar">
        <section className="hero" aria-hidden="true">
          <div className="wrap g12">
            <div className="hero__copy" style={{ display: 'grid', gap: 16, width: '100%' }}>
              <i className="lp-sk" style={{ width: 'min(520px, 92%)', height: 'clamp(36px, 5vw, 56px)' }} />
              <i className="lp-sk" style={{ width: 'min(400px, 70%)', height: 'clamp(36px, 5vw, 56px)' }} />
              <i className="lp-sk" style={{ width: 'min(440px, 86%)', height: 18, marginTop: 4 }} />
              <span style={{ display: 'flex', gap: 12, marginTop: 16 }}>
                <i className="lp-sk" style={{ width: 176, height: 50 }} /><i className="lp-sk" style={{ width: 208, height: 50 }} />
              </span>
            </div>
            <i className="lp-sk lp-sk-photo hero__stage" />
          </div>
        </section>
      </main>
    </>
  );
}
