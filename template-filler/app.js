import { parseRegistration } from './lib/osf.js';
import { FIELDS, GROUPS, TEMPLATES, UNUSED_OSF, deriveFields } from './lib/catalogue.js';
import { fillDocx } from './lib/docx.js';
import { pdfToText } from './lib/pdftext.js';

const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};

const state = { items: {}, derived: {}, edits: {}, regName: '', kind: 'experimental' };
const rows = {};   // field id -> { root, ta, chip, src }

// which templates use which field
const usedBy = {};
for (const t of Object.values(TEMPLATES)) for (const r of t.rules) for (const id of r[3]) (usedBy[id] ||= new Set()).add(t.key);

const wanted = () => Object.values(TEMPLATES).filter(t => $('want-' + t.key).checked);
const value = id => (id in state.edits ? { value: state.edits[id], edited: true } : state.derived[id] ? { ...state.derived[id], edited: false } : { value: '' });
const filled = id => !!value(id).value.trim();
const isVisible = f => wanted().some(t => usedBy[f.id] && usedBy[f.id].has(t.key))
  && !(f.kind && state.kind !== 'both' && f.kind !== state.kind);

// ---- reading a registration ---------------------------------------------------
async function pdfBytesToText(buf) {
  const unpdf = await import('./vendor/unpdf.mjs');
  await unpdf.definePDFJSModule(() => import('./vendor/pdfjs.mjs'));
  return pdfToText(buf, unpdf.getDocumentProxy);
}
async function readFile(file) {
  setStatus('reg-status', el('p', {}, 'Reading ' + file.name + '\u2026'));
  try {
    const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    const text = isPdf ? await pdfBytesToText(await file.arrayBuffer()) : await file.text();
    if (!text.trim()) return setStatus('reg-status', el('div', { class: 'warn' }, 'That file has no readable text (a scanned PDF, perhaps). Export the registration again from OSF, or paste its text below.'));
    applyRegistration(text, file.name);
  } catch (e) {
    console.error(e);
    setStatus('reg-status', el('div', { class: 'warn' }, 'Sorry, I couldn\u2019t read that file. Try pasting the registration text instead.'));
  }
}
function applyRegistration(text, name) {
  const r = parseRegistration(text);
  state.regName = name;
  // keep anything the user typed into a box the previous registration hadn't filled
  state.edits = Object.fromEntries(Object.entries(state.edits).filter(([id]) => !state.derived[id]));
  if (!r.recognised) {
    state.items = {}; state.derived = {};
    setStatus('reg-status', el('div', { class: 'warn' },
      'I couldn\u2019t find the OSF Preregistration headings in that text, so nothing was filled automatically. ',
      'This works with the OSF Preregistration form (Title, Description, Sample size, Statistical models\u2026). You can still fill everything in by hand below.'));
  } else {
    state.items = r.items; state.derived = deriveFields(r.items);
    const got = Object.keys(state.derived).length;
    const unused = UNUSED_OSF.filter(k => r.items[k]);
    setStatus('reg-status', el('div', { class: 'ok' },
      el('strong', {}, `Read ${r.found} items from ${name}. `), `${got} template details were filled from them; the rest are for you to add.`,
      unused.length ? el('p', {}, el('small', {}, 'Registration items these templates have no bullet for, so they were left out: ' + unused.join(', ') + '.')) : null,
      r.empty.filter(k => !/File upload/.test(k)).length ? el('p', {}, el('small', {}, 'Left blank in the registration: ' + r.empty.filter(k => !/File upload/.test(k)).join(', ') + '.')) : null));
  }
  showFill();
}
function setStatus(id, node) { const s = $(id); s.replaceChildren(node); }

