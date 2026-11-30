# Shreyas Singh — Portfolio

A static, responsive portfolio customized with Shreyas Singh's verified projects, experience, contact links, and supplied résumé. The black-and-white editorial layout; the Jaipur illustration is original canvas artwork.

## Preview

Run a local server in this directory and open the address it prints:

    python -m http.server 8000

No build step is required. The site contains a home page, writing index, two project writeups, a local-time clock, and a saved light/dark preference.

## Publish

Vercel deploys `main` as a static site at [shrys.fyi](https://shrys.fyi/). The production redirects in `vercel.json` move the former Vercel hostname and duplicate page paths to the canonical URLs. The résumé buttons open `/resume/`, which embeds the Google Drive viewer. `cv.pdf` remains available as a standalone copy and is excluded from search indexing.

When adding a public page, set its absolute `https://shrys.fyi` canonical URL, use the same URL in Open Graph metadata, and add it to `sitemap.xml`. Link to the canonical path from the site. The articles use the same author identifier as the homepage (`https://shrys.fyi/#person`).

Keep the root `llms.txt` guide aligned with the portfolio’s public pages, project source links, and profiles. Each HTML page links to it with `rel="describedby"`.

## Content notes

Project details come from Shreyas's supplied résumé, public GitHub profile, and LinkedIn posts/screenshots he supplied. JanSamadhan's status is described as recommended for government evaluation, not adopted or deployed by government. The DQN benchmark is scoped to its reported Zipfian simulator workload. The site does not display the phone number from the résumé.

The site uses its own HTML, CSS, JavaScript and artwork.
