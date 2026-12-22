# Shreyas Singh — Portfolio

A static, responsive portfolio customized with Shreyas Singh's verified projects, experience, contact links, and supplied résumé. The black-and-white editorial layout; the Jaipur illustration is original canvas artwork.

## Preview

Run a local server in this directory and open the address it prints:

    python -m http.server 8000

No build step is required. The site contains a home page, writing index, two project writeups, a local-time clock, and a saved light/dark preference.

## Add a design

Each piece on `/design/` is a normal page in its own folder.

1. Put the page in `design/<name>/index.html`. Use lowercase letters, numbers and hyphens for the name, and root-relative paths (`/design/<name>/file.js`) for its files.
2. Add a 1600 × 900 screenshot as `design/<name>/preview.webp`.
3. In `design/index.html`, copy the `<article class="work">` block to where it should appear in `.works` and change the paths, title, date and text.
4. Add the page to `sitemap.xml` and `llms.txt`.

On desktop the preview runs the real page in a 1280 × 720 frame. One runs at a time: the one scrolled to, or the one being hovered. For a page that scrolls, add `data-bottom` next to `data-live`: the preview then shows the bottom of the page and a click opens it from the top. A page that needs time to draw can set `window.previewReady` to a promise, and the still stays up until it resolves. Phones and visitors who prefer reduced motion see the screenshot. For a design hosted elsewhere, link to its URL and leave out `data-live`. Links inside a piece that should leave the preview need `target="_top"`.

Vercel's CDN serves everything, and browsers keep the images and scripts inside each `design/<name>/` folder for a day. When one of those files changes, add or raise a version where it is used (`scene.js?v=2`) so returning visitors get it at once. Below the first row, give images `loading="lazy"`.

## The mascot

The hero on `/design/` is drawn live by `design/mascot/mascot.js` from three layers cut out of the original artwork: the letters, him, and his smoking arm. The images store where the ink is, not its colour, so the drawing follows the site theme. `still.webp` is the plain drawing, shown when WebGL isn't available.

To teach him something new, add an entry to `ACTS` in `mascot.js`, then try it from the browser console with `mascot.do('name')`. The hero runs at half speed once most of it has scrolled away, stops when it is out of view, drops to 30 frames a second on slow machines (never to a lower resolution, which would blur the pen lines), and stays still for visitors who prefer reduced motion. After changing `mascot.js` or a layer, raise the `?v=` numbers in `design/index.html` and `VERSION` in `mascot.js`.

## Publish

Vercel deploys `main` as a static site at [shrys.fyi](https://shrys.fyi/). The production redirects in `vercel.json` move the former Vercel hostname and duplicate page paths to the canonical URLs. The résumé buttons open `/resume/`, which shows `cv.pdf`, or the image `resume/resume.webp` on phones and in browsers without a PDF viewer. To update the résumé, replace both files. Both are excluded from search indexing.

When adding a public page, set its absolute `https://shrys.fyi` canonical URL, use the same URL in Open Graph metadata, and add it to `sitemap.xml`. Link to the canonical path from the site. The articles use the same author identifier as the homepage (`https://shrys.fyi/#person`).

Keep the root `llms.txt` guide aligned with the portfolio’s public pages, project source links, and profiles. Each HTML page links to it with `rel="describedby"`.

## Content notes

Project details come from Shreyas's supplied résumé, public GitHub profile, and LinkedIn posts/screenshots he supplied. JanSamadhan's status is described as selected for ministry review, not adopted or deployed by government. The DQN benchmark is scoped to its reported Zipfian simulator workload. The phone number appears only in the résumé itself, not in the page text.

The site uses its own HTML, CSS, JavaScript and artwork.
