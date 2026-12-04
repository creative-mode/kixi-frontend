'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

const reduzido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Entrada suave ao descer a página. O servidor devolve o conteúdo já visível (sem JS ou com movimento
 * reduzido nada muda); só o que está abaixo do primeiro ecrã é escondido pelo cliente e mostrado, uma vez,
 * quando entra no ecrã. Só opacidade e transform: não mexe no layout.
 */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduzido() || !('IntersectionObserver' in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.classList.add('rv--wait');
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { el.classList.add('rv--in'); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`rv ${className}`.trim()} style={{ '--d': `${delay}ms` } as CSSProperties}>{children}</div>;
}

/** Parallax muito leve: o recorte desloca-se até 10 px com o scroll. Desligado com movimento reduzido. */
export function Parallax({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduzido()) return;
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight));
      el.style.transform = `translate3d(0, ${(t * 10).toFixed(1)}px, 0)`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return <div ref={ref} className={`par ${className}`.trim()}>{children}</div>;
}

/** Número que sobe até ao valor final quando entra no ecrã, uma só vez. O HTML do servidor já traz o valor final. */
export function CountUp({ valor, prefixo = '', className = '' }: { valor: number; prefixo?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduzido() || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const t0 = performance.now();
      const dur = 1100;
      const passo = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        el.textContent = `${prefixo}${Math.round(valor * (1 - Math.pow(1 - p, 3)))}`;
        if (p < 1) requestAnimationFrame(passo);
      };
      el.textContent = `${prefixo}0`;
      requestAnimationFrame(passo);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [valor, prefixo]);
  return <span ref={ref} className={className}>{`${prefixo}${valor}`}</span>;
}
