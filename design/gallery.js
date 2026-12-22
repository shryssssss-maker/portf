// Runs one design at a time inside its preview: the one scrolled to, or the one being
// hovered. Several at once would make scrolling stutter. The still image underneath
// is what phones, slow connections and reduced-motion visitors get.
(() => {
  const FRAME_WIDTH = 1280;
  const SETTLE = 200; // ms without scrolling before a design starts
  const roomy = matchMedia('(hover: hover) and (min-width: 701px)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const previews = [...document.querySelectorAll('.preview[data-live]')];
  const canRun = () => roomy.matches && !calm.matches && !navigator.connection?.saveData;

  function fit(preview) {
    const frame = preview.querySelector('iframe');
    if (frame) frame.style.transform = `scale(${preview.clientWidth / FRAME_WIDTH})`;
  }

  // Opens a tall page at its last screen. These frames ignore the pointer, so the wheel
  // keeps moving the gallery and a click opens the page.
  function showBottom(frame) {
    const view = frame.contentWindow;
    view.scrollTo({ top: view.document.documentElement.scrollHeight, behavior: 'instant' });
  }

  function start(preview) {
    if (preview.querySelector('iframe')) return;
    const frame = document.createElement('iframe');
    frame.title = 'Live preview';
    frame.tabIndex = -1;
    frame.addEventListener('load', () => {
      if ('bottom' in preview.dataset) showBottom(frame);
      // A page can ask for time to finish drawing by exposing a `previewReady` promise.
      Promise.resolve(frame.contentWindow.previewReady).then(() => frame.classList.add('live'));
    });
    frame.src = preview.dataset.live;
    preview.append(frame);
    fit(preview);
  }

  function stop(preview) {
    preview.querySelector('iframe')?.remove();
  }

  const shown = new Map(); // preview -> how much of it is on screen, 0 to 1
  let active = null;

  function run(preview) {
    if (preview === active) return;
    if (active) stop(active);
    active = preview;
    settle();
  }

  // Starting a design is the heavy part, so wait until the page has stopped moving.
  // Closing the last design can freeze the page long enough for the timer to run out mid-scroll,
  // so give a late scroll event two frames to arrive before starting.
  let turn = 0;
  function settle() {
    const mine = ++turn;
    if (!active || active.querySelector('iframe')) return;
    const go = () => { if (mine === turn && active) start(active); };
    setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(go)), SETTLE);
  }
  addEventListener('scroll', settle, { passive: true });

  // Keep the current design while at least half of it shows, then hand over to the most
  // visible one. With no successor it stays until it has scrolled away.
  function choose() {
    if (!canRun()) return run(null);
    if (shown.get(active) >= .5) return;
    const [next] = previews
      .filter((preview) => shown.get(preview) >= .5)
      .sort((a, b) => shown.get(b) - shown.get(a));
    run(next ?? (shown.get(active) > 0 ? active : null));
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) shown.set(target, intersectionRatio);
    choose();
  }, { threshold: [0, .25, .5, .75, 1] });
  const resizer = new ResizeObserver((entries) => entries.forEach(({ target }) => fit(target)));

  for (const preview of previews) {
    observer.observe(preview);
    resizer.observe(preview);
    preview.addEventListener('pointerenter', () => canRun() && run(preview));
  }
  for (const query of [roomy, calm]) query.addEventListener('change', choose);
})();
