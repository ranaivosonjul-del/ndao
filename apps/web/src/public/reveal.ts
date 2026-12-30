import type { Directive } from 'vue';

/** Fait apparaître un bloc quand il entre à l'écran ; `v-reveal="i"` décale les blocs voisins. */
export const vReveal: Directive<HTMLElement, number | undefined> = {
  mounted(el, { value }) {
    // Sans animation souhaitée (ou sans observateur), le bloc reste simplement visible.
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add('reveal');
    el.style.setProperty('--delay', `${Math.min(value ?? 0, 5) * 90}ms`);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      el.classList.add('shown');
      observer.disconnect();
    });
    observer.observe(el);
  },
};
