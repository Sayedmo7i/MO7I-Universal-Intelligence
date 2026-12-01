/**
 * MO7I Universal Intelligence v2.6.3 Acceptance Test Suite
 * MUQTAREN Brand Execution Summary Section
 *
 * Tests:
 * 2.6.3.1: ACTIVE summary with evidence sub-lines when skill installed + visual task
 * 2.6.3.2: SKIPPED summary when skill installed + non-visual task
 * 2.6.3.3: OPTED OUT summary when brand: none / brand: <other>
 * 2.6.3.4: Brand section omitted entirely when muqtaren-brand is not installed
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { routeCommand, formatBrandSummarySection } = require('../src/commands/command-router');

let passedTests = 0;
let failedTests = 0;

function runTest(num, description, fn) {
  try {
    fn();
    passedTests++;
    console.log(`[PASS] Test 2.6.3.${num}: ${description}`);
  } catch (err) {
    failedTests++;
    console.error(`[FAIL] Test 2.6.3.${num}: ${description} - ${err.message}`);
    throw err;
  }
}

function makeTempProject() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mo7i-brand-sum-'));
}

function installMuqtarenBrand(projectDir) {
  const skillDir = path.join(projectDir, '.agents', 'skills', 'muqtaren-brand');
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '---\nname: muqtaren-brand\ndescription: test stub\n---\n# stub\n');
}

console.log('=== MO7I v2.6.3 MUQTAREN Brand Execution Summary Suite ===\n');

const tmpActive = makeTempProject();
const tmpSkipped = makeTempProject();
const tmpOptOut = makeTempProject();
const tmpAbsent = makeTempProject();

try {
  runTest(1, 'ACTIVE summary includes brand section and evidence sub-lines', () => {
    installMuqtarenBrand(tmpActive);
    const res = routeCommand('Build a responsive UI layout with dark mode theme', tmpActive, {
      brandReport: {
        referencesLoaded: ['DESIGN.md', 'voice.md'],
        tokensApplied: ['--mq-pine', '--mq-emerald'],
        themeVerified: 'light + dark',
        rtlVerified: true,
        assetsUsed: ['muqtaren-symbol.svg'],
        assetsPendingFallback: ['logo-horizontal-dark.png'],
        imports: ['shadcn/ui Dialog (MIT) → ported to Blade'],
        brandChangedFiles: ['a.css', 'b.blade.php', 'c.js'],
        flags: { contrast: 'PASS', conflicts: [], deviations: 0 },
        checklist: { status: 'PASS', pass: '8/8' }
      }
    });

    assert.strictEqual(res.brandInstalled, true);
    assert.strictEqual(res.brandActivated, true);
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: ACTIVE (visual task)'));
    assert.ok(res.output.includes('📚 References loaded: DESIGN.md, voice.md'));
    assert.ok(res.output.includes('🎛️ Tokens applied: --mq-pine, --mq-emerald; light + dark; RTL ✓'));
    assert.ok(res.output.includes('🖼️ Assets: muqtaren-symbol.svg; pending fallback: logo-horizontal-dark.png'));
    assert.ok(res.output.includes('🧩 Imports: shadcn/ui Dialog (MIT) → ported to Blade'));
    assert.ok(res.output.includes('📝 Brand changes: 3 (a.css, b.blade.php, c.js)'));
    assert.ok(res.output.includes('⚠️ Flags: contrast PASS; conflicts: none; deviations: 0'));
    assert.ok(res.output.includes('✅ Brand checklist: PASS (8/8)'));
    assert.ok(Array.isArray(res.brandSummaryLines));
    assert.ok(res.brandSummaryLines.length <= 8, 'Brand section must stay under 8 lines');
    assert.ok(res.summary.brandSection.length > 0);
  });

  runTest(2, 'SKIPPED summary when skill installed and task is non-visual', () => {
    installMuqtarenBrand(tmpSkipped);
    const res = routeCommand('Add a Postgres migration for the users table', tmpSkipped);
    assert.strictEqual(res.brandInstalled, true);
    assert.strictEqual(res.isVisualTask, false);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: SKIPPED (non-visual task)'));
    assert.ok(!res.output.includes('📚 References loaded:'));
    assert.ok(!res.output.includes('✅ Brand checklist:'));
    assert.strictEqual(res.brandSummaryLines.length, 1);
  });

  runTest(3, 'OPTED OUT summary when brand: none is configured', () => {
    installMuqtarenBrand(tmpOptOut);
    fs.mkdirSync(path.join(tmpOptOut, '.mo7i'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpOptOut, '.mo7i', 'project-profile.json'),
      JSON.stringify({ id: 'opt-out', type: 'Generic Workspace', brand: 'none', existingSkills: ['muqtaren-brand'] }, null, 2)
    );
    const res = routeCommand('Redesign the dashboard UI components', tmpOptOut);
    assert.strictEqual(res.brandInstalled, true);
    assert.strictEqual(res.brandOptOut, true);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: OPTED OUT (brand: none)'));
    assert.ok(!res.output.includes('📚 References loaded:'));
  });

  runTest(4, 'Brand section omitted entirely when muqtaren-brand is not installed', () => {
    const res = routeCommand('Build a responsive UI layout with dark mode theme', tmpAbsent);
    assert.strictEqual(res.brandInstalled, false);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(!res.output.includes('🎨 MUQTAREN Brand:'));
    assert.deepStrictEqual(res.brandSummaryLines, []);
    assert.deepStrictEqual(res.summary.brandSection, []);
  });

  runTest(5, 'formatBrandSummarySection ACTIVE without evidence still reports Flags/Checklist as NOT RUN', () => {
    const lines = formatBrandSummarySection({
      brandInstalled: true,
      isVisualTask: true,
      brandOptOut: false,
      brandReport: null
    });
    assert.strictEqual(lines[0], '• 🎨 MUQTAREN Brand: ACTIVE (visual task)');
    assert.ok(lines.some((l) => l.includes('⚠️ Flags: contrast NOT RUN')));
    assert.ok(lines.some((l) => l.includes('✅ Brand checklist: NOT RUN')));
    assert.ok(lines.length <= 8);
    assert.ok(!lines.some((l) => l.includes('📚 References loaded:')));
  });
} finally {
  for (const dir of [tmpActive, tmpSkipped, tmpOptOut, tmpAbsent]) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log(`\nAll ${passedTests} v2.6.3 MUQTAREN Brand Execution Summary Tests Passed Successfully!\n`);
