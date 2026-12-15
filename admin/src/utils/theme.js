import { flushSync } from 'react-dom';

/**
 * Run a light/dark switch with the new theme spreading out from the button.
 * Browsers without View Transitions get the CSS cross-fade, and people who
 * prefer reduced motion get an instant change.
 * @param {Element|null} origin element the circle grows from
 * @param {() => void} update state update that changes the theme
 */
export const runThemeTransition = (origin, update) => {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    update();
    return;
  }

  if (!document.startViewTransition) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 350);
    update();
    return;
  }

  const rect = origin?.getBoundingClientRect();
  if (rect) {
    root.style.setProperty('--tx', `${Math.round(rect.left + rect.width / 2)}px`);
    root.style.setProperty('--ty', `${Math.round(rect.top + rect.height / 2)}px`);
  }
  root.classList.add('theme-wipe');
  const transition = document.startViewTransition(() => flushSync(update));
  transition.finished.catch(() => {}).finally(() => root.classList.remove('theme-wipe'));
};
