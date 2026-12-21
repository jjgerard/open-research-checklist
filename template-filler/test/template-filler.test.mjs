// Tests for the template-filling site. Run: node --test template-filler/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = async () => ({
  osf: await import(path.join(SITE, 'lib/osf.js')),
  cat: await import(path.join(SITE, 'lib/catalogue.js')),
  docx: await import(path.join(SITE, 'lib/docx.js')),
  zip: await import(path.join(SITE, 'lib/zip.js')),
  pdf: await import(path.join(SITE, 'lib/pdftext.js')),
  unpdf: await (async () => { const u = await import(path.join(SITE, 'vendor/unpdf.mjs')); await u.definePDFJSModule(() => import(path.join(SITE, 'vendor/pdfjs.mjs'))); return u; })(),
});
const bytes = f => new Uint8Array(fs.readFileSync(path.join(SITE, f)));
const plain = xml => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(m => m[1]).join('|')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

async function sample(m) {
  const text = await m.pdf.pdfToText(bytes('examples/OSF_registration_example.pdf'), m.unpdf.getDocumentProxy);
  const reg = m.osf.parseRegistration(text);
  return { reg, values: m.cat.deriveFields(reg.items) };
}

test('zip: read, rewrite and re-read a template', async () => {
  const m = await load();
  const e = m.zip.readZip(bytes('templates/Conference_abstract_template.docx'));
  assert.ok(e.find(x => x.name === 'word/document.xml'));
  const doc = e.find(x => x.name === 'word/document.xml');
  const back = m.zip.readZip(m.zip.writeZip(e.map(x => x === doc ? m.zip.storedEntry(x.name, 'hello') : x)));
  assert.equal(await m.zip.entryText(back.find(x => x.name === 'word/document.xml')), 'hello');
  assert.equal(back.length, e.length);
});

test('registration: the OSF example PDF is split at its headings', async () => {
  const m = await load();
  const { reg } = await sample(m);
  assert.ok(reg.recognised);
  assert.equal(reg.items['Sample size'], 'L1 English: 40 Others, each: 40 high proficiency and 40 low proficiency');
  assert.match(reg.items['Title'], /^Agreement across languages/);
  assert.equal(reg.items['Randomization'], undefined);       // "No data" is empty, not a value
  assert.ok(reg.empty.includes('Randomization'));
  const b = m.osf.splitResearchBox(reg.items['Research questions or hypotheses']);
  assert.equal(b.broad, 'how are constraints acquired in a second language?');
  assert.equal(m.osf.splitHypothesisItems(b.hypotheses).filter(s => /^H\d:/.test(s)).length, 4);
});

test('registration: unrecognised text is reported, not guessed at', async () => {
  const m = await load();
  assert.equal(m.osf.parseRegistration('Just some notes about my study.').recognised, false);
});

for (const key of ['paper', 'abstract']) {
  test(`${key}: every rule finds its bullet in the shipped template`, async () => {
    const m = await load();
    const { values } = await sample(m);
    const tpl = m.cat.TEMPLATES[key];
    const out = await m.docx.fillDocx(bytes(tpl.file), tpl, values, { kind: 'both' });
    assert.deepEqual(out.report.unmatched, []);
  });

  test(`${key}: fills what it has, prompts for the rest, and writes nothing of its own`, async () => {
    const m = await load();
    const { reg, values } = await sample(m);
    const tpl = m.cat.TEMPLATES[key];
    const tplText = plain(await m.zip.entryText(m.zip.readZip(bytes(tpl.file)).find(e => e.name === 'word/document.xml')));
    const out = await m.docx.fillDocx(bytes(tpl.file), tpl, values, { kind: 'experimental', sources: false, legend: false });
    const text = plain(out.xml);
    assert.match(text, /40 high proficiency and 40 low proficiency/);
    if (key === 'paper') assert.match(text, /\[NEEDED: Which committee approved/);
    else assert.match(text, /\[NEEDED: Name the key previous studies/);
    assert.ok(out.report.needed.length > 0 && out.report.filled.length > 0);
    // Everything inserted is a registration sentence, a field label, or a prompt.
    const source = Object.values(reg.items).join(' ').replace(/\s+/g, ' ');
    const labels = m.cat.FIELDS.map(f => f.short + ': ');
    const prompts = m.cat.FIELDS.map(f => `[NEEDED: ${f.prompt}]`);
    for (const piece of text.split('|')) {
      const p = piece.trim();
      if (!p || tplText.includes(p) || prompts.includes(p) || labels.includes(piece) || p === '\u2013') continue;
      let rest = p; for (const l of labels) rest = rest.replace(l, '');
      rest = rest.replace(/^(Stopping rule|Inference criteria|Index): /, '').trim();
      assert.ok(source.includes(rest) || /^(Stopping rule|Inference criteria|Index): /.test(p), `unexpected text: ${p}`);
    }
  });
}

test('user entries replace registration values and are never marked as sourced', async () => {
  const m = await load();
  const { values } = await sample(m);
  const tpl = m.cat.TEMPLATES.paper;
  const v = { ...values, ethics: { value: 'Approved by Committee X.', edited: true } };
  const out = await m.docx.fillDocx(bytes(tpl.file), tpl, v, { kind: 'experimental' });
  const text = plain(out.xml);
  assert.match(text, /Approved by Committee X\.\|(?!\s*\[from)/);
  assert.ok(!out.report.needed.some(n => n.fieldId === 'ethics'));
});

test('paper: study type keeps only the matching branch of section 3.2', async () => {
  const m = await load();
  const tpl = m.cat.TEMPLATES.paper;
  const run = async kind => plain((await m.docx.fillDocx(bytes(tpl.file), tpl, {}, { kind, legend: false })).xml);
  const exp = await run('experimental'), nat = await run('naturalistic'), both = await run('both');
  assert.ok(exp.includes('(for experimental)') && !exp.includes('(for naturalistic)'));
  assert.ok(nat.includes('(for naturalistic)') && !nat.includes('(for experimental)'));
  assert.ok(both.includes('(for experimental)') && both.includes('(for naturalistic)'));
  assert.ok(exp.includes('Transition sentence to design') && nat.includes('Transition sentence to design'));
});

test('output is well-formed: balanced paragraphs and unique, valid zip', async () => {
  const m = await load();
  const { values } = await sample(m);
  for (const tpl of Object.values(m.cat.TEMPLATES)) {
    const out = await m.docx.fillDocx(bytes(tpl.file), tpl, values, {});
    const open = (out.xml.match(/<w:p[ >]/g) || []).length, close = (out.xml.match(/<\/w:p>/g) || []).length;
    assert.equal(open, close);
    const names = m.zip.readZip(out.bytes).map(e => e.name);
    assert.equal(new Set(names).size, names.length);
  }
});
