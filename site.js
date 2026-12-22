(() => {
  const themeButton = document.getElementById('theme');
  const clock = document.getElementById('clock');
  const canvas = document.getElementById('art');
  const themeKey = 'shreyas-theme';
  const artworkWidth = 270;
  const artworkHeight = 153;
  let skyline;

  try {
    document.body.classList.toggle('dark', localStorage.getItem(themeKey) === 'dark');
  } catch {
    // The controls still work when the browser blocks storage.
  }

  function updateThemeLabel() {
    const label = document.body.classList.contains('dark') ? 'Switch to light mode' : 'Switch to dark mode';
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
  }

  // The new theme opens as a circle from the middle of the icon. Browsers without view
  // transitions, and visitors who prefer reduced motion, get the plain switch.
  let spread = null;
  function spreadFromIcon(change) {
    const root = document.documentElement;
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    root.classList.add('theme-spread');
    const transition = spread = document.startViewTransition(change);
    transition.ready.then(() => {
      // Measured inside the transition: on phones its origin can sit behind the address bar.
      const icon = getComputedStyle(root, '::view-transition-group(theme-icon)');
      const page = getComputedStyle(root, '::view-transition');
      const at = new DOMMatrix(icon.transform);
      const x = at.e + parseFloat(icon.width) / 2;
      const y = at.f + parseFloat(icon.height) / 2;
      const width = parseFloat(page.width);
      const height = parseFloat(page.height);
      const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 2;
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 950, easing: 'cubic-bezier(.5, 0, .35, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {}); // skipped, for example by a second click: the theme has still changed
    transition.finished.finally(() => { if (spread === transition) root.classList.remove('theme-spread'); });
  }

  if (themeButton) {
    updateThemeLabel();
    themeButton.addEventListener('click', () => spreadFromIcon(() => {
      const dark = document.body.classList.toggle('dark');
      try {
        localStorage.setItem(themeKey, dark ? 'dark' : 'light');
      } catch {
        // A storage restriction should not interrupt the theme change.
      }
      updateThemeLabel();
      drawSkyline();
    }));
  }

  if (clock) {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const tick = () => { clock.textContent = 'Jaipur ' + formatter.format(new Date()); };
    tick();
    setInterval(tick, 30000);
  }

  function noise(x, y) {
    let seed = (x * 374761393 + y * 668265263) >>> 0;
    seed = Math.imul(seed ^ (seed >>> 13), 1274126177);
    return ((seed ^ (seed >>> 16)) >>> 0) / 4294967295;
  }

  function createSkyline() {
    const source = document.createElement('canvas');
    source.width = artworkWidth;
    source.height = artworkHeight;
    const context = source.getContext('2d');
    if (!context) return null;

    const sky = context.createLinearGradient(0, 0, 0, artworkHeight);
    sky.addColorStop(0, '#fff');
    sky.addColorStop(.52, '#d4d4d4');
    sky.addColorStop(.53, '#aaa');
    sky.addColorStop(1, '#333');
    context.fillStyle = sky;
    context.fillRect(0, 0, artworkWidth, artworkHeight);

    context.fillStyle = '#a1a1a1';
    context.beginPath();
    context.moveTo(0, 69);
    for (let x = 0; x <= artworkWidth; x += 5) {
      context.lineTo(x, 68 + Math.sin(x * .025) * 5 + Math.sin(x * .08) * 2);
    }
    context.lineTo(artworkWidth, 97);
    context.lineTo(0, 97);
    context.fill();

    context.fillStyle = '#464646';
    context.fillRect(0, 88, artworkWidth, 3);
    context.fillRect(142, 57, 65, 34);
    context.fillRect(150, 53, 48, 5);
    context.fillRect(157, 46, 34, 8);
    context.fillRect(164, 40, 20, 7);
    context.fillRect(171, 32, 6, 9);
    for (let i = 0; i < 5; i++) {
      context.fillStyle = '#ccc';
      context.fillRect(148 + i * 12, 70, 5, 11);
      context.fillStyle = '#222';
      context.fillRect(148 + i * 12, 79, 5, 12);
    }
    context.fillStyle = '#292929';
    context.fillRect(0, 92, artworkWidth, 5);

    for (let y = 99; y < artworkHeight; y++) {
      for (let x = 0; x < artworkWidth; x++) {
        const shade = Math.min(255, 42 + (y - 99) * 1.4 + noise(x, y) * 94 + Math.sin(x * .11 + y * .06) * 30);
        context.fillStyle = `rgb(${shade},${shade},${shade})`;
        context.fillRect(x, y, 1, 1);
      }
    }

    context.strokeStyle = '#dedede';
    for (let i = 0; i < 12; i++) {
      const y = 101 + i * 4.2;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(65, y - 12, 145, y + 15, 270, y - 5);
      context.stroke();
    }
    context.strokeStyle = '#191919';
    for (let i = 0; i < 18; i++) {
      const y = 99 + i * 3.1;
      const x = noise(i, 8) * 230;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 5 + noise(i, 4) * 24, y);
      context.stroke();
    }

    // Keep the dither pattern for theme switches. Only its colors change.
    const pixels = context.getImageData(0, 0, artworkWidth, artworkHeight).data;
    const matrix = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const dots = [];
    for (let y = 0; y < artworkHeight; y++) {
      for (let x = 0; x < artworkWidth; x++) {
        const pixel = y * artworkWidth + x;
        if (pixels[pixel * 4] < 128 + (matrix[y % 4][x % 4] - 7.5) * 11) {
          dots.push(pixel);
        }
      }
    }
    return dots;
  }

  function drawSkyline() {
    const context = canvas?.getContext('2d');
    if (!context) return;
    skyline ??= createSkyline();
    if (!skyline) return;

    const dark = document.body.classList.contains('dark');
    const background = dark ? '#0e0e0e' : '#fff';
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = dark ? '#eee' : '#111';
    for (const pixel of skyline) {
      const x = pixel % artworkWidth;
      const y = Math.floor(pixel / artworkWidth);
      context.fillRect(x * 2, y * 2, 2, 2);
    }

    const fade = context.createLinearGradient(0, 264, 0, canvas.height);
    fade.addColorStop(0, dark ? 'rgba(14,14,14,0)' : 'rgba(255,255,255,0)');
    fade.addColorStop(1, background);
    context.fillStyle = fade;
    context.fillRect(0, 264, canvas.width, canvas.height - 264);
  }

  drawSkyline();
})();