// ---- the form -------------------------------------------------------------------
function buildForm() {
  const host = $('groups');
  host.replaceChildren();
  for (const g of GROUPS) {
    const fields = FIELDS.filter(f => f.group === g.id && usedBy[f.id]);
    if (!fields.length) continue;
    const det = el('details', { class: 'group', open: true, 'data-group': g.id });
    const count = el('span', { class: 'gcount' });
    det.append(el('summary', {}, el('span', { class: 'gtitle' }, g.title), el('span', { class: 'gblurb' }, g.blurb), count));
    for (const f of fields) {
      const ta = el('textarea', { id: 'f-' + f.id, rows: 1, 'aria-describedby': 'p-' + f.id });
      const used = el('span', { class: 'used' });
      const chip = el('span', { class: 'tag' }), src = el('span', { class: 'src' });
      const root = el('div', { class: 'field', 'data-id': f.id },
        el('label', { for: 'f-' + f.id }, f.label, used), el('p', { class: 'prompt', id: 'p-' + f.id }, f.prompt), ta, el('div', {}, chip, src));
      ta.addEventListener('input', () => { setEdit(f.id, ta.value); fit(ta); refresh(f.id); });
      det.append(root);
      rows[f.id] = { root, ta, chip, src, used, group: det, count };
    }
    det.addEventListener('toggle', () => det.querySelectorAll('textarea').forEach(fit));
    det._count = count;
    host.append(det);
  }
  FIELDS.forEach(f => { if (rows[f.id]) { rows[f.id].ta.value = value(f.id).value; } });
  refreshAll();
}
function setEdit(id, text) {
  const d = state.derived[id];
  if (d && d.value === text) delete state.edits[id]; else if (!d && !text) delete state.edits[id]; else state.edits[id] = text;
}
function fit(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight + 2, 44) + 'px'; }

