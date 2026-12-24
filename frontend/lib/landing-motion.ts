/** Reveal sections on entry without changing their alignment or scroll position. */
export function attachLandingMotion(root: HTMLElement) {
  if (!("IntersectionObserver" in window)) return () => {};
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reveals = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
  let frame = 0;
  const draw = () => {
    frame = 0;
    if (document.hidden || preference.matches) return;
    const height = window.innerHeight;
    const page = Math.max(1, document.documentElement.scrollHeight - height);
    root.style.setProperty(
      "--reading-progress",
      String(Math.min(1, window.scrollY / page)),
    );
  };
  const schedule = () => {
    if (!frame && !document.hidden && !preference.matches)
      frame = requestAnimationFrame(draw);
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).dataset.revealed = "true";
          observer.unobserve(entry.target);
        }
    },
    { threshold: 0.12, rootMargin: "0px 0px -24px 0px" },
  );
  for (const reveal of reveals) {
    if (
      reveal.getBoundingClientRect().top < window.innerHeight * 0.96 &&
      reveal.getBoundingClientRect().height > 0
    )
      reveal.dataset.revealed = "true";
    observer.observe(reveal);
  }
  const change = () => {
    root.dataset.scrollMotion = String(!preference.matches);
    if (preference.matches) {
      for (const reveal of reveals) reveal.dataset.revealed = "true";
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    } else schedule();
  };
  const focus = (event: FocusEvent) => {
    if (event.target instanceof Element) {
      const element = event.target.closest<HTMLElement>("[data-reveal]");
      if (element) element.dataset.revealed = "true";
    }
  };
  root.dataset.motionReady = "true";
  change();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  document.addEventListener("visibilitychange", schedule);
  root.addEventListener("focusin", focus);
  preference.addEventListener("change", change);
  return () => {
    if (frame) cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    document.removeEventListener("visibilitychange", schedule);
    root.removeEventListener("focusin", focus);
    preference.removeEventListener("change", change);
    delete root.dataset.motionReady;
    delete root.dataset.scrollMotion;
  };
}
