// Runs each design inside its preview while it is on screen. The still image underneath
// is what phones, slow connections and reduced-motion visitors get.
(() => {
  const FRAME_WIDTH = 1280;
  const roomy = matchMedia('(hover: hover) and (min-width: 701px)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const previews = [...document.querySelectorAll('.preview[data-live]')];
  const canRun = () => roomy.matches && !calm.matches && !navigator.connection?.saveData;

  function fit(preview) {
    const frame = preview.querySelector('iframe');
    if (frame) frame.style.transform = `scale(${preview.clientWidth / FRAME_WIDTH})`;
  }

  function start(preview) {
    if (preview.querySelector('iframe')) return;
    const frame = document.createElement('iframe');
    frame.title = 'Live preview';
    frame.tabIndex = -1;
    frame.addEventListener('load', () => frame.classList.add('live'));
    frame.src = preview.dataset.live;
    preview.append(frame);
    fit(preview);
  }

  function stop(preview) {
    preview.querySelector('iframe')?.remove();
  }

  const visible = new Set();
  const update = (preview) => (visible.has(preview) && canRun() ? start(preview) : stop(preview));

  // Start when half of a preview is showing, stop once it has scrolled away.
  const observer = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio >= .5) visible.add(target);
      else if (intersectionRatio === 0) visible.delete(target);
      update(target);
    }
  }, { threshold: [0, .5] });
  const resizer = new ResizeObserver((entries) => entries.forEach(({ target }) => fit(target)));

  for (const preview of previews) {
    observer.observe(preview);
    resizer.observe(preview);
  }
  for (const query of [roomy, calm]) query.addEventListener('change', () => previews.forEach(update));
})();
