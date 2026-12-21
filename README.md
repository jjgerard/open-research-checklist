# From Closed to Open: open research checklist (prototype)

**Unofficial prototype.** This is a format proposal, not a published Ulster University resource.

It is an interactive version of *From Closed to Open: Practices and Guidelines for Open Research at Ulster University*. Researchers can:

- filter actions by research stage and by what their project involves
- see which actions are expected, recommended or optional, with effort estimates
- mark each action as Yes: addressed, No: yet to be considered, Work in progress, or Not applicable (saved in their own browser)
- copy their checklist as text, or download a tailored, fillable PDF form with a status drop-down per action

## Template filler

`template-filler/` fills the paper and conference-abstract Word templates from an OSF registration. It writes nothing itself: it copies the registration's own wording into the template bullets and leaves highlighted prompts where details are missing. Runs entirely in the browser. See `template-filler/README.md`; serve with `node template-filler/serve.js` or GitHub Pages (`/template-filler/`).

## Guided adventure

`index.html` is a choose-your-own-adventure route through the same checklist. Readers pick a discipline, career stage and project scope, then move through Plan, Ethics & governance, Conduct, Publish, Share and Teach chapters. Fork questions add or remove steps, and each step has discipline and career-stage tips plus Ulster resource links. See `PLAN.md` for the design. The Ulster site blocked automated access while this was built, so **all links need a manual click-through before publishing**.

## Grant application adventure

`grants.html` is a second choose-your-own-adventure, for putting together a research grant application. **It is no longer linked from the site navigation** (the file is kept).

1. **Find your grant.** A search box over about 235 grants, with filters for type (fellowships, research projects, small grants, partnerships, equipment and infrastructure, international collaboration, European), funder (tick several), subject area (tick several, with a switch to include grants open to any subject), status (open, upcoming, closed) and, when exactly one funder is ticked, funder-specific filter: UKRI council, NIHR programme, ERC grant type, European Commission programme, Wellcome career stage, and scheme family (fellowships, grants, prizes, chairs and so on) for Leverhulme, the British Academy, Royal Society, BHF, Cancer Research UK, the Academy of Medical Sciences and the Royal Academy of Engineering. These groups come from `CATMAP` and `CATLABEL` in the `<script>` block. "Small grants" is decided by what a grant obviously is: a scheme named as a small grant, award, travel award, bursary, workshop or networking grant, or a project, pilot or visit grant with a known maximum under £100,000. Salary and research-leave fellowships are not counted, and larger schemes that also fund small projects, such as the Nuffield Main Grants, are not tagged (set `small:true` or `small:false` on a scheme to override). Coverage: about 165 UKRI opportunities (the funding finder as of 14 October 2026, plus upcoming launches and fellowships), Leverhulme, British Academy, Wellcome, the Nuffield Foundation (each fund separately), Royal Society, Royal Academy of Engineering, Academy of Medical Sciences, NIHR programmes, Cancer Research UK, British Heart Foundation, ERC, MSCA, EIC and Horizon Europe, HSC R&D Division (Northern Ireland), Research Ireland, the Royal Society of Edinburgh, British Council, Esmée Fairbairn and the Wolfson Foundation. Each card has key facts and the funder's guidance links, and the deadline is prefilled where the call has one.
2. **Enter the deadline.** Decisions are then dated by counting back from it.
3. **Walk through the decisions.** Fork questions (partners, people or sensitive data, equipment, international work, resubmission) add decisions. Each decision has a suggested "decide by" date, the scheme's key facts and guidance links. The timeline downloads as Markdown, Word or a calendar (.ics) file.

**Grant not listed?** "Add guidance for another grant" accepts PDF, Word (.docx), text, Markdown or HTML files, or pasted text. The file is read in the browser and nothing is uploaded. A rule-based parser (no AI) pulls out the name, funder, type, award size and largest award, time commitment, eligibility, resubmission rules, page limits, dates, and which of 14 requirement types are mentioned (CV, budget, data plan, ethics, letters of support, two-stage process, interview and so on). The reader checks and edits everything before it is used. Detected requirements add decisions to the plan, and the grant is saved in the browser. Scanned (image-only) PDFs can't be read; paste the text instead.

