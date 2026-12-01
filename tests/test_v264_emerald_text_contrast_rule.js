/**
 * MO7I Universal Intelligence v2.6.4 Acceptance Test Suite
 * MUQTAREN green-text contrast rule (#16A34A restricted)
 *
 * Fails if brand references instruct agents to use #16A34A for normal-size text
 * on light surfaces without the large-text / icons-only restriction.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const BRAND_ROOTS = [
  path.join(REPO, 'skills', 'muqtaren-brand'),
  path.join(REPO, '.agents', 'skills', 'muqtaren-brand')
];

let passedTests = 0;

function runTest(num, description, fn) {
  try {
    fn();
    passedTests++;
    console.log(`[PASS] Test 2.6.4.${num}: ${description}`);
  } catch (err) {
    console.error(`[FAIL] Test 2.6.4.${num}: ${description} - ${err.message}`);
    throw err;
  }
}

function walkMarkdown(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function collectBadGuidance(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const bad = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/#16A34A/i.test(line)) continue;

    const lower = line.toLowerCase();
    const allowsRestricted =
      /large|24px|18\.66|18px\+?\s*bold|icons?\/graphics|icons?\s+and\s+graphics|non-text|never normal|only for large|restricted/.test(lower);
    const suggestsNormalUse =
      /normal[- ]size|body text|for (emerald[- ])?text on (white|canvas)|emerald-colored text on white|use `#16a34a` for|use #16a34a for/.test(lower)
      || (/emerald-on-white text/.test(lower) && !allowsRestricted);

    // Historical/guide notes that explicitly say FAIL for normal are OK if they also restrict or name Pine as the fix.
    const isFailRecording =
      /fail|deliberately restrict|canonical rule|not `#16a34a`|not #16a34a|use pine/i.test(line);

    if (suggestsNormalUse && !allowsRestricted && !isFailRecording) {
      bad.push({ file: filePath, line: i + 1, text: line.trim() });
    }

    // Explicit anti-pattern: role cell that maps #16A34A to unrestricted emerald text on white/Canvas.
    if (/emerald-colored text on white\/canvas backgrounds/i.test(line) && !/large|only|never normal/i.test(line)) {
      bad.push({ file: filePath, line: i + 1, text: line.trim() });
    }
  }
  return bad;
}

console.log('=== MO7I v2.6.4 MUQTAREN #16A34A Contrast Rule Suite ===\n');

runTest(1, 'DESIGN.md documents Pine for normal green text and computed #16A34A ratios', () => {
  const design = fs.readFileSync(path.join(REPO, 'skills', 'muqtaren-brand', 'references', 'DESIGN.md'), 'utf8');
  assert.ok(/Normal-size.*green text.*Pine `#0F4C3A`|#0F4C3A`.*Normal-size.*green text/i.test(design)
    || /normal-size green text on Canvas\/white uses \*\*Pine `#0F4C3A`\*\*/i.test(design)
    || /Normal-size\*\* green text on Canvas\/white \(links/.test(design)
    || /Normal-size green text on Canvas\/white = Pine `#0F4C3A`/.test(design)
    || /\*\*Normal-size\*\* green text on Canvas\/white/.test(design),
    'DESIGN.md must state Pine for normal-size green text');
  assert.ok(design.includes('9.49:1'), 'Must record Pine on Canvas ratio 9.49:1');
  assert.ok(design.includes('9.93:1'), 'Must record Pine on White ratio 9.93:1');
  assert.ok(design.includes('3.15:1'), 'Must record #16A34A on Canvas ratio 3.15:1');
  assert.ok(design.includes('3.30:1'), 'Must record #16A34A on White ratio 3.30:1');
  assert.ok(/guide's own CSS uses `#16A34A`/i.test(design) || /Guide CSS uses `#16A34A`/i.test(design),
    'Must note that the guide CSS uses #16A34A and we restrict it');
});

runTest(2, 'SKILL.md non-negotiables forbid #16A34A for normal-size text', () => {
  const skill = fs.readFileSync(path.join(REPO, 'skills', 'muqtaren-brand', 'SKILL.md'), 'utf8');
  assert.ok(/Normal-size green text on Canvas\/white = Pine `#0F4C3A`/.test(skill));
  assert.ok(/not `#16A34A`/.test(skill));
  assert.ok(/`#16A34A` only for large text/.test(skill) || /`#16A34A` only on large text/.test(skill));
});

runTest(3, 'No brand reference instructs #16A34A for unrestricted normal-size text', () => {
  const files = BRAND_ROOTS.flatMap(walkMarkdown);
  assert.ok(files.length > 0, 'Expected brand markdown files');
  const bad = files.flatMap(collectBadGuidance);
  assert.deepStrictEqual(
    bad,
    [],
    bad.length
      ? `Forbidden normal-size #16A34A guidance:\n${bad.map((b) => `${b.file}:${b.line}: ${b.text}`).join('\n')}`
      : ''
  );
});

runTest(4, 'Mirrored .agents DESIGN.md matches skills/DESIGN.md for the green-text rule', () => {
  const a = fs.readFileSync(path.join(REPO, 'skills', 'muqtaren-brand', 'references', 'DESIGN.md'), 'utf8');
  const b = fs.readFileSync(path.join(REPO, '.agents', 'skills', 'muqtaren-brand', 'references', 'DESIGN.md'), 'utf8');
  assert.strictEqual(a, b, '.agents DESIGN.md must stay in sync with skills/DESIGN.md');
});

console.log(`\nAll ${passedTests} v2.6.4 MUQTAREN #16A34A Contrast Rule Tests Passed Successfully!\n`);
