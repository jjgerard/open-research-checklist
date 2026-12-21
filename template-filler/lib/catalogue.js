// What the site knows about the two templates.
//
//   FIELDS  - the details a template bullet asks for. Each one either comes from
//             a named item of the OSF registration (`derive`) or is something only
//             the researcher can supply (no `derive`), in which case it carries
//             the prompt shown when it is still empty.
//   *_RULES - which template bullet takes which fields.
//
// Nothing here writes prose. A field's value is the registration's own wording
// (cut at its natural boundaries) or what the researcher typed.

import { splitResearchBox, splitHypothesisItems } from './osf.js';

export const GROUPS = [
  { id: 'study', title: 'The study', blurb: 'Title, background and aim.' },
  { id: 'theory', title: 'Theories, hypotheses and predictions', blurb: 'Mostly from the registration\u2019s hypotheses box.' },
  { id: 'participants', title: 'Participants', blurb: 'Sample, recruitment and ethics.' },
  { id: 'materials', title: 'Materials and procedure', blurb: 'Items, controls, exclusions and what a participant does.' },
  { id: 'design', title: 'Design and planned analysis', blurb: 'Variables, design and the model.' },
  { id: 'results', title: 'Results', blurb: 'Not in a registration \u2013 add once you have them.' },
  { id: 'discussion', title: 'Discussion and conclusion', blurb: 'Implications and next steps.' },
];

// ---- helpers for pulling pieces out of registration items -------------------
const lines = a => a.filter(Boolean).join('\n');
const sentences = t => (t || '').split(/(?<=[.;])\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
// "Factors: - a (between): x - b (within): y" -> ['a (between): x', 'b (within): y']
function factorItems(t) {
  if (!t) return [];
  const body = t.replace(/^\s*factors?\s*:\s*/i, '');
  if ((body.match(/\((?:between|within)[^)]*\)/gi) || []).length >= 2) {
    return body.split(/\s+-\s+(?=[A-Za-z])/).map(s => s.replace(/^-\s*/, '').trim()).filter(Boolean);
  }
  return [t.trim()];
}
const box = o => splitResearchBox(o['Research questions or hypotheses']);

const osf = (name, value, conf = 'direct') => (value ? { value, source: name, conf } : null);