function refresh(id) {
  const r = rows[id]; if (!r) return;
  const v = value(id), has = !!v.value.trim();
  r.root.classList.toggle('needed', !has);
  r.chip.className = 'tag ' + (!has ? 'need' : v.edited ? 'edit' : v.conf === 'check' ? 'check' : 'reg');
  r.chip.textContent = !has ? 'Needed' : v.edited ? (state.derived[id] ? 'Edited by you' : 'Added by you') : v.conf === 'check' ? 'Check this' : 'From registration';
  r.src.textContent = has && !v.edited && v.source ? (v.conf === 'check' ? 'matched from ' : '') + v.source : '';
  updateCounts();
}
function refreshAll() {
  for (const f of FIELDS) {
    const r = rows[f.id]; if (!r) continue;
    r.ta.value = value(f.id).value;
    r.used.textContent = [...usedBy[f.id]].filter(k => wanted().some(t => t.key === k)).map(k => TEMPLATES[k].title).join(' \u00B7 ');
    refresh(f.id);
  }
  updateCounts();
  requestAnimationFrame(() => document.querySelectorAll('#groups textarea').forEach(fit));
}
function updateCounts() {
  const onlyNeeded = $('only-needed').checked;
  let total = 0, done = 0;
  for (const g of document.querySelectorAll('details.group')) {
    let vis = 0, need = 0, shown = 0;
    for (const f of FIELDS.filter(f => f.group === g.dataset.group && rows[f.id])) {
      const ok = isVisible(f), has = filled(f.id);
      if (ok) { vis++; if (!has) need++; }
      rows[f.id].root.hidden = !ok || (onlyNeeded && has);
      if (!rows[f.id].root.hidden) shown++;
    }
    g.hidden = shown === 0;
    g._count.textContent = vis ? `${vis - need} of ${vis} filled` : '';
    total += vis; done += vis - need;
  }
  $('bar').style.width = total ? (100 * done / total) + '%' : '0';
  $('progress-text').textContent = total ? `${done} of ${total} details filled \u00B7 ${total - done} still needed. Anything left empty becomes a highlighted prompt in the download.` : 'Choose at least one template in step 1.';
  for (const t of Object.values(TEMPLATES)) $('dl-' + t.key).hidden = !$('want-' + t.key).checked;
  $('save-progress').disabled = false;
}
function showFill() {
  buildForm();
  $('s-fill').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---- downloading -----------------------------------------------------------------
function saveBlob(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function download(key) {
  const tpl = TEMPLATES[key];
  setStatus('dl-status', el('p', {}, 'Filling ' + tpl.title.toLowerCase() + ' template\u2026'));
  try {
    const res = await fetch(tpl.file);
    if (!res.ok) throw new Error('template ' + res.status);
    const values = {}; for (const f of FIELDS) values[f.id] = value(f.id);
    const out = await fillDocx(new Uint8Array(await res.arrayBuffer()), tpl, values,
      { kind: state.kind, color: $('opt-color').checked, sources: $('opt-sources').checked, legend: $('opt-legend').checked });
    saveBlob(out.bytes, tpl.download, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    setStatus('dl-status', el('div', { class: 'ok' }, `${tpl.title} template downloaded: ${out.report.filled.length} bullets filled, ${out.report.needed.length} marked as needed.`));
    showReport(tpl, out.report);
  } catch (e) {
    console.error(e);
    setStatus('dl-status', el('div', { class: 'warn' }, 'Sorry, that download failed. If you opened this page as a file, serve it over http instead (see the README).'));
  }
}
function showReport(tpl, report) {
  const host = $('dl-report');
  host.querySelector(`[data-t="${tpl.key}"]`)?.remove();
  const list = el('ul', {}, report.needed.map(n => el('li', {}, el('strong', {}, n.where), ' \u2013 ', n.prompt)));
  host.append(el('details', { 'data-t': tpl.key, open: report.needed.length > 0 },
    el('summary', {}, `${tpl.title}: ${report.needed.length} prompts left in the document`),
    report.needed.length ? list : el('p', {}, 'Nothing is marked as needed.')));
}

function saveProgress() {
  const data = { app: 'template-filler', version: 1, regName: state.regName, items: state.items, edits: state.edits, kind: state.kind,
    templates: Object.fromEntries(Object.values(TEMPLATES).map(t => [t.key, $('want-' + t.key).checked])) };
  saveBlob(JSON.stringify(data, null, 1), 'template-progress.json', 'application/json');
}
async function loadProgress(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'template-filler') throw new Error('not a progress file');
    Object.assign(state, { items: d.items || {}, edits: d.edits || {}, kind: d.kind || 'experimental', regName: d.regName || '' });
    state.derived = deriveFields(state.items);
    for (const t of Object.values(TEMPLATES)) if (d.templates && t.key in d.templates) $('want-' + t.key).checked = d.templates[t.key];
    document.querySelector(`input[name=kind][value=${state.kind}]`).checked = true;
    setStatus('reg-status', el('div', { class: 'ok' }, 'Continued from ' + file.name + '.'));
    showFill();
  } catch (e) { setStatus('reg-status', el('div', { class: 'warn' }, 'That isn\u2019t a progress file saved from this site.')); }
}

// ---- wiring ------------------------------------------------------------------------
$('file').addEventListener('change', e => e.target.files[0] && readFile(e.target.files[0]));
$('load-file').addEventListener('change', e => e.target.files[0] && loadProgress(e.target.files[0]));
$('read-paste').addEventListener('click', () => { const t = $('paste').value; if (t.trim()) applyRegistration(t, 'pasted text'); });
$('skip-reg').addEventListener('click', () => $('s-fill').scrollIntoView({ behavior: 'smooth', block: 'start' }));
$('use-example').addEventListener('click', async () => {
  const r = await fetch('examples/OSF_registration_example.pdf');
  await readFile(new File([await r.arrayBuffer()], 'OSF_registration_example.pdf', { type: 'application/pdf' }));
});
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]));
document.querySelectorAll('input[name=kind]').forEach(r => r.addEventListener('change', () => { state.kind = r.value; if (r.checked) refreshAll(); }));
for (const t of Object.values(TEMPLATES)) {
  $('want-' + t.key).addEventListener('change', () => { if (rows[FIELDS[0].id]) refreshAll(); else updateCounts(); });
  $('dl-' + t.key).addEventListener('click', () => download(t.key));
}
$('only-needed').addEventListener('change', updateCounts);
$('save-progress').addEventListener('click', saveProgress);

// the fields are there from the start, empty until a registration is added
buildForm();
