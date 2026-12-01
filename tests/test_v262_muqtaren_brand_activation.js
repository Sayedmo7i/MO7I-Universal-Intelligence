/**
 * MO7I Universal Intelligence v2.6.2 Acceptance Test Suite
 * MUQTAREN Brand Layer — Default-on Visual Task Activation
 *
 * Tests:
 * 2.6.2.1: Visual task auto-activates muqtaren-brand when skill is installed
 * 2.6.2.2: Non-visual task does not activate muqtaren-brand
 * 2.6.2.3: brand: none opts out (silent activation)
 * 2.6.2.4: brand: <other> opts out (silent activation)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { routeCommand } = require('../src/commands/command-router');

let passedTests = 0;
let failedTests = 0;

function runTest(num, description, fn) {
  try {
    fn();
    passedTests++;
    console.log(`[PASS] Test 2.6.2.${num}: ${description}`);
  } catch (err) {
    failedTests++;
    console.error(`[FAIL] Test 2.6.2.${num}: ${description} - ${err.message}`);
    throw err;
  }
}

function makeTempProject() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mo7i-brand-act-'));
}

function installMuqtarenBrand(projectDir) {
  const skillDir = path.join(projectDir, '.agents', 'skills', 'muqtaren-brand');
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '---\nname: muqtaren-brand\ndescription: test stub\n---\n# stub\n');
}

console.log('=== MO7I v2.6.2 MUQTAREN Brand Default-on Activation Suite ===\n');

const tmpVisual = makeTempProject();
const tmpNonVisual = makeTempProject();
const tmpNone = makeTempProject();
const tmpOther = makeTempProject();

try {
  runTest(1, 'Visual task auto-activates muqtaren-brand when skill is installed', () => {
    installMuqtarenBrand(tmpVisual);
    const res = routeCommand('Build a responsive UI layout with dark mode theme', tmpVisual);
    assert.strictEqual(res.status, 'DISPATCHED');
    assert.strictEqual(res.isVisualTask, true);
    assert.strictEqual(res.brandInstalled, true);
    assert.strictEqual(res.brandOptOut, false);
    assert.strictEqual(res.brandActivated, true);
    assert.strictEqual(res.domain, 'UI/UX & Visual Design');
    assert.ok(res.skillsActivated.includes('muqtaren-brand'), 'skillsActivated must include muqtaren-brand');
    assert.ok(res.output.includes('Brand Layer: MUQTAREN'), 'Output must announce brand layer activation');
  });

  runTest(2, 'Non-visual task does not activate muqtaren-brand', () => {
    installMuqtarenBrand(tmpNonVisual);
    const res = routeCommand('Add a Postgres migration for the users table', tmpNonVisual);
    assert.strictEqual(res.status, 'DISPATCHED');
    assert.strictEqual(res.isVisualTask, false);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(!res.output.includes('Brand Layer: MUQTAREN'), 'Output must not announce brand activation');
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: SKIPPED (non-visual task)'));
  });

  runTest(3, 'brand: none opts out and stays silent on visual tasks', () => {
    installMuqtarenBrand(tmpNone);
    fs.mkdirSync(path.join(tmpNone, '.mo7i'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpNone, '.mo7i', 'project-profile.json'),
      JSON.stringify({ id: 'opt-out-none', type: 'Generic Workspace', brand: 'none', existingSkills: ['muqtaren-brand'] }, null, 2)
    );
    const res = routeCommand('Redesign the dashboard UI components and RTL layout', tmpNone);
    assert.strictEqual(res.isVisualTask, true);
    assert.strictEqual(res.brandOptOut, true);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(res.output.includes('Brand Layer: Opted out'));
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: OPTED OUT (brand: none)'));
  });

  runTest(4, 'brand: <other> opts out and stays silent on visual tasks', () => {
    installMuqtarenBrand(tmpOther);
    fs.writeFileSync(
      path.join(tmpOther, 'AGENTS.md'),
      '# Agents\n\n## Brand\n\nbrand: acme-corp\n'
    );
    const res = routeCommand('Polish the landing page banner and logo treatment', tmpOther);
    assert.strictEqual(res.isVisualTask, true);
    assert.strictEqual(res.brandOptOut, true);
    assert.strictEqual(res.brandActivated, false);
    assert.ok(res.output.includes('Brand Layer: Opted out'));
    assert.ok(res.output.includes('🎨 MUQTAREN Brand: OPTED OUT (brand: acme-corp)'));
  });
} finally {
  for (const dir of [tmpVisual, tmpNonVisual, tmpNone, tmpOther]) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log(`\nAll ${passedTests} v2.6.2 MUQTAREN Brand Activation Tests Passed Successfully!\n`);
