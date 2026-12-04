'use client';

import { useEffect } from 'react';

/**
 * Animações ligadas ao scroll (GSAP + ScrollTrigger + MorphSVG). Ver PLANO-LANDING.md.
 *
 * - O HTML do servidor já traz tudo no estado final; este componente só prepara o estado inicial do que está
 *   abaixo do primeiro ecrã e anima até lá. Sem JS, ou com `prefers-reduced-motion: reduce`, nada corre.
 * - O GSAP entra por `import()` quando alguém começa a descer (ou ao fim de 6 s): fica fora do LCP e do arranque.
 * - Só `transform`, `opacity` e `clip-path`; no telemóvel (< 960 px) não há morph, parallax nem cenas com scrub.
 */
export function Scroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let parado = false;
    let desfazer: (() => void) | undefined;
    let ocioso = 0;

    const arrancar = async () => {
      // Cada módulo numa tarefa própria, com uma pausa entre eles: o fio principal nunca fica preso numa só tarefa longa.
      const pausa = () => new Promise<void>((r) => window.setTimeout(r, 0));
      const { gsap } = await import('gsap');
      await pausa();
      const { ScrollTrigger } = await import('gsap/ScrollTrigger');
      await pausa();
      const { MorphSVGPlugin } = await import('gsap/MorphSVGPlugin');
      await pausa();
      if (parado) return;
      gsap.registerPlugin(ScrollTrigger, MorphSVGPlugin);

      const q = <T extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<T>(sel);
      /** Só se esconde para animar o que está abaixo do primeiro ecrã: o que já se vê fica como está. */
      const abaixo = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.9;
      const uma = { once: true } as const;

      // Quatro grupos, cada um na sua tarefa: a preparação dos gatilhos não prende o fio principal.
      const mms: ReturnType<typeof gsap.matchMedia>[] = [];
      const grupo = async (fn: (grande: boolean) => void) => {
        const mm = gsap.matchMedia();
        mms.push(mm);
        mm.add({ ok: '(prefers-reduced-motion: no-preference)', grande: '(min-width: 960px)' }, (ctx) => { fn(Boolean(ctx.conditions?.grande)); });
        await pausa();
      };
      await grupo((grande) => {

        // Herói: o recorte afasta-se e esmorece ao sair do ecrã.
        if (grande) {
          q('.hero [data-stage-par]').forEach((el) => gsap.to(el, {
            y: -36, opacity: 0.35, ease: 'none',
            scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
          }));
        }

        // Percurso do aluno: a linha desenha-se, as paragens acendem e os fragmentos do ecrã revelam-se.
        const trilho = q('.percurso__line')[0];
        if (trilho) {
          gsap.fromTo(trilho, { scaleY: 0 }, {
            scaleY: 1, ease: 'none', transformOrigin: 'top',
            scrollTrigger: { trigger: '.percurso__lista', start: 'top 70%', end: 'bottom 60%', scrub: true },
          });
        }
        q('.estacao').forEach((el) => {
          const no = el.querySelector('.estacao__no');
          const txt = el.querySelector('.estacao__txt');
          const frag = el.querySelector('.estacao__frag');
          if (!abaixo(el)) return;
          const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 78%', ...uma } });
          if (txt) tl.from(txt, { y: 28, opacity: 0, duration: 0.7, ease: 'power3.out' }, 0);
          if (no) tl.from(no, { scale: 0.3, opacity: 0, duration: 0.5, ease: 'back.out(2)' }, 0);
          if (frag) tl.from(frag, { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'power2.inOut' }, 0.15);
        });
      });
      await grupo((grande) => {
        // Formas orgânicas: o contorno parte da forma da secção anterior e transforma-se na sua; a pessoa sobe de dentro dela.
        q<SVGPathElement>('.stage__shape path').forEach((path) => {
          const el = path.closest('.stage-par');
          if (!el || !abaixo(el)) return;
          const final = path.dataset.final ?? '';
          const de = path.dataset.from;
          const pessoa = el.querySelector('.stage__cut');
          const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 82%', ...uma } });
          if (grande && de) {
            gsap.set(path, { attr: { d: de } });
            tl.to(path, { morphSVG: final, duration: 1.2, ease: 'power2.inOut' }, 0);
          } else {
            tl.from(path, { scale: 0.85, transformOrigin: '50% 100%', opacity: 0, duration: 0.7, ease: 'power2.out' }, 0);
          }
          if (pessoa) tl.from(pessoa, { yPercent: 14, opacity: 0, duration: 0.9, ease: 'power3.out' }, 0.25);
        });
        if (grande) {
          q('#alunos .stage__cut, #escolas .stage__cut').forEach((img) => gsap.to(img, {
            yPercent: -2.5, ease: 'none',
            scrollTrigger: { trigger: img, start: 'top bottom', end: 'bottom top', scrub: true },
          }));
        }
      });
      await grupo((grande) => {
        // Frases-âncora: passam do cinzento de leitura (contraste AA) ao tom de título, uma a uma.
        const raiz = getComputedStyle(document.documentElement);
        const apagado = raiz.getPropertyValue('--muted-foreground').trim() || '#617066';
        const tinta = raiz.getPropertyValue('--foreground').trim() || '#121c15';
        q('.frase').forEach((el) => {
          if (!abaixo(el)) return;
          gsap.fromTo(el, { color: apagado }, {
            color: tinta, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top 82%', end: 'top 52%', scrub: true },
          });
        });

        // Cenas para as escolas: entram ao chegar perto do centro (no telemóvel, ao aparecer). Só se escondem do
        // todo (opacidade 0) até entrarem, nunca a meia opacidade: o texto em repouso tem sempre contraste.
        q('.cena').forEach((el) => {
          if (!abaixo(el)) return;
          if (grande) {
            gsap.fromTo(el, { opacity: 0, y: 24 }, {
              opacity: 1, y: 0, ease: 'none',
              scrollTrigger: { trigger: el, start: 'top 88%', end: 'top 62%', scrub: true },
            });
          } else {
            gsap.from(el, { y: 24, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', ...uma } });
          }
        });
      });
      await grupo((grande) => {
        // Números: contam até ao valor final quando entram no ecrã, uma vez.
        q('[data-count]').forEach((el) => {
          if (!abaixo(el)) return;
          const alvo = Number(el.dataset.count);
          const prefixo = el.dataset.prefix ?? '';
          const sufixo = el.dataset.suffix ?? '';
          const o = { v: 0 };
          el.textContent = `${prefixo}0${sufixo}`;
          gsap.to(o, {
            v: alvo, duration: 1.4, ease: 'power3.out',
            onUpdate: () => { el.textContent = `${prefixo}${Math.round(o.v)}${sufixo}`; },
            onComplete: () => { el.textContent = `${prefixo}${alvo}${sufixo}`; },
            scrollTrigger: { trigger: el, start: 'top 85%', ...uma },
          });
        });

        // Planos e chamada final.
        const linhas = q('.planos__tabela tbody tr');
        if (linhas.length && abaixo(linhas[0])) {
          gsap.from(linhas, { y: 14, opacity: 0, duration: 0.6, stagger: 0.07, ease: 'power2.out', scrollTrigger: { trigger: '.planos__tabela', start: 'top 82%', ...uma } });
        }
        const fim = q('.final h2, .final .sec__sub, .final .actions');
        if (fim.length && abaixo(fim[0])) {
          gsap.from(fim, { y: 22, opacity: 0, duration: 0.7, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.final', start: 'top 75%', ...uma } });
        }
      });

      // Os gatilhos dependem do layout: recalculam quando as fontes e as imagens chegam.
      let t = 0;
      const refrescar = () => { window.clearTimeout(t); t = window.setTimeout(() => ScrollTrigger.refresh(), 150); };
      void document.fonts?.ready.then(refrescar);
      const imgs = Array.from(document.images).filter((i) => !i.complete);
      imgs.forEach((i) => i.addEventListener('load', refrescar, { once: true }));
      desfazer = () => {
        window.clearTimeout(t);
        imgs.forEach((i) => i.removeEventListener('load', refrescar));
        mms.forEach((m) => m.revert());
        ScrollTrigger.getAll().forEach((s) => s.kill());
      };
    };

    // O GSAP só se carrega quando alguém começa a descer (ou ao fim de 6 s): fica fora do arranque da página.
    const eventos = ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    const quando = () => {
      eventos.forEach((e) => window.removeEventListener(e, quando));
      window.clearTimeout(ocioso);
      void arrancar();
    };
    eventos.forEach((e) => window.addEventListener(e, quando, { passive: true, once: true }));
    ocioso = window.setTimeout(quando, 6000);

    return () => {
      parado = true;
      eventos.forEach((e) => window.removeEventListener(e, quando));
      window.clearTimeout(ocioso);
      desfazer?.();
    };
  }, []);
  return null;
}
