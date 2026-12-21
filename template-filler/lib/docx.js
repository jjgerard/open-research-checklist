// Fills a template .docx. It edits the template's own XML: headings, labels and
// guidance stay exactly as they are; details are added under the bullet they
// belong to; a missing detail becomes a highlighted [NEEDED: ...] prompt.
// No text is generated here: inserted text is a field's value, a short label, or a prompt.

import { readZip, entryText, storedEntry, writeZip } from './zip.js';
import { FIELD_BY_ID } from './catalogue.js';

const VALUE_COLOUR = '1F3864';
const esc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const norm = s => s.replace(/[\u00A0\s]+/g, ' ').trim().toLowerCase();

// ---- reading the template ---------------------------------------------------
export function parseParagraphs(xml) {
  const out = [];
  const re = /<w:p(?=[ >])[\s\S]*?<\/w:p>/g;
  let m;
  while ((m = re.exec(xml))) {
    const p = m[0];
    const text = unesc([...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(x => x[1]).join('')).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    const num = /<w:numPr>\s*<w:ilvl w:val="(\d+)"\/>\s*<w:numId w:val="(\d+)"\/>/.exec(p);
    const style = (/<w:pStyle w:val="([^"]+)"/.exec(p) || [])[1] || '';
    out.push({ start: m.index, end: m.index + p.length, xml: p, text, ilvl: num ? +num[1] : null, numId: num ? num[2] : null, style });
  }
  return out;
}

// Walks the paragraphs once, tracking the current heading, label and (in 3.2) the
// experimental / naturalistic branch, and tags every paragraph with them.
export function annotate(paras) {
  let head = '', label = '', branch = null;
  paras.forEach((p, i) => {
    p.isHeading = /^Heading\d$/.test(p.style);
    p.isBullet = p.ilvl !== null || /^[-\u2013\u2022]\s/.test(p.text);
    p.isTitle = p.style === 'Title';
    if (p.isHeading) { head = p.text; label = ''; branch = null; }
    else if (p.text && !p.isBullet && !p.isTitle) label = p.text;
    if (p.text && !p.isBullet) {
      if (/\(for experimental\)/i.test(p.text)) branch = 'experimental';
      else if (/\(for naturalistic\)/i.test(p.text)) branch = 'naturalistic';
      else if (/^transition sentence to design/i.test(p.text)) branch = null;
    }
    p.head = head; p.label = label; p.branch = branch; p.index = i;
  });
  return paras;
}

const starts = (text, want) => want == null || norm(text).startsWith(norm(want));
export function ruleMatches(rule, p) {
  const [h, l, t] = rule;
  return starts(p.head, h) && starts(p.label, l) && starts(p.text, t);
}

// ---- building XML -------------------------------------------------------------
const RPR_ORDER = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint',
  'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd',
  'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];

