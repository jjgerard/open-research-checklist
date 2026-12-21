// Reads an OSF Preregistration (the "Reading Mode" PDF export, or text pasted
// from the OSF page) into its labelled items. It only splits the text at the
// OSF headings; it never rewrites or summarises anything.

export const OSF_FIELDS = [
  'Title', 'Description', 'License', 'Subjects', 'Tags',
  'Research questions or hypotheses',
  'Foreknowledge of data or evidence', 'Explanation of foreknowledge and managing unintended influences',
  'Study type', 'Intention for causal interpretation', 'Blinding of experimental treatments',
  'Additional blinding during research or analysis', 'Study design', 'Randomization',
  'Data collection procedures', 'Data collection procedures - File upload',
  'Sample size', 'Sample size rationale', 'Starting and stopping rules',
  'Manipulated variables', 'Measured variables', 'Measured variables - File upload',
  'Indices', 'Indices - File upload',
  'Statistical models', 'Statistical models - File upload', 'Transformations', 'Inference criteria',
  'Data inclusion and exclusion', 'Missing data', 'Other planned analysis',
  'Context and additional information',
];
// Group headings in the OSF export. They end the previous item but hold no text.
const SECTION_HEADINGS = ['OSF', 'Metadata', 'Overview', 'Research Design', 'Sampling', 'Variables', 'Analysis Plan', 'Other'];
const EMPTY_LINES = new Set(['no data', 'no files selected']);

const norm = s => s.replace(/\s+/g, ' ').trim().toLowerCase();
const FIELD_BY_NORM = new Map(OSF_FIELDS.map(f => [norm(f), f]));
const SECTION_NORM = new Set(SECTION_HEADINGS.map(norm));

// text -> { items: { 'Sample size': '...' }, found: n, empty: ['Randomization', ...], recognised }
export function parseRegistration(text) {
  const items = {}, empty = [];
  let current = null, buf = [];
  const flush = () => {
    if (!current) return;
    const v = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (!v || EMPTY_LINES.has(v.toLowerCase())) { if (!empty.includes(current)) empty.push(current); }
    else items[current] = items[current] ? items[current] + ' ' + v : v;
    buf = [];
  };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const n = norm(line);
    if (FIELD_BY_NORM.has(n)) { flush(); current = FIELD_BY_NORM.get(n); continue; }
    if (SECTION_NORM.has(n) && line.length < 20) { flush(); current = null; continue; }
    if (!current) continue;
    if (EMPTY_LINES.has(n)) continue;
    // a line that starts with a list marker keeps it, so " - item" stays recognisable
    buf.push(/^[•*]\s/.test(line) ? '- ' + line.slice(2) : line);
  }
  flush();
  const found = Object.keys(items).length;
  return { items, found, empty, recognised: found >= 3 };
}

// The OSF "Research questions or hypotheses" box is one free-text field, so
// people often write "Broad: ... Specific: ... Hypotheses: ... Predictions: ...".
// If those markers are absent, nothing is split.
export function splitResearchBox(text) {
  const t = text || '';
  const find = re => { const m = re.exec(t); return m ? { at: m.index, end: m.index + m[0].length } : null; };
  const hyp = find(/\bHypothes[ie]s\s*:/i), pred = find(/\bPredictions?\s*:/i);
  const broad = find(/\bBroad\s*:/i), spec = find(/\bSpecific\s*:/i);
  const cut = (a, b) => t.slice(a, b ?? t.length).trim();
  const first = [hyp, pred].filter(Boolean).sort((a, b) => a.at - b.at)[0];
  return {
    questions: first ? cut(0, first.at) : t.trim(),
    hypotheses: hyp ? cut(hyp.end, pred && pred.at > hyp.at ? pred.at : undefined) : '',
    predictions: pred ? cut(pred.end, hyp && hyp.at > pred.at ? hyp.at : undefined) : '',
    broad: broad ? cut(broad.end, spec && spec.at > broad.at ? spec.at : first ? first.at : undefined) : '',
    marked: !!(hyp || pred),
  };
}

// "H0: a H1: b" or "H0 predicts a H1 predicts b" -> one line each (a leading preface is kept)
export function splitHypothesisItems(text) {
  if (!text) return [];
  return text.split(/(?=\bH\d+(?:\s*:|\s+predicts\b))/).map(s => s.trim()).filter(Boolean);
}
