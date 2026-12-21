# Paper and abstract templates, filled from a registration

A static site (no server logic, no dependencies to install) that fills the **Paper** and **Conference abstract** Word templates from an OSF Preregistration.

- It **writes nothing**. A bullet gets the registration's own wording (or what you type); anything missing becomes a yellow `[NEEDED: …]` prompt.
- Everything runs in the browser. No upload, cookies, analytics or third-party requests (a CSP in `index.html` enforces it).

    node template-filler/serve.js 8080      # then open http://localhost:8080  (ES modules/fetch need http, not file://)

## How it works

| | |
| --- | --- |
| `lib/osf.js` | Splits an OSF Preregistration (PDF text or pasted) at its headings; splits the "hypotheses" box at `Broad:`/`Specific:`/`Hypotheses:`/`Predictions:` and `H0:`… markers. |
| `lib/catalogue.js` | **The mapping.** `FIELDS` = details a template asks for (derived from a registration item, or manual with a prompt); `PAPER_RULES` / `ABSTRACT_RULES` = which template bullet takes which fields. |
| `lib/docx.js` | Edits the template's own XML: bullets get details (inline for the paper; indented paragraphs below for the abstract), the template's headings and guidance stay. Study type removes the unused experimental/naturalistic branch of 3.2. |
| `lib/zip.js`, `lib/pdftext.js` | Tiny zip reader/writer; PDF → text. |
| `vendor/` | unpdf (MIT) and PDF.js (Apache-2.0), copied from `node_modules/unpdf/dist`. |
| `templates/` | The templates as supplied. To change what a bullet takes, edit its rule; to change the template, replace the file and keep the bullet wording (rules match by heading › label › bullet start; the tests fail if one stops matching). |

Matches made by keyword (e.g. random effects picked out of "Statistical models") are marked **Check this** in the form and in the document.

Tests: `node --test template-filler/test/*.mjs` (Node 22+, nothing to install).