function baseRPr(pXml) {
  const r = /<w:r(?:\s[^>]*)?>\s*<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(pXml);
  return r ? r[1] : '';
}
function rPrFor(base, kind, opts) {
  const kids = [...base.matchAll(/<w:(\w+)(?:\s[^>]*)?\/>|<w:(\w+)(?:\s[^>]*)?>[\s\S]*?<\/w:\2>/g)].map(m => ({ name: m[1] || m[2], xml: m[0] }));
  const drop = new Set(['color', 'highlight', 'shd', 'b', 'bCs', 'i', 'iCs', 'sz', 'szCs', 'u']);
  const keep = kids.filter(k => !drop.has(k.name));
  const add = n => keep.push({ name: n.name, xml: n.xml });
  if (kind === 'value') add({ name: 'color', xml: `<w:color w:val="${opts.color ? VALUE_COLOUR : '000000'}"/>` });
  if (kind === 'needed') { add({ name: 'b', xml: '<w:b/>' }); add({ name: 'bCs', xml: '<w:bCs/>' }); add({ name: 'color', xml: '<w:color w:val="000000"/>' }); add({ name: 'highlight', xml: '<w:highlight w:val="yellow"/>' }); }
  if (kind === 'source') { add({ name: 'i', xml: '<w:i/>' }); add({ name: 'color', xml: '<w:color w:val="7F7F7F"/>' }); add({ name: 'sz', xml: '<w:sz w:val="16"/>' }); add({ name: 'szCs', xml: '<w:szCs w:val="16"/>' }); }
  if (kind === 'plain') { /* inherit */ }
  keep.sort((a, b) => (RPR_ORDER.indexOf(a.name) + 100) % 100 - (RPR_ORDER.indexOf(b.name) + 100) % 100);
  return keep.length ? `<w:rPr>${keep.map(k => k.xml).join('')}</w:rPr>` : '';
}
const run = (text, rpr) => `<w:r>${rpr}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;

// segments: [{ text, kind }] -> runs
const runsFor = (segs, base, opts) => segs.map(s => run(s.text, rPrFor(base, s.kind, opts))).join('');

// ---- what to insert for one bullet ---------------------------------------------
// -> items: [{ short, filled: bool, lines: [..], source, prompt }]
function itemsFor(rule, values) {
  return rule[3].map(id => {
    const f = FIELD_BY_ID[id];
    const v = values[id];
    const text = v && typeof v.value === 'string' ? v.value.trim() : '';
    return { id, short: f.short, filled: !!text, lines: text ? text.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [],
      source: v && !v.edited && v.source ? v.source + (v.conf === 'check' ? ' \u2013 check this match' : '') : '', prompt: f.prompt };
  });
}
const sourceSeg = (it, opts) => (opts.sources && it.source ? [{ text: ` [from registration: ${it.source}]`, kind: 'source' }] : []);
const neededSeg = it => ({ text: `[NEEDED: ${it.prompt}]`, kind: 'needed' });

// A "row" is one paragraph to write: { depth, lead, segs, needed }.
// depth is relative to the bullet: 0 = on the bullet itself (single field, first line).
function rowsFor(items, opts) {
  const rows = [];
  const single = items.length === 1;
  for (const it of items) {
    if (!it.filled) { rows.push({ depth: single ? 0 : 1, lead: single ? '' : it.short + ': ', segs: [neededSeg(it)], needed: true }); continue; }
    it.lines.forEach((ln, i) => {
      const segs = [{ text: ln, kind: 'value' }];
      if (i === it.lines.length - 1) segs.push(...sourceSeg(it, opts));
      rows.push({ depth: single ? (i === 0 ? 0 : 1) : (i === 0 ? 1 : 2), lead: !single && i === 0 ? it.short + ': ' : '', segs });
    });
  }
  return rows;
}

function ensureInd(pPr, left) {
  const noInd = pPr.replace(/<w:ind\b[^>]*\/>/g, '');
  const ind = `<w:ind w:left="${left}"/>`;
  const m = /<w:(jc|textDirection|textAlignment|outlineLvl|rPr|sectPr)\b/.exec(noInd);
  return m ? noInd.slice(0, m.index) + ind + noInd.slice(m.index) : noInd.replace('</w:pPr>', ind + '</w:pPr>');
}

function newParagraphBelow(p, row, opts, baseLeft) {
  let pPr = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p.xml);
  pPr = pPr ? pPr[0].replace(/<w:numPr>[\s\S]*?<\/w:numPr>/, '') : '<w:pPr></w:pPr>';
  pPr = ensureInd(pPr, baseLeft + 360 * row.depth);
  const base = baseRPr(p.xml);
  const segs = [];
  if (row.lead) segs.push({ text: row.lead, kind: 'plain' });
  segs.push(...row.segs);
  return `<w:p>${pPr}${runsFor(segs, base, opts)}</w:p>`;
}
function newParagraphBullet(p, row, opts, extraDepth) {
  let pPr = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p.xml);
  pPr = pPr ? pPr[0] : '<w:pPr></w:pPr>';
  const level = Math.min(8, p.ilvl + extraDepth);
  pPr = pPr.replace(/<w:ilvl w:val="\d+"\/>/, `<w:ilvl w:val="${level}"/>`);
  const base = baseRPr(p.xml);
  const segs = [];
  if (row.lead) segs.push({ text: row.lead, kind: 'plain' });
  segs.push(...row.segs);
  return `<w:p>${pPr}${runsFor(segs, base, opts)}</w:p>`;
}

// Applies one rule to one paragraph. Returns { xml: replacement paragraph(s), needed: [...] }
function applyRule(p, rule, values, opts, mode) {
  const items = itemsFor(rule, values);
  const needed = items.filter(i => !i.filled);
  const rows = rowsFor(items, opts);
  const base = baseRPr(p.xml);
  const inline = mode === 'inline' && p.ilvl !== null;
  if (!inline) {
    // plain paragraph (abstract bullets, label paragraphs): details go in new paragraphs below it
    const single = items.length === 1;
    const out = rows.map(r => {
      let row = r;
      if (single) row = { ...r, depth: 0, lead: rows.length > 1 && !r.needed ? '\u2013 ' : '' };
      else if (!r.lead && !r.needed) row = { ...r, lead: '\u2013 ' };
      return newParagraphBelow(p, row, opts, 360);
    });
    return { xml: p.xml + out.join(''), needed };
  }
  // list item: first single-field row goes on the bullet itself, the rest become sub-bullets
  let xml = p.xml, rest = rows;
  if (items.length === 1) {
    const r0 = rows[0];
    const trimmed = xml.replace(/<w:t((?:\s[^>]*)?)>([^<]*)<\/w:t>(?![\s\S]*<w:t[\s>])/, (m, a, t) => `<w:t${a}>${t.replace(/\s+$/, '')}</w:t>`);
    const sep = r0.needed ? ' ' : (/[:?]$/.test(p.text) ? ' ' : ': ');
    xml = trimmed.replace(/<\/w:p>$/, runsFor([{ text: sep, kind: 'plain' }, ...r0.segs], base, opts) + '</w:p>');
    rest = rows.slice(1);
  }
  const subs = rest.map(r => newParagraphBullet(p, r, opts, r.depth));
  return { xml: xml + subs.join(''), needed };
}

function replaceTitle(p, title, opts) {
  if (title) {
    let first = true;
    return p.xml.replace(/<w:t((?:\s[^>]*)?)>[^<]*<\/w:t>/g, (m, a) => { if (!first) return `<w:t${a}></w:t>`; first = false; return `<w:t xml:space="preserve">${esc(title)}</w:t>`; });
  }
  return p.xml.replace(/<\/w:p>$/, runsFor([{ text: ' ', kind: 'plain' }, { text: '[NEEDED: working title of the study]', kind: 'needed' }], baseRPr(p.xml), opts) + '</w:p>');
}

const LEGEND = 'Blue text: details taken from your registration or typed on the site (your wording, nothing written for you). Yellow: information still needed. Delete this line when done.';
function legendParagraph(opts) {
  const rpr = '<w:rPr><w:i/><w:color w:val="595959"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>';
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="160"/></w:pPr>${run(LEGEND, rpr)}</w:p>`;
}

