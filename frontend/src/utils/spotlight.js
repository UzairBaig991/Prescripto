/**
 * Feeds the pointer position to `.fx-card` elements as --mx / --my so their CSS
 * glow can follow it. One passive listener serves every card on the page.
 * Returns a cleanup function.
 */
export const startSpotlight = () => {
  if (!window.matchMedia('(hover: hover)').matches) return () => {};
  let frame = 0;
  const onMove = (event) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const card = event.target?.closest?.('.fx-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  };
  document.addEventListener('pointermove', onMove, { passive: true });
  return () => {
    document.removeEventListener('pointermove', onMove);
    if (frame) cancelAnimationFrame(frame);
  };
};