PDF reading uses [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache-2.0, © Mozilla Foundation), vendored in `vendor/` and loaded only when a PDF is added. Serve the folder over HTTP (for example GitHub Pages) for PDF reading to work; Word, text and HTML work from a local file too.

The UKRI list is a snapshot and goes stale quickly, so each card links to its live call page. Add rows to `UKRI_ROWS` in the `<script>` block to refresh it. Scheme facts and links were gathered from the funders' own pages in October 2026. Many funder sites block automated checks, so see `LINK-CHECK.md` and click through before publishing. The week offsets are suggested planning times, not funder rules. Schemes and decisions are plain arrays at the top of the `<script>` block.

## Gantt chart maker

`gantt.html` builds the project timeline chart that most funders want in an application. It replaces the spreadsheet habit of colouring and merging cells by hand: each activity is stored as data (start month, length, type, and an optional "starts after" link to another activity), and the chart, merged labels and exports are drawn from that.

- **Drag and edit:** drag across a row to add an activity, drag a bar to move it (including to another row), drag its right edge to resize it. Arrow keys move or resize a selected bar from the keyboard. Edit labels in place; work package and task labels merge across rows automatically. Undo and redo cover every change.
- **Link activities:** set an activity to start after another (with an optional gap in months). When the first one moves or changes length, everything that depends on it follows. "Shift timeline" moves a whole chart, a work package or a row from a given month when a start date slips.
- **Several start dates:** the header can show the same project months against up to five calendar start dates (as in the "for schools" sheet, which shows January, July and April starts), grouped into quarters, half-years or years.
- **Activity types** are editable and use the validated categorical palette, so colours work in light and dark mode, and every bar is labelled as well as coloured. A table view lists every row and activity for precise or keyboard-only editing.
- **Text always sits on colour:** long entries wrap inside the bar. If a bar is too narrow, its label goes in a matching coloured box beside the bar (the bar itself turns a stronger shade so you can still see its true length). Layout allows for those boxes, so a crowded row gets an extra line rather than overlapping labels, and rows grow taller to fit wrapped text. Long work package, task and row labels wrap too. Hovering any bar shows the full text.
- **Team table** shows who is involved in which work package.
- **Export:** an Excel file (`.xls`, an HTML table that keeps merged cells and colours), copy-as-table for Word, Excel or Docs, print or save as PDF (fits to landscape), and a `.json` chart file you can reload.
- **Starts blank, with templates:** a new visit opens an empty chart. "Start from a template" offers generic structures to adapt, not real projects: a blank chart, a 12-month small grant, a single 24-month study, a three-year research project, a three-year fellowship, and a four-year programme with a team table. Each template opens as a new chart, so it never overwrites your work. Earlier versions shipped two sample projects; unedited copies of those saved in a browser are removed once, and anything you edited or imported is kept.

Charts autosave in the browser (`localStorage`) and nothing is uploaded.

## Look and feel

All four pages share `theme.css`, loaded after each page's own styles. The look is soft glass: translucent, blurred panels with light edges over a colour-mesh background, a frosted sticky header with navigation across the four tools (a normal header on phones), glossy gradient buttons, pill chips and tabs, and a light and a dark theme that follow the system setting. Motion is gentle and switches off for people who prefer reduced motion. To change the look site-wide, edit the tokens at the top of `theme.css` (glass strength, colours, radii, shadows). The typeface is Plus Jakarta Sans, self-hosted in `vendor/fonts/` (SIL Open Font License), so pages make no requests to Google Fonts. The Gantt chart's activity colours are a separately validated palette defined in `gantt.html`, and its text layout re-measures once the font has loaded.

## Credits

Content: Hanna, L., Evans, E., Bond, R., Butter, S., Cahoon, A., Casey, F., McChesney, I. and Shukla, P. (2026) *From Closed to Open: Practices and Guidelines for Open Research at Ulster*. Ulster University. Licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The Expected / Recommended / Going further labels, effort estimates and "applies if" tags are draft tagging for illustration. They have not been confirmed by the Open & Responsible Research Workstream.

## Editing

The original checklist is `checklist.html` and everything for it is in that file. The checklist items are a single list near the top of the `<script>` block; the colours are set at the top of the `<style>` block.