// ---- fields -----------------------------------------------------------------
// id, group, label, short (used when a bullet takes several fields), prompt, derive(o)
export const FIELDS = [
  // The study
  { id: 'title', group: 'study', label: 'Title', short: 'Title', prompt: 'Working title of the study.',
    derive: o => osf('Title', o['Title']) },
  { id: 'background', group: 'study', label: 'Phenomenon and research context', short: 'Background',
    prompt: 'Introduce the phenomenon and the research context.',
    derive: o => osf('Description', o['Description']) },
  { id: 'examples', group: 'study', label: 'Examples that illustrate the phenomenon', short: 'Examples',
    prompt: 'Add one or two example sentences or items that illustrate the phenomenon.',
    derive: o => {
      const q = [...(o['Description'] || '').matchAll(/["\u201C]([^"\u201D]{8,200})["\u201D]/g)].map(m => m[1].trim());
      return q.length ? { value: lines(q), source: 'Description (quoted text)', conf: 'check' } : null;
    } },
  { id: 'prior_findings', group: 'study', label: 'What previous studies found', short: 'Previous findings',
    prompt: 'Name the key previous studies and what they found.' },
  { id: 'gap', group: 'study', label: 'The gap in the literature / what is new here', short: 'Gap',
    prompt: 'State the gap in the literature that this study addresses.' },
  { id: 'aim', group: 'study', label: 'Aim of the study (broad research question)', short: 'Aim',
    prompt: 'State the aim of the study.',
    derive: o => osf('Research questions or hypotheses', box(o).broad) },

  // Theories, hypotheses, predictions
  { id: 'theories', group: 'theory', label: 'Main theories or accounts', short: 'Theories',
    prompt: 'List the main theories or accounts, and the type each belongs to.' },
  { id: 'research_questions', group: 'theory', label: 'Research questions', short: 'Research questions',
    prompt: 'State the research questions.',
    derive: o => {
      const b = box(o); if (!b.questions) return null;
      const v = lines(b.questions.split(/(?=\bSpecific\s*:)/).map(s => s.trim()));
      return { value: v, source: 'Research questions or hypotheses', conf: b.marked ? 'direct' : 'check' };
    } },
  { id: 'hypotheses', group: 'theory', label: 'Hypotheses', short: 'Hypotheses',
    prompt: 'State each hypothesis.',
    derive: o => { const b = box(o); return b.hypotheses ? { value: lines(splitHypothesisItems(b.hypotheses)), source: 'Research questions or hypotheses', conf: 'direct' } : null; } },
  { id: 'theory_link', group: 'theory', label: 'Which theory each hypothesis comes from', short: 'Link to theories',
    prompt: 'Say which theory or account each hypothesis follows from.' },
  { id: 'predictions', group: 'theory', label: 'Predicted results for each hypothesis', short: 'Predictions',
    prompt: 'Spell out the predicted result for each hypothesis (mutually exclusive, all of them).',
    derive: o => { const b = box(o); return b.predictions ? { value: lines(splitHypothesisItems(b.predictions)), source: 'Research questions or hypotheses', conf: 'direct' } : null; } },
  { id: 'prediction_map', group: 'theory', label: 'Which effect in the analysis tests each prediction', short: 'Prediction \u2192 effect',
    prompt: 'Map each prediction to an effect in the planned analysis.' },

  // Participants
  { id: 'n_total', group: 'participants', label: 'Sample size', short: 'Sample size',
    prompt: 'How many participants, in total and per group?',
    derive: o => {
      if (!o['Sample size']) return null;
      return { value: lines([o['Sample size'],
        o['Starting and stopping rules'] && 'Stopping rule: ' + o['Starting and stopping rules'],
        o['Sample size rationale'] && 'Rationale: ' + o['Sample size rationale']]),
        source: ['Sample size', o['Starting and stopping rules'] && 'Starting and stopping rules', o['Sample size rationale'] && 'Sample size rationale'].filter(Boolean).join(' + '), conf: 'direct' };
    } },
  { id: 'population', group: 'participants', label: 'Who the participants are', short: 'Participants',
    prompt: 'Who are they? Age range, mean age, location, population.' },
  { id: 'features', group: 'participants', label: 'Specific features needed (e.g. language, proficiency)', short: 'Required features',
    prompt: 'Which specific features did participants need (native language, proficiency\u2026)?',
    derive: o => {
      const f = factorItems(o['Manipulated variables']).filter(s => /between/i.test(s));
      return f.length ? { value: lines(f), source: 'Manipulated variables (between-subjects factors)', conf: 'check' } : null;
    } },
  { id: 'excluded', group: 'participants', label: 'Participants excluded, with numbers and reasons', short: 'Excluded',
    prompt: 'How many were excluded and why? e.g. \u201Canswering too many control questions incorrectly (N=5), technical difficulties (N=2)\u201D.' },
  { id: 'recruitment', group: 'participants', label: 'How and where participants were recruited', short: 'Recruitment',
    prompt: 'How and where were participants recruited (e.g. Prolific)?',
    derive: o => osf('Data collection procedures', o['Data collection procedures']) },
  { id: 'ethics', group: 'participants', label: 'Ethics approval and informed consent', short: 'Ethics',
    prompt: 'Which committee approved the study, and how was consent obtained?' },
  { id: 'compensation', group: 'participants', label: 'Compensation', short: 'Compensation',
    prompt: 'Were participants compensated? How?' },

  // Materials and procedure (experimental)
  { id: 'test_items', group: 'materials', label: 'Examples of test sentences/items', short: 'Test items', kind: 'experimental',
    prompt: 'Give examples of test sentences or items.' },
  { id: 'expected_behaviour', group: 'materials', label: 'Expected behaviour for each test item, and why', short: 'Expected behaviour', kind: 'experimental',
    prompt: 'Walk through the expected behaviour for each sentence type, and why.' },
  { id: 'controls', group: 'materials', label: 'Examples of controls', short: 'Controls', kind: 'experimental',
    prompt: 'Give examples of control items.' },
  { id: 'controls_expected', group: 'materials', label: 'Expected behaviour for controls, and why', short: 'Controls: expected', kind: 'experimental',
    prompt: 'Walk through the expected behaviour for the controls, and why.' },
  { id: 'controls_rationale', group: 'materials', label: 'What the controls control for', short: 'Controls: rationale', kind: 'experimental',
    prompt: 'Explain why these are effective controls \u2013 what do they control for?' },
  { id: 'fillers', group: 'materials', label: 'Fillers', short: 'Fillers', kind: 'experimental',
    prompt: 'Describe any fillers.' },
  { id: 'item_counts', group: 'materials', label: 'Number of test items, controls and fillers', short: 'Item counts', kind: 'experimental',
    prompt: 'Give the total number of test items, controls and fillers.' },
  { id: 'exclusion', group: 'materials', label: 'Exclusion criteria', short: 'Exclusion criteria',
    prompt: 'Give the exclusion criteria.',
    derive: o => osf('Data inclusion and exclusion', o['Data inclusion and exclusion']) },
  { id: 'procedure', group: 'materials', label: 'Procedure: what a participant experiences', short: 'Procedure', kind: 'experimental',
    prompt: 'Describe the exact experience of a participant, from starting the study to submitting data.',
    derive: o => {
      const c = sentences(o['Study design']).filter(s => /counterbalanc|random|latin/i.test(s));
      const parts = [o['Randomization'], ...c].filter(Boolean);
      return parts.length ? { value: lines(parts), source: ['Randomization', c.length && 'Study design (counterbalancing)'].filter(Boolean).join(' + '), conf: 'check' } : null;
    } },
  // Materials (naturalistic / corpus studies)
  { id: 'corpus_content', group: 'materials', label: 'Corpus: type of data', short: 'Content', kind: 'naturalistic', prompt: 'What type of data is it?' },
  { id: 'corpus_participants', group: 'materials', label: 'Corpus: participants', short: 'Participants', kind: 'naturalistic', prompt: 'Who produced the data (if not described above)?' },
  { id: 'corpus_languages', group: 'materials', label: 'Corpus: language(s)', short: 'Languages', kind: 'naturalistic', prompt: 'Which language(s)?' },
  { id: 'corpus_quantity', group: 'materials', label: 'Corpus: quantity of data', short: 'Quantity', kind: 'naturalistic', prompt: 'How much data \u2013 utterances, files, number of participants?' },
  { id: 'search_procedure', group: 'materials', label: 'Corpus: search procedure', short: 'Search', kind: 'naturalistic', prompt: 'Describe the search procedure, with examples.' },
  { id: 'coding_procedure', group: 'materials', label: 'Corpus: coding procedure', short: 'Coding', kind: 'naturalistic', prompt: 'Describe the coding procedure, with examples.' },

  // Design and analysis
  { id: 'iv', group: 'design', label: 'Independent variables (factors and levels)', short: 'Independent variables',
    prompt: 'Spell out the independent variables, their levels, and whether each is between or within.',
    derive: o => { const f = factorItems(o['Manipulated variables']); return f.length ? { value: lines(f), source: 'Manipulated variables', conf: 'direct' } : null; } },
  { id: 'dv', group: 'design', label: 'Dependent variables', short: 'Dependent variables',
    prompt: 'Spell out the dependent variable(s).',
    derive: o => o['Measured variables'] ? { value: lines([o['Measured variables'], o['Indices'] && 'Index: ' + o['Indices']]), source: ['Measured variables', o['Indices'] && 'Indices'].filter(Boolean).join(' + '), conf: 'direct' } : null },
  { id: 'design_summary', group: 'design', label: 'Design (for the design table)', short: 'Design',
    prompt: 'Describe the design, e.g. \u201C2 (between) \u00D7 2 (within)\u201D, and add a table.',
    derive: o => osf('Study design', o['Study design']) },
  { id: 'planned_analysis', group: 'design', label: 'Planned analysis', short: 'Planned analysis',
    prompt: 'Outline the planned analysis.',
    derive: o => o['Statistical models'] ? { value: lines([o['Statistical models'], o['Inference criteria'] && 'Inference criteria: ' + o['Inference criteria']]), source: ['Statistical models', o['Inference criteria'] && 'Inference criteria'].filter(Boolean).join(' + '), conf: 'direct' } : null },
  { id: 'analytic_approach', group: 'design', label: 'Analytic approach in brief', short: 'Approach',
    prompt: 'Briefly describe the analytic approach (regression? exploratory? qualitative?).',
    derive: o => { const s = sentences(o['Statistical models'])[0]; return s ? { value: s, source: 'Statistical models (first sentence)', conf: 'check' } : null; } },
  { id: 'model_package', group: 'design', label: 'Model: software / R package and formula', short: 'Package',
    prompt: 'Which software or R package, and what model formula?' },
  { id: 'model_fixed', group: 'design', label: 'Fixed effects', short: 'Fixed effects',
    prompt: 'List the fixed effects.',
    derive: o => {
      const f = factorItems(o['Manipulated variables']);
      return f.length > 1 ? { value: lines(f.map(s => s.replace(/:.*$/, '').trim())), source: 'Manipulated variables (factor names)', conf: 'check' } : null;
    } },
  { id: 'coding', group: 'design', label: 'Coding of the factors (sum/effect/treatment)', short: 'Coding',
    prompt: 'How are the factors coded (sum, effect, treatment)?',
    derive: o => osf('Transformations', o['Transformations']) },
  { id: 'model_random', group: 'design', label: 'Random effects', short: 'Random effects',
    prompt: 'List the random effects.',
    derive: o => { const s = sentences(o['Statistical models']).filter(x => /random|intercept/i.test(x)); return s.length ? { value: lines(s), source: 'Statistical models (sentence mentioning random effects)', conf: 'check' } : null; } },
  { id: 'model_slopes', group: 'design', label: 'Random slopes (or why only intercepts)', short: 'Slopes',
    prompt: 'Which slopes are included, or if only intercepts, why?',
    derive: o => { const s = sentences(o['Statistical models']).filter(x => /slope/i.test(x)); return s.length ? { value: lines(s), source: 'Statistical models (sentence mentioning slopes)', conf: 'check' } : null; } },

  // Results
  { id: 'results_summary', group: 'results', label: 'Main result, in a form that matches one of the predictions', short: 'Result',
    prompt: 'State the main result in a form that matches one of the predictions.' },
  { id: 'results_description', group: 'results', label: 'The results graph, in terms of the variables', short: 'Graph',
    prompt: 'Describe the graph in terms of the independent and dependent variables.' },
  { id: 'results_hypotheses', group: 'results', label: 'Which hypotheses fit the results, and which do not', short: 'Hypotheses',
    prompt: 'Which hypotheses are consistent with the results, and which are inconsistent?' },
  { id: 'results_stats', group: 'results', label: 'Statistical results (effects with parameters)', short: 'Effects',
    prompt: 'Report each main effect and interaction with its parameters.' },
  { id: 'results_interaction', group: 'results', label: 'Explanation of any significant interaction', short: 'Interaction',
    prompt: 'Explain what any significant interaction is (e.g. an effect of X for Y1 but not Y2).' },
  { id: 'results_posthoc', group: 'results', label: 'Post hoc tests', short: 'Post hoc',
    prompt: 'Report any post hoc tests needed to show the direction of the interaction.' },
  { id: 'results_predictions', group: 'results', label: 'How each effect relates to each prediction', short: 'Effects \u2192 predictions',
    prompt: 'Relate each effect to the predictions: which hypotheses is it consistent with, and which not?' },

  // Discussion
  { id: 'theories_revisit', group: 'discussion', label: 'What the results mean for each theory', short: 'Theories revisited',
    prompt: 'What do the results mean for each of the theories?' },
  { id: 'broader', group: 'discussion', label: 'Broader implications', short: 'Implications',
    prompt: 'What are the broader implications (typology, change, acquisition\u2026)?' },
  { id: 'future', group: 'discussion', label: 'Future directions', short: 'Future directions',
    prompt: 'What are the future directions?' },
];
export const FIELD_BY_ID = Object.fromEntries(FIELDS.map(f => [f.id, f]));

// Registration items the templates have no bullet for (shown so nothing is silently dropped)
export const UNUSED_OSF = ['License', 'Subjects', 'Tags', 'Foreknowledge of data or evidence',
  'Explanation of foreknowledge and managing unintended influences', 'Study type', 'Intention for causal interpretation',
  'Blinding of experimental treatments', 'Additional blinding during research or analysis', 'Missing data',
  'Other planned analysis', 'Context and additional information'];

// ---- bullet rules -----------------------------------------------------------
// [heading, label, bullet text, [field ids]]  - each string is matched as a
// case-insensitive "starts with"; null matches anything. A rule whose bullet is
// a plain paragraph (not a list item) gets its details in new paragraphs below.
export const PAPER_RULES = [
  ['1. Introduction', 'Paragraph 1: context', 'Introduce phenomenon', ['background']],
  ['1. Introduction', 'Paragraph 1: context', 'Give examples', ['examples']],
  ['1. Introduction', 'Paragraph 1: context', '1-2 sentences on existing theories', ['theories']],
  ['1. Introduction', 'Paragraph 2: this study', 'Aim of this study', ['aim']],
  ['1. Introduction', 'Paragraph 2: this study', 'What the study finds', ['results_summary']],

  ['2. Literature Review', 'Introduction paragraph', '1-2 sentences on main theories', ['theories']],
  ['2. Literature Review', 'Introduction paragraph', 'How this study addresses the theories', ['gap']],

  ['2.x current study', 'Paragraph 1', 'Restate gap in the literature', ['gap']],
  ['2.x current study', 'Paragraph 1', 'Explain how this study is addressing the gap', ['aim']],
  ['2.x current study', 'Paragraph 2', 'Research questions', ['research_questions']],
  ['2.x current study', 'Paragraph 2', 'Hypotheses', ['hypotheses', 'theory_link']],
  ['2.x current study', 'Paragraph 3', 'For each hypothesis, spell out predicted result', ['predictions']],

  ['3. Methods', 'Introductory paragraph', 'brief description of methodological approach', ['design_summary', 'dv']],
  ['3. Methods', 'Introductory paragraph', 'Brief description of population/participants', ['n_total', 'population']],

  ['3.1 participants', 'Paragraph 1', 'How many participants', ['n_total']],
  ['3.1 participants', 'Paragraph 1', 'Who?', ['population']],
  ['3.1 participants', 'Paragraph 1', 'Specific features needed', ['features']],
  ['3.1 participants', 'Paragraph 1', 'Any excluded?', ['excluded']],
  ['3.1 participants', 'Paragraph 2', 'How/where were participants recruited', ['recruitment']],
  ['3.1 participants', 'Paragraph 2', 'Ethics approval and informed consent', ['ethics']],
  ['3.1 participants', 'Paragraph 2', 'Any compensation', ['compensation']],

  ['3.2 materials', 'Paragraph 1 (for experimental)', 'Give examples of test sentences', ['test_items']],
  ['3.2 materials', 'Paragraph 1 (for experimental)', 'Walk through expected behavior for each sentence', ['expected_behaviour']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Give examples of controls', ['controls']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Walk through expected behavior for controls', ['controls_expected']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Explain why these are effective controls', ['controls_rationale']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Describe any fillers', ['fillers']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Give total number of test items', ['item_counts']],
  ['3.2 materials', 'Paragraph 2 (for experimental)', 'Give exclusion criteria', ['exclusion']],
  ['3.2 materials', 'Paragraph 3 (for experimental)', 'Describe the exact experience', ['procedure']],
  ['3.2 materials', 'Paragraph 1 (for naturalistic)', 'Content - what type of data', ['corpus_content']],
  ['3.2 materials', 'Paragraph 1 (for naturalistic)', 'Participants (if not described above)', ['corpus_participants']],
  ['3.2 materials', 'Paragraph 1 (for naturalistic)', 'Language(s)', ['corpus_languages']],
  ['3.2 materials', 'Paragraph 1 (for naturalistic)', 'Quantity of data', ['corpus_quantity']],
  ['3.2 materials', null, 'Paragraph 2 (for naturalistic)', ['search_procedure']],
  ['3.2 materials', null, 'Paragraph 3 (for naturalistic)', ['coding_procedure']],

  ['3.3 design', null, 'Spell out independent and dependent variables', ['iv', 'dv']],
  ['3.3 design', null, 'Give a table to illustrate design', ['design_summary']],
  ['3.3 design', null, 'Outline planned analysis', ['planned_analysis']],

  ['3.4 predictions', null, 'Review predictions from the', ['predictions']],
  ['3.4 predictions', null, '***each prediction from 2.x needs to be mapped', ['prediction_map']],

  ['4. Results', 'Introduction paragraph', 'Brief description of analytic approach', ['analytic_approach']],
  ['4. Results', 'Introduction paragraph', 'Brief summary of the result', ['results_summary']],
  ['4. Results', 'Description of results paragraph', 'Describe the graph', ['results_description']],
  ['4. Results', 'Description of results paragraph', 'Review which hypotheses are consistent', ['results_hypotheses']],
  ['4. Results', 'Stats paragraph 1', 'Describe model', ['model_package']],
  ['4. Results', 'Stats paragraph 1', 'Fixed effects', ['model_fixed']],
  ['4. Results', 'Stats paragraph 1', 'Levels', ['iv']],
  ['4. Results', 'Stats paragraph 1', 'Coding', ['coding']],
  ['4. Results', 'Stats paragraph 1', 'Random effects', ['model_random']],
  ['4. Results', 'Stats paragraph 1', 'Slopes included', ['model_slopes']],
  ['4. Results', 'Stats paragraph 2', 'Present results', ['results_stats']],
  ['4. Results', null, 'explain what the interaction is', ['results_interaction']],
  ['4. Results', null, 'If needed: posthoc tests', ['results_posthoc']],
  ['4. Results', null, 'Relate effects to each of the predictions', ['results_predictions']],
  ['4. Results', 'Results discussion paragraph', 'Recap of experiment', ['aim', 'results_summary']],

  ['5. Discussion', 'Discussion paragraph 1', 'Research question', ['research_questions']],
  ['5. Discussion', 'Discussion paragraph 1', 'Hypotheses', ['hypotheses']],
  ['5. Discussion', 'Discussion paragraph 1', 'Results', ['results_summary']],
  ['5. Discussion', 'Discussion paragraph 1', 'Revisit previous theories', ['theories_revisit']],
  ['5. Discussion', 'Discussion paragraph 1', 'Any broader implications', ['broader']],
  ['5. Discussion', 'Discussion paragraph 1', 'Future directions', ['future']],
  ['5.4 Conclusion', null, 'Aim of study', ['aim']],
  ['5.4 Conclusion', null, 'Results of study', ['results_summary']],
  ['5.4 Conclusion', null, 'Implications of study', ['broader']],
  ['5.4 Conclusion', null, 'Future directions', ['future']],
];

export const ABSTRACT_RULES = [
  [null, '1st paragraph', '- 1 sentence: explain the research context', ['background']],
  [null, '1st paragraph', '- 1-2 sentences: what do we know', ['prior_findings']],
  [null, '1st paragraph', '- 1-2 sentences: what is the focus', ['gap', 'aim']],
  [null, '2nd paragraph', '- 1 sentence: hypothesis 1', ['hypotheses', 'predictions']],
  [null, '3rd paragraph', '- 1 sentence: number of participants', ['n_total', 'population']],
  [null, '3rd paragraph', '- 2-3 sentences: experimental design', ['design_summary', 'iv']],
  [null, '3rd paragraph', '- 1 sentence: any further details', ['dv', 'fillers']],
  [null, '4th paragraph', '- 1 sentence: main effects', ['results_stats']],
  [null, '4th paragraph', '- 1-2 sentences: explanation of each effect', ['results_interaction']],
  [null, '5th paragraph', '- 1-2 sentences: explain which prediction', ['results_hypotheses']],
  [null, '5th paragraph', '- 1-2 sentences: explain the implications', ['broader', 'theories_revisit']],
  [null, '5th paragraph', '- 1 sentence: future directions', ['future']],
];

export const TEMPLATES = {
  paper: { key: 'paper', title: 'Paper', file: 'templates/Paper_template.docx', download: 'Paper_template_filled.docx',
    rules: PAPER_RULES, mode: 'inline', titleParagraph: 'Paper template' },
  abstract: { key: 'abstract', title: 'Conference abstract', file: 'templates/Conference_abstract_template.docx', download: 'Conference_abstract_filled.docx',
    rules: ABSTRACT_RULES, mode: 'below', titleParagraph: 'Title' },
};

// registration items -> { fieldId: { value, source, conf } } for every field with a source
export function deriveFields(items) {
  const out = {};
  for (const f of FIELDS) {
    if (!f.derive) continue;
    const d = f.derive(items || {});
    if (d && d.value) out[f.id] = d;
  }
  return out;
}