// ---- main ------------------------------------------------------------------------
// values: { fieldId: { value, source, conf, edited } }
// opts: { kind: 'experimental'|'naturalistic'|'both', color, sources, legend }
export async function fillDocx(templateBytes, tpl, values, options = {}) {
  const opts = { kind: 'experimental', color: true, sources: true, legend: true, ...options };
  const entries = readZip(templateBytes);
  const docEntry = entries.find(e => e.name === 'word/document.xml');
  const xml = await entryText(docEntry);
  const paras = annotate(parseParagraphs(xml));
  const report = { filled: [], needed: [], unmatched: [], removed: 0 };
  const used = new Set();
  let out = '', pos = 0, titleDone = false;

  for (const p of paras) {
    out += xml.slice(pos, p.start); pos = p.end;
    if (opts.kind !== 'both' && p.branch && p.branch !== opts.kind) { report.removed++; continue; }
    let piece = p.xml;
    if (!titleDone && p.text) {
      titleDone = true;
      if (norm(p.text) === norm(tpl.titleParagraph)) {
        const t = values.title && values.title.value ? values.title.value.trim() : '';
        piece = replaceTitle(p, t, opts);
        if (!t) report.needed.push({ where: 'Title', fieldId: 'title', prompt: FIELD_BY_ID.title.prompt });
        else report.filled.push({ where: 'Title', fieldId: 'title' });
        if (opts.legend) piece += legendParagraph(opts);
        out += piece; continue;
      }
    }
    if (p.text) {
      const idx = tpl.rules.findIndex((r, i) => ruleMatches(r, p) && !used.has(i));
      if (idx >= 0) {
        used.add(idx);
        const rule = tpl.rules[idx];
        const r = applyRule(p, rule, values, opts, tpl.mode);
        piece = r.xml;
        const where = [p.head.replace(/\(.*$/, '').trim(), p.text.slice(0, 70)].filter(Boolean).join(' \u203A ');
        for (const id of rule[3]) {
          const filled = values[id] && values[id].value && values[id].value.trim();
          (filled ? report.filled : report.needed).push({ where, fieldId: id, prompt: FIELD_BY_ID[id].prompt });
        }
      }
    }
    out += piece;
  }
  out += xml.slice(pos);

  // rules that found no paragraph (template edited?) - skip those that belong to the removed branch
  tpl.rules.forEach((r, i) => {
    if (used.has(i)) return;
    const f = r[3].map(id => FIELD_BY_ID[id].kind).find(Boolean);
    if (opts.kind !== 'both' && f && f !== opts.kind) return;
    report.unmatched.push(r[2]);
  });

  const files = entries.map(e => e === docEntry ? storedEntry('word/document.xml', out) : e);
  return { bytes: writeZip(files), report, xml: out };
}
