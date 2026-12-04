import { Logo } from '@/components/kixi';
import { CookieSettings } from '@/components/consent/CookieSettings';
import { CONTACT_EMAIL, LOGIN_URL, MANAGER_URL, TRUST_LINKS } from '@/lib/content';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer__in">
        <Logo size={28} wordmark />
        <p className="footer__lead">Feito por alunos do ITEL, para alunos.</p>
        <nav aria-label="Rodapé" className="footer__nav">
          {TRUST_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
          <a href="/privacidade">Privacidade</a>
          <a href="/cookies">Cookies</a>
          <CookieSettings />
          <a href="/doar">Doar um enunciado</a>
          <a href={LOGIN_URL}>Entrar</a>
          <a href={MANAGER_URL}>Entrar no gestor</a>
        </nav>
        {CONTACT_EMAIL ? <p className="footer__contact">Contacto: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p> : null}
        <p className="footer__copy">© 2026 @creativemode</p>
      </div>
    </footer>
  );
}
