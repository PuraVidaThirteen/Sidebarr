/// <reference types="node" />
/**
 * Writes standalone HTML drop-ins for puravidasoftware.tech.
 * Run: node --experimental-strip-types scripts/export-legal-html.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PRIVACY_URL, TERMS_URL } from '../src/constants/legal';
import { PRIVACY_DOC, TERMS_DOC, type LegalDocument } from '../src/constants/legal-docs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'legal');

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderPage(doc: LegalDocument, other: { label: string; href: string }) {
  const sections = doc.sections
    .map(
      (section) => `
      <section>
        <h2>${escapeHtml(section.heading)}</h2>
        ${section.body.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n        ')}
      </section>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(doc.title)} · PuraVidaSoftware</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #14151A;
      background: #FBFBFD;
      line-height: 1.6;
    }
    header {
      background: #5B5BD6;
      color: #fff;
      padding: 28px 24px;
    }
    header a { color: #fff; text-decoration: none; font-weight: 600; }
    header p { margin: 8px 0 0; opacity: 0.85; font-size: 14px; }
    main { max-width: 720px; margin: 0 auto; padding: 40px 24px 80px; }
    h1 { font-size: 32px; line-height: 1.2; margin: 0 0 8px; }
    .updated { color: #8B909B; font-size: 14px; margin-bottom: 24px; }
    h2 { font-size: 18px; margin: 32px 0 8px; }
    p { color: #5B606B; margin: 0 0 12px; }
    footer {
      margin-top: 48px;
      padding-top: 24px;
      border-top: 1px solid #E7E8EE;
      font-size: 14px;
      color: #8B909B;
    }
    footer a { color: #5B5BD6; }
  </style>
</head>
<body>
  <header>
    <a href="https://www.puravidasoftware.tech">PuraVidaSoftware</a>
    <p>Sidebarr</p>
  </header>
  <main>
    <h1>${escapeHtml(doc.title)}</h1>
    <p class="updated">Last updated: ${escapeHtml(doc.updated)}</p>
    <p>${escapeHtml(doc.intro)}</p>
    ${sections}
    <footer>
      <p><a href="${other.href}">${escapeHtml(other.label)}</a></p>
      <p>PuraVidaSoftware, LLC · Florida, USA</p>
    </footer>
  </main>
</body>
</html>
`;
}

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'gathering-terms-of-service.html'),
  renderPage(TERMS_DOC, { label: 'Privacy Policy', href: PRIVACY_URL }),
);
writeFileSync(
  join(outDir, 'gathering-privacy-policy.html'),
  renderPage(PRIVACY_DOC, { label: 'Terms of Service', href: TERMS_URL }),
);
console.log('Wrote legal/gathering-terms-of-service.html');
console.log('Wrote legal/gathering-privacy-policy.html');
