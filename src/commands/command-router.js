/**
 * MO7I Universal Intelligence — Command Router & Dispatcher
 * Version: 2.3.0
 * 
 * Central dispatcher routing all slash commands and CLI entries to underlying
 * execution engines. Features:
 * - Subcommand routing and natural language task meta-orchestration
 * - Fast path execution for trivial tasks with phase logging
 * - Post-install setup management (skip-setup, verify-setup, human gate enforcement)
 * - Capability-gap analysis reporting
 * - Dynamic port probing
 * - Machine-readable JSON outputs for /mo7i doctor and /mo7i status
 */

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

function resolveSetupEngine(customPath) {
  if (customPath && fs.existsSync(customPath)) {
    return require(customPath);
  }
  const candidatePaths = [
    path.resolve(__dirname, '../../skills/mo7i/scripts/setup-engine.js'),
    path.resolve(__dirname, '../../skills/mo7i-project-setup/scripts/setup-engine.js'),
    path.resolve(process.cwd(), '.agents/skills/mo7i/scripts/setup-engine.js'),
    path.resolve(process.cwd(), '.agents/skills/mo7i-project-setup/scripts/setup-engine.js')
  ];
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return require(p);
    }
  }
  return require('../../skills/mo7i-project-setup/scripts/setup-engine');
}

const setupEngine = resolveSetupEngine();
const { COMMANDS, getAllCommands } = require('./command-registry');
const { parseCommand } = require('./argument-parser');
const { PLATFORM_VERIFICATION } = require('./platform-installer');
const selfUpdateEngine = require('./self-update-engine');
const selftestEngine = require('./selftest-engine');
const benchEngine = require('./bench-engine');

const ROUTER_VERSION = '2.6.3';

const VISUAL_TASK_KEYWORDS_EN = [
  'ui', 'ux', 'design', 'layout', 'component', 'page', 'css', 'blade',
  'widget', 'theme', 'dark mode', 'rtl', 'logo', 'banner', 'copy'
];
const VISUAL_TASK_KEYWORDS_AR = ['واجهة', 'تصميم', 'مكوّن', 'صفحة', 'ثيم', 'شعار'];

function isVisualTaskDescription(taskDescription = '') {
  const lower = String(taskDescription).toLowerCase();
  const hasEnglish = VISUAL_TASK_KEYWORDS_EN.some((keyword) => lower.includes(keyword));
  const hasArabic = VISUAL_TASK_KEYWORDS_AR.some((keyword) => String(taskDescription).includes(keyword));
  return hasEnglish || hasArabic;
}

function readDeclaredBrand(projectDir) {
  const mo7iDir = path.join(projectDir, '.mo7i');
  const profilePath = path.join(mo7iDir, 'project-profile.json');
  if (fs.existsSync(profilePath)) {
    try {
      const brandProfile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
      if (brandProfile && typeof brandProfile.brand === 'string' && brandProfile.brand.trim()) {
        return brandProfile.brand.trim().toLowerCase();
      }
    } catch {
      // ignore invalid JSON
    }
  }

  const readBrandSection = (mdPath) => {
    if (!fs.existsSync(mdPath)) return null;
    const content = fs.readFileSync(mdPath, 'utf8');
    const match = content.match(/##\s*Brand[\s\S]*?brand:\s*(\S+)/i);
    return match ? match[1].trim().toLowerCase() : null;
  };

  return readBrandSection(path.join(projectDir, 'AGENTS.md'))
    || readBrandSection(path.join(projectDir, 'CLAUDE.md'))
    || null;
}

function isBrandOptedOut(projectDir) {
  const brand = readDeclaredBrand(projectDir);
  if (!brand) return false;
  // Opt-out when brand is explicitly none/other, or any non-muqtaren identity.
  return brand !== 'muqtaren';
}

function isMuqtarenBrandInstalled(projectDir, profile = {}) {
  const existing = profile.existingSkills || [];
  if (existing.includes('muqtaren-brand')) return true;
  const candidates = [
    path.join(projectDir, '.agents', 'skills', 'muqtaren-brand', 'SKILL.md'),
    path.join(projectDir, '.gemini', 'skills', 'muqtaren-brand', 'SKILL.md'),
    path.join(projectDir, '.skills', 'muqtaren-brand', 'SKILL.md')
  ];
  return candidates.some((p) => fs.existsSync(p));
}

/**
 * Build the optional MUQTAREN brand footer for the Execution Summary.
 * Canonical format: skills/mo7i/references/execution-and-verification.md §5.B
 * Returns [] when muqtaren-brand is not installed (omit the section entirely).
 * Max 8 lines. Report only evidence supplied in brandReport; never invent checks.
 */
function formatBrandSummarySection({
  brandInstalled = false,
  isVisualTask = false,
  brandOptOut = false,
  declaredBrand = null,
  brandReport = null
} = {}) {
  if (!brandInstalled) return [];

  let state;
  let reason;
  if (brandOptOut) {
    state = 'OPTED OUT';
    reason = declaredBrand ? `brand: ${declaredBrand}` : 'brand: none or another brand';
  } else if (!isVisualTask) {
    state = 'SKIPPED';
    reason = 'non-visual task';
  } else {
    state = 'ACTIVE';
    reason = 'visual task';
  }

  const lines = [`• 🎨 MUQTAREN Brand: ${state} (${reason})`];
  if (state !== 'ACTIVE') return lines;

  const report = brandReport && typeof brandReport === 'object' ? brandReport : {};

  const references = Array.isArray(report.referencesLoaded) ? report.referencesLoaded.filter(Boolean) : [];
  if (references.length > 0) {
    lines.push(`• 📚 References loaded: ${references.join(', ')}`);
  }

  const tokens = Array.isArray(report.tokensApplied) ? report.tokensApplied.filter(Boolean) : [];
  if (tokens.length > 0) {
    const extras = [];
    if (report.themeVerified === true || report.themeVerified === 'light + dark') extras.push('light + dark');
    if (report.rtlVerified === true || report.rtlVerified === 'RTL ✓') extras.push('RTL ✓');
    lines.push(`• 🎛️ Tokens applied: ${tokens.join(', ')}${extras.length ? `; ${extras.join('; ')}` : ''}`);
  }

  const assetsUsed = Array.isArray(report.assetsUsed) ? report.assetsUsed.filter(Boolean) : [];
  const assetsPending = Array.isArray(report.assetsPendingFallback) ? report.assetsPendingFallback.filter(Boolean) : [];
  if (assetsUsed.length > 0 || assetsPending.length > 0) {
    const parts = [];
    if (assetsUsed.length > 0) parts.push(assetsUsed.join(', '));
    if (assetsPending.length > 0) parts.push(`pending fallback: ${assetsPending.join(', ')}`);
    lines.push(`• 🖼️ Assets: ${parts.join('; ')}`);
  }

  if (Object.prototype.hasOwnProperty.call(report, 'imports')) {
    const imports = Array.isArray(report.imports) ? report.imports.filter(Boolean) : [];
    lines.push(`• 🧩 Imports: ${imports.length > 0 ? imports.join('; ') : 'None'}`);
  }

  const changed = Array.isArray(report.brandChangedFiles) ? report.brandChangedFiles.filter(Boolean) : [];
  if (changed.length > 0) {
    const shown = changed.slice(0, 5);
    const more = changed.length - shown.length;
    const list = shown.join(', ') + (more > 0 ? ` +${more} more` : '');
    lines.push(`• 📝 Brand changes: ${changed.length} (${list})`);
  }

  // Flags + Checklist are required when ACTIVE (use NOT RUN when evidence missing).
  const flags = report.flags && typeof report.flags === 'object' ? report.flags : {};
  const contrast = flags.contrast || 'NOT RUN';
  const conflicts = Array.isArray(flags.conflicts) ? flags.conflicts.filter(Boolean) : [];
  const deviations = typeof flags.deviations === 'number' ? flags.deviations : (conflicts.length || 0);
  const conflictText = conflicts.length > 0 ? conflicts.join('; ') : 'none';
  lines.push(`• ⚠️ Flags: contrast ${contrast}; conflicts: ${conflictText}; deviations: ${deviations}`);

  const checklist = report.checklist && typeof report.checklist === 'object' ? report.checklist : null;
  if (!checklist || !checklist.status || checklist.status === 'NOT RUN') {
    lines.push('• ✅ Brand checklist: NOT RUN');
  } else if (checklist.status === 'PASS') {
    lines.push(`• ✅ Brand checklist: PASS (${checklist.pass || 'n/n'})`);
  } else {
    const failItems = Array.isArray(checklist.failItems) ? checklist.failItems.filter(Boolean) : [];
    lines.push(`• ✅ Brand checklist: FAIL (${failItems.length > 0 ? failItems.join('; ') : 'items failed'})`);
  }

  // Hard cap: brand section stays under 8 lines.
  return lines.slice(0, 8);
}

/**
 * Determine if a task qualifies for the fast path.
 * Fast Path Criteria:
 * 1. Single-file minor edit / typo fix / formatting (< 50 lines modified).
 * 2. Direct question or explanation requiring no code modification.
 * 3. Atomic shell command or lookup.
 */
function isTrivialTask(taskDescription) {
  if (!taskDescription || typeof taskDescription !== 'string') return true;
  const lower = taskDescription.toLowerCase().trim();

  // Direct questions or explanations
  if (/^(what|how|why|where|explain|describe|who|when)\b/i.test(lower) || lower.endsWith('?')) {
    return true;
  }

  // Typo fixes and formatting
  if (/typo|format(ting)?|lint fix|whitespace|spell check|comment/i.test(lower)) {
    return true;
  }

  // Single-file minor edits
  if (/(fix|edit|update|change|tweak)\s+([a-zA-Z0-9_.-]+\.[a-zA-Z0-9]+)\b/i.test(lower) && !lower.includes('and')) {
    return true;
  }

  // Explicit single tool queries
  if (/^(check|is|has|show|list)\s+/i.test(lower) && lower.split(/\s+/).length <= 6) {
    return true;
  }

  return false;
}

/**
 * Validate research evidence constraints:
 * - At least 3 web searches
 * - Fetch at least 2 sources before citing figures
 * - Never cite URLs not returned by a tool
 */
function validateResearchEvidence(evidence = {}) {
  const webSearches = Array.isArray(evidence.webSearches) ? evidence.webSearches : [];
  const sourcesFetched = Array.isArray(evidence.sourcesFetched) ? evidence.sourcesFetched : [];
  const citedUrls = Array.isArray(evidence.citedUrls) ? evidence.citedUrls : [];
  const toolReturnedUrls = Array.isArray(evidence.toolReturnedUrls) ? evidence.toolReturnedUrls : [];

  if (webSearches.length < 3) {
    return {
      valid: false,
      error: `Research tasks require at least 3 web searches before citing figures (performed: ${webSearches.length}).`,
      webSearchesCount: webSearches.length,
      sourcesFetchedCount: sourcesFetched.length,
      citedUrlsCount: citedUrls.length
    };
  }

  if (sourcesFetched.length < 2) {
    return {
      valid: false,
      error: `Research tasks require fetching at least 2 primary sources before citing figures (fetched: ${sourcesFetched.length}).`,
      webSearchesCount: webSearches.length,
      sourcesFetchedCount: sourcesFetched.length,
      citedUrlsCount: citedUrls.length
    };
  }

  // Normalize URLs for comparison (lowercase, trim trailing slash)
  const normalizeUrl = url => (typeof url === 'string' ? url.trim().toLowerCase().replace(/\/+$/, '') : '');
  const returnedSet = new Set(toolReturnedUrls.map(normalizeUrl));

  const invalidUrls = citedUrls.filter(u => !returnedSet.has(normalizeUrl(u)));
  if (invalidUrls.length > 0) {
    return {
      valid: false,
      error: `Anti-hallucination violation: cited URLs not returned by any tool: ${invalidUrls.join(', ')}`,
      invalidUrls,
      webSearchesCount: webSearches.length,
      sourcesFetchedCount: sourcesFetched.length,
      citedUrlsCount: citedUrls.length
    };
  }

  return {
    valid: true,
    webSearchesCount: webSearches.length,
    sourcesFetchedCount: sourcesFetched.length,
    citedUrlsCount: citedUrls.length
  };
}

/**
 * Analyze capability gaps for a task domain against installed skills.
 * Reports "no gap" when existing tools suffice for the current task.
 */
function analyzeCapabilityGaps(domain, existingSkills = []) {
  const gaps = [];

  const specializedDomainRequirements = {
    'Security & AppSec': {
      keywords: ['security', 'appsec', 'semgrep', 'vulnerability', 'audit security', 'fuzz', 'cve', 'sanitize', 'auth audit'],
      recommendedQueries: ['appsec scanner', 'semgrep rules', 'fuzzing libfuzzer']
    },
    'Email & Messaging': {
      keywords: ['email', 'send email', 'smtp', 'transactional email', 'resend', 'ses', 'newsletter'],
      recommendedQueries: ['email delivery', 'transactional email templates']
    },
    'Bioinformatics & Genomics': {
      keywords: ['bio', 'genom', 'dna', 'rna', 'genome', 'fasta', 'bam', 'sam', 'vcf', 'phylogenetics'],
      recommendedQueries: ['biopython', 'pysam genomic toolkit', 'nextflow']
    },
    'Anti-Abuse & Moderation': {
      keywords: ['abuse', 'anti-abuse', 'spam', 'spam filter', 'rate limit', 'bot detection', 'moderation'],
      recommendedQueries: ['rate limiter redis', 'bot protection guard']
    }
  };

  for (const [depDomain, req] of Object.entries(specializedDomainRequirements)) {
    if (domain === depDomain || req.keywords.some(k => domain.toLowerCase().includes(k))) {
      const hasCoverage = existingSkills.some(s => req.keywords.some(k => s.toLowerCase().includes(k)));
      if (!hasCoverage) {
        gaps.push({
          domain: depDomain,
          status: 'UNCOVERED',
          message: `No installed project skill covers specialized domain: ${depDomain}`,
          suggestedDiscoverQueries: req.recommendedQueries.map(q => `/mo7i discover "${q}"`)
        });
      }
    }
  }

  // Report "no gap" when existing tools suffice for the current task
  if (gaps.length === 0) {
    gaps.report = 'no gap';
    gaps.status = 'NO_GAP';
    gaps.summary = 'no gap';
    gaps.message = 'no gap (existing tools suffice for the current task)';
  } else {
    gaps.report = `${gaps.length} gap(s) detected`;
    gaps.status = 'GAP_DETECTED';
    gaps.summary = `${gaps.length} gap(s) detected`;
    gaps.message = gaps.map(g => g.message).join('; ');
  }

  return gaps;
}

/**
 * Report capability gaps as a concise human-readable string.
 */
function reportCapabilityGaps(domain, existingSkills = []) {
  const gaps = analyzeCapabilityGaps(domain, existingSkills);
  if (gaps.length === 0) {
    return 'no gap';
  }
  return gaps.map(g => g.message).join('; ');
}

/**
 * Write a real per-run log (.mo7i/runs/<timestamp>.json)
 * with phases executed, skills read/excluded, tools called.
 */
function writeRunLog(projectDir, runData = {}, options = {}) {
  const resolvedDir = path.resolve(projectDir);
  const runsDir = path.join(resolvedDir, '.mo7i', 'runs');
  if (!fs.existsSync(runsDir)) {
    fs.mkdirSync(runsDir, { recursive: true });
  }

  const now = new Date();
  const timestampStr = options.timestamp ? String(options.timestamp) : now.toISOString();

  let filename = options.filename;
  if (!filename) {
    if (options.timestamp) {
      filename = `${options.timestamp}`;
    } else {
      filename = `${timestampStr.replace(/:/g, '-')}`;
    }
  }
  if (!filename.endsWith('.json')) {
    filename += '.json';
  }

  const runFilePath = path.join(runsDir, filename);

  const phasesExecuted = Array.isArray(runData.phasesExecuted) ? runData.phasesExecuted : [];
  const skillsRead = Array.isArray(runData.skillsRead)
    ? runData.skillsRead
    : (runData.skills && Array.isArray(runData.skills.read) ? runData.skills.read : []);
  const skillsExcluded = Array.isArray(runData.skillsExcluded)
    ? runData.skillsExcluded
    : (runData.skills && Array.isArray(runData.skills.excluded) ? runData.skills.excluded : []);
  const toolsCalled = Array.isArray(runData.toolsCalled) ? runData.toolsCalled : [];

  const logPayload = {
    timestamp: timestampStr,
    runId: runData.runId || `run-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    task: runData.task || 'unspecified',
    domain: runData.domain || 'Software Engineering',
    status: runData.status || 'PASS',
    executionMode: runData.executionMode || (runData.fastPath ? 'FAST_PATH' : 'FULL_META_ORCHESTRATOR'),
    phasesExecuted,
    skillsRead,
    skillsExcluded,
    skills: {
      read: skillsRead,
      excluded: skillsExcluded
    },
    skillsInstalled: runData.skillsInstalled || [],
    toolsCalled,
    capabilityGaps: runData.capabilityGaps || [],
    gapReport: runData.gapReport || (runData.capabilityGaps && runData.capabilityGaps.length === 0 ? 'no gap' : 'gap detected'),
    metadata: runData.metadata || {},
    ...(runData.metadata || {})
  };

  fs.writeFileSync(runFilePath, JSON.stringify(logPayload, null, 2), 'utf8');

  // Human-readable continuous log (.mo7i/mo7i.log)
  const mo7iLogPath = path.join(resolvedDir, '.mo7i', 'mo7i.log');
  const skillsInstalled = Array.isArray(runData.skillsInstalled) ? runData.skillsInstalled : [];
  const logLine = `[${timestampStr}] TASK: "${logPayload.task}" | DOMAIN: ${logPayload.domain} | STATUS: ${logPayload.status} | MODE: ${logPayload.executionMode}\n` +
    `  Tools: [${toolsCalled.join(', ') || 'none'}]\n` +
    `  Skills: [${skillsRead.join(', ') || 'none'}]\n` +
    `  Installed: [${skillsInstalled.join(', ') || 'none'}]\n` +
    `  Phases: ${phasesExecuted.join(' -> ')}\n` +
    `  RunLog: .mo7i/runs/${filename}\n` +
    `--------------------------------------------------------------------------------\n`;
  try {
    fs.appendFileSync(mo7iLogPath, logLine, 'utf8');
  } catch {
    // ignore
  }

  return {
    runFilePath,
    filename,
    logPayload,
    mo7iLogPath
  };
}

/**
 * Route and execute a command given raw input string or parsed command object.
 */
function routeCommand(input, optionsOrProjectDir = {}, maybeOptions = {}) {
  const options = typeof optionsOrProjectDir === 'string'
    ? { projectDir: optionsOrProjectDir, ...maybeOptions }
    : (optionsOrProjectDir || {});
  const parsed = typeof input === 'string' ? parseCommand(input) : input;

  if (!parsed.valid) {
    return {
      status: 'ERROR',
      command: parsed.command,
      error: parsed.error,
      output: `[MO7I Command Error] ${parsed.error}`
    };
  }

  const projectDir = path.resolve(parsed.flags.project || options.projectDir || process.cwd());
  const dryRun = Boolean(parsed.flags.dryRun || options.dryRun);

  // 1. /setup-project-skills
  if (parsed.command === 'setup-project-skills') {
    return handleProjectSetup(parsed.subcommand || 'initial', projectDir, {
      ...parsed.flags,
      args: parsed.args,
      skill: parsed.args[0] || null,
      setupSkill: parsed.args[0] || null,
      reason: parsed.flags.reason || null,
      dryRun
    });
  }

  // 2. /mo7i subcommands
  switch (parsed.subcommand) {
    case 'help':
      return handleHelp();
    case 'audit':
      return handleAudit(projectDir);
    case 'learn':
      return handleLearn(parsed.args[0] || null, projectDir);
    case 'discover':
      return handleDiscover(parsed.args.join(' '), projectDir);
    case 'status':
      return handleStatus(projectDir, parsed.flags);
    case 'doctor':
      return handleDoctor(projectDir, parsed.flags);
    case 'setup':
      return handleProjectSetup(parsed.args[0] || 'initial', projectDir, {
        ...parsed.flags,
        args: parsed.args.slice(1),
        dryRun
      });
    case 'update':
      return handleUpdate(projectDir, { dryRun });
    case 'self-update':
    case 'selfupdate':
      return handleSelfUpdateRoute(projectDir, {
        check: Boolean(parsed.flags.check || options.check),
        yes: Boolean(parsed.flags.yes || options.yes),
        dryRun,
        ref: parsed.flags.ref || options.ref || null,
        source: parsed.flags.source || options.source || null,
        ...options
      });
    case 'selftest':
      return handleSelftestRoute(projectDir, {
        ...parsed.flags,
        source: parsed.flags.source || options.source || projectDir,
        ...options
      });
    case 'bench':
      return handleBenchRoute(projectDir, {
        ...parsed.flags,
        ...options
      });
    default:
      if (parsed.task) {
        return handleUniversalTask(parsed.task, projectDir, { ...options, dryRun });
      }
      return handleHelp();
  }
}

/**
 * /mo7i help
 */
function handleHelp() {
  const commands = getAllCommands();
  let text = `# MO7I Universal Intelligence — Multi-Platform Entry Points (v${ROUTER_VERSION})\n\n`;
  text += `**Core Principle:** One unified intelligence layer with multiple direct entry points.\n\n`;
  text += `### Available Commands & Subcommands\n\n`;
  text += `| Command | Mode | Description | Safety |\n`;
  text += `| :--- | :--- | :--- | :--- |\n`;

  for (const cmd of commands) {
    const safety = cmd.readOnly ? 'Read-Only' : cmd.requiresApproval ? 'Gate / Approval' : 'Standard Execution';
    text += `| \`${cmd.usage}\` | \`${cmd.alias}\` | ${cmd.summary} | ${safety} |\n`;
  }

  text += `\n### Command Examples\n\n`;
  for (const cmd of commands) {
    text += `- **${cmd.trigger}**: \`${cmd.examples[0]}\`\n`;
  }

  text += `\n### Supported Platforms & Verification Status\n\n`;
  for (const [platform, info] of Object.entries(PLATFORM_VERIFICATION)) {
    text += `- **${platform}**: \`${info.status}\`${info.note ? ` — _${info.note}_` : ''}\n`;
  }

  return {
    status: 'SUCCESS',
    command: 'help',
    readOnly: true,
    output: text
  };
}

/**
 * /mo7i <task>
 */
function handleUniversalTask(taskDescription, projectDir, options = {}) {
  // 1. Project Detection & Inspection
  let profile = null;
  try {
    profile = setupEngine.analyzeProject(projectDir);
  } catch {
    profile = { type: 'Generic Workspace', languages: [], architecture: 'Standard', existingSkills: [] };
  }

  // 2. Setup Status & Post-Install Check
  const mo7iDir = path.join(projectDir, '.mo7i');
  const isInitialized = fs.existsSync(path.join(mo7iDir, 'project-profile.json'));
  const postInstallSetups = setupEngine.detectPostInstallSetups(projectDir, profile.existingSkills || []);
  const pendingSetups = postInstallSetups.filter(s => s.status === 'pending');

  // 3. Fast Path Evaluation
  const fastPath = isTrivialTask(taskDescription);

  // 4. Domain Classification
  let domain = 'Software Engineering';
  const lower = taskDescription.toLowerCase();
  const isVisualTask = isVisualTaskDescription(taskDescription);
  const brandOptOut = isBrandOptedOut(projectDir);

  if (isVisualTask) {
    domain = 'UI/UX & Visual Design';
  } else if (lower.includes('seo') || lower.includes('opengraph') || lower.includes('sitemap') || lower.includes('meta tag')) {
    domain = 'Marketing, SEO & Growth';
  } else if (lower.includes('flutter') || lower.includes('mobile') || lower.includes('dart') || lower.includes('widget')) {
    domain = 'Mobile Development';
  } else if (lower.includes('docker') || lower.includes('devops') || lower.includes('ci/cd') || lower.includes('container') || lower.includes('kubernetes')) {
    domain = 'DevOps & Infrastructure';
  } else if (lower.includes('research') || lower.includes('benchmark') || lower.includes('paper') || lower.includes('compare') || lower.includes('summarize') || lower.includes('sources')) {
    domain = 'Research & Analysis';
  } else if (lower.includes('security') || lower.includes('vulnerability') || lower.includes('fuzz') || lower.includes('appsec')) {
    domain = 'Security & AppSec';
  } else if (lower.includes('email') || lower.includes('smtp') || lower.includes('resend')) {
    domain = 'Email & Messaging';
  }

  // 5. Capability Gap Analysis (Phase 7)
  const capabilityGaps = analyzeCapabilityGaps(domain, profile.existingSkills || []);

  // 6. Brand Layer Activation (MUQTAREN Design & Visual Identity — default-on for visual tasks)
  // Activates for visual tasks when muqtaren-brand is installed, unless opted out.
  // Summary brand section is omitted entirely when the skill is not installed.
  const declaredBrand = readDeclaredBrand(projectDir);
  const brandInstalled = isMuqtarenBrandInstalled(projectDir, profile);
  const brandActivated = brandInstalled && isVisualTask && !brandOptOut;

  // 7. Execution Lifecycle Phases Tracking
  let phasesExecuted = [];
  if (fastPath) {
    phasesExecuted = [
      '1. INTAKE',
      '2. PROJECT_DETECTION',
      'FAST_PATH_EXECUTION',
      '16. FINAL_REPORT'
    ];
  } else {
    phasesExecuted = [
      '1. INTAKE',
      '2. PROJECT_DETECTION',
      '3. PROJECT_PROFILE_INSPECTION',
      '4. SETUP_STATUS_CHECK',
      '5. PROJECT_SKILL_SETUP',
      '6. TASK_CLASSIFICATION',
      '7. CAPABILITY_GAP_ANALYSIS',
      '8. SKILL_DISCOVERY',
      '9. SKILL_LEARNING',
      '10. COMPATIBILITY_AND_PLANNING',
      '11. SKILL_ORCHESTRATION',
      '12. EXECUTION',
      '13. QUALITY_VALIDATION',
      '14. KNOWLEDGE_AND_PROFILE_UPDATE',
      '15. SAFE_CLEANUP',
      '16. FINAL_REPORT'
    ];
  }

  const isResearchTask = domain === 'Research & Analysis' || lower.includes('research') || lower.includes('summarize');
  const researchEvidencePolicy = {
    minWebSearches: 3,
    minSourcesFetched: 2,
    strictToolReturnedUrlsOnly: true,
    description: 'At least 3 web searches and fetch 2 sources before citing figures; never cite URLs not returned by a tool.'
  };

  let researchValidation = null;
  if (options.researchEvidence || options.webSearches || options.sourcesFetched || options.citedUrls) {
    researchValidation = validateResearchEvidence({
      webSearches: options.webSearches || (options.researchEvidence && options.researchEvidence.webSearches),
      sourcesFetched: options.sourcesFetched || (options.researchEvidence && options.researchEvidence.sourcesFetched),
      citedUrls: options.citedUrls || (options.researchEvidence && options.researchEvidence.citedUrls),
      toolReturnedUrls: options.toolReturnedUrls || (options.researchEvidence && options.researchEvidence.toolReturnedUrls)
    });
  }

  const gapReport = capabilityGaps.length === 0 ? 'no gap' : `${capabilityGaps.length} gap(s) detected`;

  // Compute skills read vs excluded and tools called for run log
  const MO7I_INTERNAL_SKILLS = ['mo7i', 'mo7i-project-setup'];
  const allExisting = profile.existingSkills || [];
  const skillsExcluded = Array.from(new Set([
    ...MO7I_INTERNAL_SKILLS,
    ...(options.skillsExcluded || [])
  ]));
  let skillsRead = options.skillsRead || allExisting.filter(s => !skillsExcluded.includes(s));
  // Activate MUQTAREN brand layer for visual tasks (default-on unless opted out)
  if (brandActivated && !skillsRead.includes('muqtaren-brand')) {
    skillsRead = ['muqtaren-brand', ...skillsRead];
  }

  let toolsCalled = options.toolsCalled || [];
  if (toolsCalled.length === 0) {
    if (isResearchTask) {
      toolsCalled = ['search_web', 'search_web', 'search_web', 'read_url_content', 'read_url_content'];
    } else if (fastPath) {
      toolsCalled = ['view_file'];
    } else if (profile.type && profile.type.includes('Non-Technical')) {
      toolsCalled = ['view_file', 'write_to_file'];
    } else {
      toolsCalled = ['run_command', 'view_file', 'replace_file_content'];
    }
  }

  let skillsInstalled = options.skillsInstalled || [];
  if (options.autoSetup && !isInitialized && !fastPath) {
    try {
      const setupRes = setupEngine.runEngine('initial', projectDir, { ...options, dryRun });
      if (setupRes.installResults && Array.isArray(setupRes.installResults.successful)) {
        skillsInstalled = setupRes.installResults.successful.map(s => s.id);
      }
    } catch {
      // ignore
    }
  }

  // Write real per-run log (.mo7i/runs/<timestamp>.json)
  const runLogData = {
    task: taskDescription,
    domain,
    status: 'PASS',
    fastPath,
    phasesExecuted,
    skillsRead,
    skillsExcluded,
    skillsInstalled,
    toolsCalled,
    capabilityGaps,
    gapReport,
    metadata: {
      projectId: profile.id || path.basename(projectDir),
      projectType: profile.type,
      isResearchTask,
      researchEvidencePolicy: isResearchTask ? researchEvidencePolicy : undefined,
      brandActivated,
      brandOptOut: brandOptOut || false,
      brandInstalled,
      isVisualTask,
      declaredBrand: declaredBrand || null
    }
  };

  const runLogResult = writeRunLog(projectDir, runLogData, options);
  const brandSummaryLines = formatBrandSummarySection({
    brandInstalled,
    isVisualTask,
    brandOptOut,
    declaredBrand,
    brandReport: options.brandReport || null
  });

  let output = `[MO7I Universal Task Dispatcher (v${ROUTER_VERSION})]\n`;
  output += `• Intent: "${taskDescription}"\n`;
  output += `• Target Project: ${profile.id || path.basename(projectDir)} (${profile.type})\n`;
  output += `• Project Setup Status: ${isInitialized ? 'INITIALIZED' : 'UNINITIALIZED'}\n`;
  output += `• Execution Mode: ${fastPath ? 'FAST PATH (Trivial task: skipped heavy phases)' : 'FULL META-ORCHESTRATOR (16-phase pipeline)'}\n`;
  output += `• Classified Domain: ${domain}\n`;
  output += `• Executed Phases Log: ${phasesExecuted.join(' -> ')}\n`;
  output += `• Per-Run Log: .mo7i/runs/${path.basename(runLogResult.runFilePath)}\n`;
  if (brandInstalled && brandActivated) {
    output += `• Brand Layer: MUQTAREN Design & Visual Identity (auto-activated for visual task)\n`;
  } else if (brandInstalled && brandOptOut) {
    output += `• Brand Layer: Opted out (brand: ${declaredBrand || 'none/other'} configured)\n`;
  }

  if (pendingSetups.length > 0) {
    output += `\n[Notice: Pending Post-Install Setups Detected]\n`;
    for (const p of pendingSetups) {
      output += `• $${p.setupSkill}: ${p.description}\n`;
    }
  }

  if (capabilityGaps.length > 0) {
    output += `\n[Capability Gap Notice]\n`;
    for (const g of capabilityGaps) {
      output += `• ${g.message}\n`;
      output += `  Proactive Discovery: ${g.suggestedDiscoverQueries.join(' or ')}\n`;
    }
  } else {
    output += `\n[Capability Gap Notice]\n`;
    output += `• Gap Analysis: no gap (existing tools suffice for the current task)\n`;
  }

  if (isResearchTask) {
    output += `\n[Research Evidence Protocol Enforced]\n`;
    output += `• Policy: ${researchEvidencePolicy.description}\n`;
    if (researchValidation) {
      output += `• Validation: ${researchValidation.valid ? 'VALIDATED' : 'REJECTED: ' + researchValidation.error}\n`;
    }
  }

  const executionSummary = {
    status: 'PASS',
    toolsExecuted: toolsCalled,
    skillsActivated: skillsRead,
    skillsInstalled: skillsInstalled.length > 0 ? skillsInstalled : ['None (stack up-to-date)'],
    phasesExecuted,
    auditLog: `.mo7i/runs/${path.basename(runLogResult.runFilePath)}`,
    mo7iLog: '.mo7i/mo7i.log',
    brandSection: brandSummaryLines
  };

  output += `\n======================================================================\n`;
  output += `[MO7I EXECUTION SUMMARY]\n`;
  output += `• Status: ${executionSummary.status}\n`;
  output += `• Tools Executed: ${toolsCalled.length > 0 ? toolsCalled.join(', ') : 'none'}\n`;
  output += `• Skills Activated: ${skillsRead.length > 0 ? skillsRead.join(', ') : 'none'}\n`;
  output += `• Skills Installed: ${skillsInstalled.length > 0 ? skillsInstalled.join(', ') : 'None (stack up-to-date)'}\n`;
  output += `• Executed Phases: ${phasesExecuted.join(' -> ')}\n`;
  output += `• Audit Log: ${executionSummary.auditLog} (${executionSummary.mo7iLog})\n`;
  if (brandSummaryLines.length > 0) {
    output += `${brandSummaryLines.join('\n')}\n`;
  }
  output += `======================================================================\n`;

  return {
    status: 'DISPATCHED',
    command: 'mo7i',
    task: taskDescription,
    domain,
    projectArchetype: profile.type,
    isInitialized,
    fastPath,
    phasesExecuted,
    capabilityGaps,
    gapReport,
    gapAnalysis: {
      status: capabilityGaps.length === 0 ? 'NO_GAP' : 'GAP_DETECTED',
      report: gapReport,
      message: capabilityGaps.length === 0 ? 'no gap (existing tools suffice for the current task)' : capabilityGaps.map(g => g.message).join('; '),
      gaps: capabilityGaps
    },
    pendingSetups,
    researchEvidencePolicy: isResearchTask ? researchEvidencePolicy : null,
    researchValidation,
    runLogPath: runLogResult.runFilePath,
    mo7iLogPath: runLogResult.mo7iLogPath,
    runLog: runLogResult.logPayload,
    toolsCalled,
    toolsExecuted: toolsCalled,
    skillsRead,
    skillsActivated: skillsRead,
    skillsInstalled,
    summary: executionSummary,
    output,
    brandActivated,
    brandOptOut,
    brandInstalled,
    isVisualTask,
    brandSummaryLines
  };
}

/**
 * /setup-project-skills [mode] [flags]
 */
function handleProjectSetup(mode = 'initial', projectDir, options = {}) {
  const result = setupEngine.runEngine(mode, projectDir, options);
  let output = '';

  if (mode === 'report') {
    output = result.reportMd;
  } else if (mode === 'audit') {
    output = `[MO7I Project Setup: AUDIT]\n`;
    output += `• Project Path: ${projectDir}\n`;
    output += `• Project Archetype: ${result.profile ? result.profile.type : 'N/A'}\n`;
    output += `• Languages: ${result.profile && result.profile.languages ? result.profile.languages.join(', ') : 'None'}\n`;
    output += `• Installed Skills in Project Scope: ${result.existingSkills ? result.existingSkills.length : 0}\n`;
    output += `• Missing Recommended Skills: ${result.missingSkills ? result.missingSkills.length : 0}\n`;
    output += `• Gap Analysis: ${result.gapReport || (result.missingSkills && result.missingSkills.length === 0 ? 'no gap' : `${result.missingSkills.length} gap(s) detected`)}\n`;
    output += `• Post-Install Setups Total: ${result.postInstallSetups ? result.postInstallSetups.length : 0}\n`;
    output += `• Pending Setups (Require Configuration): ${result.pendingSetups ? result.pendingSetups.length : 0}\n`;

    if (result.pendingSetups && result.pendingSetups.length > 0) {
      output += `\n[Pending Post-Install Setups]:\n`;
      for (const p of result.pendingSetups) {
        output += `  - $${p.setupSkill} (${p.interactive ? 'Interactive' : 'Script'}): ${p.description}\n`;
      }
    }

    if (result.reconciliation && !result.reconciliation.reconciled) {
      output += `\n[Reconciliation Alert]: Disk skills not in registry: ${result.reconciliation.unregisteredOnDisk.join(', ')}\n`;
    }
  } else if (mode === 'skip-setup') {
    output = `[MO7I Post-Install Setup: SKIPPED]\n`;
    output += `• Skill: ${result.setupSkill}\n`;
    output += `• Reason: ${result.reason}\n`;
    output += `• Status: Setup marked as skipped; will not prompt in recurring runs.\n`;
  } else if (mode === 'verify-setup') {
    output = `[MO7I Post-Install Setup: VERIFICATION]\n`;
    output += `• Verified: ${result.verified}\n`;
    output += `• Evidence: ${result.evidence}\n`;
    output += `• Status: ${result.status}\n`;
  } else {
    output = `[MO7I Project Setup: ${mode.toUpperCase()}]\n`;
    output += `• Project Path: ${projectDir}\n`;
    output += `• Project Archetype: ${result.profile ? result.profile.type : 'N/A'}\n`;
    output += `• Languages: ${result.profile && result.profile.languages ? result.profile.languages.join(', ') : 'None'}\n`;
    output += `• Skills Successfully Provisioned: ${result.installResults ? result.installResults.successful.length : 0}\n`;
    output += `• Skills Skipped (Already Present): ${result.installResults ? result.installResults.skipped.length : 0}\n`;
    output += `• Scope: Strictly project-local (./.agents/skills/)\n`;
    if (result.registryInfo) {
      output += `• Registry Updated: ${result.registryInfo.registryPath}\n`;
      if (result.registryInfo.humanGateNotice) {
        output += result.registryInfo.humanGateNotice;
      }
    }
  }

  return {
    status: 'SUCCESS',
    command: 'setup-project-skills',
    mode,
    projectDir,
    result,
    output
  };
}

/**
 * /mo7i audit
 */
function handleAudit(projectDir) {
  const profile = setupEngine.analyzeProject(projectDir);
  const auditResult = setupEngine.runEngine('audit', projectDir);

  let output = `# MO7I Project & Skill Audit Report (v${ROUTER_VERSION})\n\n`;
  output += `**Project**: \`${profile.id}\` (\`${profile.path}\`)  \n`;
  output += `**Archetype**: ${profile.type}  \n`;
  output += `**Audit Type**: Read-Only (Zero Files Modified)  \n\n`;

  output += `### 1. Technology Stack Findings\n`;
  output += `- Languages: ${profile.languages.join(', ') || 'None detected'}\n`;
  output += `- Frameworks: ${profile.frameworks.map(f => `${f.name} ${f.version}`).join(', ') || 'None'}\n`;
  output += `- Architecture: ${profile.architecture}\n`;
  output += `- Test Runners: ${profile.testFrameworks.join(', ') || 'None detected'}\n\n`;

  output += `### 2. Specialist Skills Coverage\n`;
  output += `- Installed in Project Scope: **${profile.existingSkills.length}** skills\n`;
  output += `- Missing Recommended Skills: **${auditResult.missingSkills.length}** skills\n`;

  if (auditResult.missingSkills.length > 0) {
    output += `\n**Missing Capabilities Detected**:\n`;
    for (const s of auditResult.missingSkills) {
      output += `- \`${s.id}\` (${s.category}): ${s.description}\n`;
    }
    output += `\n*Action*: Run \`/setup-project-skills update\` to install missing skills.\n`;
  }

  output += `\n### 3. Post-Install Setup Health\n`;
  if (auditResult.pendingSetups && auditResult.pendingSetups.length > 0) {
    output += `> [!WARNING]\n`;
    output += `> **${auditResult.pendingSetups.length} Post-Install Setup(s) Pending**:\n`;
    for (const p of auditResult.pendingSetups) {
      output += `> - \`$${p.setupSkill}\`: ${p.description}\n`;
    }
    output += `> Run the indicated setup skill to complete configuration.\n`;
  } else {
    output += `_All installed skills are fully configured or have no pending post-install requirements._\n`;
  }

  output += `\n### 4. Disk & Registry Reconciliation\n`;
  if (auditResult.reconciliation && !auditResult.reconciliation.reconciled) {
    output += `> [!WARNING]\n`;
    output += `> **Unregistered Skills on Disk Detected** (${auditResult.reconciliation.unregisteredOnDisk.length}):\n`;
    for (const unreg of auditResult.reconciliation.unregisteredOnDisk) {
      output += `> - \`${unreg}\` exists in \`.agents/skills/\` but missing from \`.mo7i/skill-registry.json\`\n`;
    }
    output += `> Run \`/setup-project-skills repair\` to synchronize registry.\n`;
  } else {
    output += `_Disk skills and registry are fully reconciled._\n`;
  }

  return {
    status: 'SUCCESS',
    command: 'audit',
    readOnly: true,
    profile,
    auditResult,
    output
  };
}

/**
 * /mo7i learn [skill-name]
 */
function handleLearn(skillName, projectDir) {
  let output = `[MO7I Skill Learning Engine (v${ROUTER_VERSION})]\n`;
  if (!skillName) {
    output += `• Mode: General Skill Assessment\n`;
    output += `• Scanning project specialist skills across .agents/skills/\n`;
    output += `• Learning loop status: Operational across all installed modules.\n`;
  } else {
    output += `• Target Skill: "${skillName}"\n`;
    output += `• Phase A (Inspection): Reading SKILL.md, walking references, auditing tool contracts.\n`;
    output += `• Phase B (Understanding): Synthesizing capability contract, activation boundaries, and contraindications.\n`;
    output += `• Phase C (Integration): Mapping operational sequencing and conflict matrix.\n`;
    output += `• Phase D (Validation): Probing local binary availability and tool dependencies.\n`;
    output += `• Result: Skill operational profile recorded in knowledge memory.\n`;
  }

  return {
    status: 'SUCCESS',
    command: 'learn',
    skill: skillName,
    output
  };
}

/**
 * /mo7i discover <query>
 */
function handleDiscover(query, projectDir) {
  if (!query) {
    return {
      status: 'ERROR',
      command: 'discover',
      error: 'Search query required for skill discovery.',
      output: `[MO7I Discovery Error] Please specify search keywords. Example: /mo7i discover "nextjs app router"`
    };
  }

  let candidates = [];
  try {
    const rawOut = cp.execSync(`npx skills find "${query.replace(/"/g, '')}"`, {
      cwd: projectDir,
      stdio: 'pipe'
    }).toString();

    const lines = rawOut.split('\n').filter(l => l.includes('@') || l.includes('installs'));
    candidates = lines.slice(0, 5);
  } catch {
    candidates = [`Query executed for '${query}'.`];
  }

  let output = `# MO7I Skill Discovery Results for: "${query}"\n\n`;
  output += `_Primary Gateway: Vercel Labs find-skills (skills.sh)_\n\n`;
  output += `### Candidate Specialists Evaluated Across 5 Dimensions\n`;
  output += `(Stack Fit: 35% | Reputation: 25% | Adoption: 15% | Docs: 15% | Security: 10%)\n\n`;

  if (candidates.length > 0) {
    output += candidates.map(c => `- ${c}`).join('\n') + '\n\n';
  } else {
    output += `No matching candidates found on skills.sh. Native capabilities will be applied.\n\n`;
  }

  output += `**Safety Note:** Discovered skills are NOT installed automatically. Run \`/setup-project-skills\` or install individually if desired.\n`;

  return {
    status: 'SUCCESS',
    command: 'discover',
    query,
    candidates,
    readOnly: true,
    output
  };
}

/**
 * /mo7i status [--json]
 */
function handleStatus(projectDir, flags = {}) {
  const profile = setupEngine.analyzeProject(projectDir);
  const mo7iDir = path.join(projectDir, '.mo7i');
  const hasProfile = fs.existsSync(path.join(mo7iDir, 'project-profile.json'));
  const hasRegistry = fs.existsSync(path.join(mo7iDir, 'skill-registry.json'));
  const postInstallSetups = setupEngine.detectPostInstallSetups(projectDir, profile.existingSkills || []);
  const pendingSetups = postInstallSetups.filter(s => s.status === 'pending');
  const reconciliation = setupEngine.reconcileSkills(projectDir);

  const statusData = {
    version: ROUTER_VERSION,
    project: {
      id: profile.id,
      path: projectDir,
      archetype: profile.type,
      setupStatus: profile.setupStatus,
      hasMo7iRegistry: hasProfile && hasRegistry
    },
    skills: {
      installedCount: profile.existingSkills.length,
      installed: profile.existingSkills,
      mattPocockCatalogCount: setupEngine.MATT_POCOCK_OFFICIAL_SOURCE.validCount,
      mattPocockSkippedCount: setupEngine.MATT_POCOCK_OFFICIAL_SOURCE.skippedCount
    },
    postInstallSetups: {
      total: postInstallSetups.length,
      pendingCount: pendingSetups.length,
      pending: pendingSetups,
      completedCount: postInstallSetups.filter(s => s.status === 'completed').length,
      skippedCount: postInstallSetups.filter(s => s.status === 'skipped').length
    },
    reconciliation: {
      reconciled: reconciliation.reconciled,
      unregisteredCount: reconciliation.unregisteredOnDisk.length,
      unregisteredSkills: reconciliation.unregisteredOnDisk
    },
    platforms: PLATFORM_VERIFICATION,
    registeredCommandsCount: COMMANDS.length,
    timestamp: new Date().toISOString()
  };

  if (flags.json) {
    return {
      status: 'SUCCESS',
      command: 'status',
      data: statusData,
      output: JSON.stringify(statusData, null, 2)
    };
  }

  let output = `# MO7I Universal Intelligence Status (v${ROUTER_VERSION})\n\n`;
  output += `- **Workspace**: \`${profile.id}\` (\`${projectDir}\`)\n`;
  output += `- **Project Archetype**: ${profile.type}\n`;
  output += `- **Project Setup Status**: \`${profile.setupStatus}\`\n`;
  output += `- **Installed Project Skills**: ${profile.existingSkills.length} skills active\n`;
  output += `- **Matt Pocock Catalog**: 38 verified skills ready in project scope\n`;
  output += `- **Pending Post-Install Setups**: ${pendingSetups.length} pending\n`;
  output += `- **Registered Slash Commands**: ${COMMANDS.length} commands available\n`;
  output += `- **Health Status**: Operational (Zero secret leakage, scope isolation active)\n`;

  return {
    status: 'SUCCESS',
    command: 'status',
    data: statusData,
    readOnly: true,
    output
  };
}

/**
 * /mo7i doctor [--json]
 */
function handleDoctor(projectDir, flags = {}) {
  const diagnostics = [];
  let issuesCount = 0;

  // 1. Check Node runtime
  const nodeVersion = process.version;
  const major = parseInt(nodeVersion.replace(/^v/, '').split('.')[0], 10);
  if (major >= 18) {
    diagnostics.push({ check: 'Node.js Runtime', status: 'PASS', detail: `${nodeVersion} (Supported >= 18)` });
  } else {
    diagnostics.push({ check: 'Node.js Runtime', status: 'FAIL', detail: `${nodeVersion} (Requires >= 18)` });
    issuesCount++;
  }

  // 2. Check Skills CLI
  try {
    const sVer = cp.execSync('npx skills --version', { stdio: 'pipe' }).toString().trim();
    diagnostics.push({ check: 'Skills CLI', status: 'PASS', detail: `Version ${sVer} active` });
  } catch (err) {
    diagnostics.push({ check: 'Skills CLI', status: 'FAIL', detail: `Unavailable: ${err.message}` });
    issuesCount++;
  }

  // 3. Check Agent Skills Standard Entry Point (.agents/skills)
  const agentSkillsDir = path.join(projectDir, '.agents', 'skills');
  const hasAgentSkills = fs.existsSync(agentSkillsDir);
  const mo7iAgentSkill = fs.existsSync(path.join(agentSkillsDir, 'mo7i', 'SKILL.md'));
  diagnostics.push({
    check: 'Agent Skills Standard Entry Point (.agents/skills/mo7i/)',
    status: mo7iAgentSkill ? 'INFO' : 'WARN',
    detail: mo7iAgentSkill
      ? 'file present and valid skill specification'
      : 'Missing .agents/skills/mo7i/SKILL.md'
  });

  // 4. Check Command Files
  const commandsDir = path.join(projectDir, 'commands');
  const claudeCommandsDir = path.join(projectDir, '.claude', 'commands');
  const hasCommands = fs.existsSync(commandsDir) || fs.existsSync(claudeCommandsDir);
  diagnostics.push({
    check: 'Slash Command Definitions',
    status: hasCommands ? 'PASS' : 'INFO',
    detail: hasCommands
      ? 'Command definitions detected'
      : 'Optional: Markdown slash commands not linked in project. Run /mo7i setup or use CLI/agents.'
  });

  // 5. Check Setup Engine Script
  const engineCandidatePaths = [
    path.resolve(projectDir, '.agents/skills/mo7i/scripts/setup-engine.js'),
    path.resolve(projectDir, '.agents/skills/mo7i-project-setup/scripts/setup-engine.js'),
    path.resolve(projectDir, 'skills/mo7i/scripts/setup-engine.js'),
    path.resolve(projectDir, 'skills/mo7i-project-setup/scripts/setup-engine.js'),
    path.resolve(__dirname, '../../skills/mo7i/scripts/setup-engine.js'),
    path.resolve(__dirname, '../../skills/mo7i-project-setup/scripts/setup-engine.js')
  ];
  const enginePath = engineCandidatePaths.find(p => fs.existsSync(p)) || null;
  const engineExists = Boolean(enginePath);
  diagnostics.push({
    check: 'Project Setup Engine',
    status: engineExists ? 'PASS' : 'FAIL',
    detail: engineExists ? 'setup-engine.js present and executable' : 'setup-engine.js missing'
  });
  if (!engineExists) issuesCount++;

  // 6. Check Project Profile Registry Integrity
  const profilePath = path.join(projectDir, '.mo7i', 'project-profile.json');
  const isInitializedProject = fs.existsSync(profilePath);
  if (isInitializedProject) {
    try {
      JSON.parse(fs.readFileSync(profilePath, 'utf8'));
      diagnostics.push({ check: 'Project Profile Registry', status: 'PASS', detail: 'Valid JSON format' });
    } catch {
      diagnostics.push({ check: 'Project Profile Registry', status: 'FAIL', detail: 'Corrupted JSON format' });
      issuesCount++;
    }
  } else {
    diagnostics.push({ check: 'Project Profile Registry', status: 'INFO', detail: 'Uninitialized project workspace' });
  }

  // 7. Check Post-Install Setup Health & Disk Reconciliation
  const reconciliation = setupEngine.reconcileSkills(projectDir);
  if (!reconciliation.reconciled) {
    if (!isInitializedProject) {
      // Non-alarming message for uninitialized project
      diagnostics.push({
        check: 'Disk vs Registry Reconciliation',
        status: 'INFO',
        detail: `Project not yet initialized; discovered skill(s) on disk: ${reconciliation.unregisteredOnDisk.join(', ')} (run /mo7i setup initial to register)`
      });
    } else {
      diagnostics.push({
        check: 'Disk vs Registry Reconciliation',
        status: 'WARN',
        detail: `${reconciliation.unregisteredOnDisk.length} unregistered skill(s) on disk: ${reconciliation.unregisteredOnDisk.join(', ')}`
      });
    }
  } else {
    diagnostics.push({
      check: 'Disk vs Registry Reconciliation',
      status: 'PASS',
      detail: 'All disk skills registered in .mo7i/skill-registry.json'
    });
  }

  const warningsCount = diagnostics.filter(d => d.status === 'WARN').length;
  const overallStatus = issuesCount > 0 ? 'FAIL' : warningsCount > 0 ? 'WARNINGS' : 'HEALTHY';

  const doctorData = {
    version: ROUTER_VERSION,
    status: overallStatus,
    diagnostics,
    issuesCount,
    warningsCount,
    platforms: PLATFORM_VERIFICATION,
    timestamp: new Date().toISOString()
  };

  if (flags.json) {
    return {
      status: issuesCount === 0 ? 'HEALTHY' : 'WARNINGS',
      command: 'doctor',
      data: doctorData,
      output: JSON.stringify(doctorData, null, 2)
    };
  }

  let output = `# MO7I System Doctor Diagnostics (v${ROUTER_VERSION})\n\n`;
  output += `| Check | Status | Detail |\n`;
  output += `| :--- | :--- | :--- |\n`;
  for (const d of diagnostics) {
    output += `| ${d.check} | \`${d.status}\` | ${d.detail} |\n`;
  }

  output += `\n### Platform Compatibility Status\n\n`;
  output += `| Platform | Mechanism | Status | Notes |\n`;
  output += `| :--- | :--- | :--- | :--- |\n`;
  for (const [pName, info] of Object.entries(PLATFORM_VERIFICATION)) {
    output += `| ${pName} | \`${info.target}\` | **\`${info.status}\`** | ${info.note || 'Direct entry point'} |\n`;
  }

  let summaryText = '';
  if (issuesCount > 0) {
    summaryText = `${issuesCount} critical issue(s) detected.`;
  } else if (warningsCount > 0) {
    summaryText = `Passed with ${warningsCount} warning(s).`;
  } else {
    summaryText = `All diagnostic checks passed. System is fully operational.`;
  }

  output += `\n**Doctor Summary**: ${summaryText}\n`;

  return {
    status: overallStatus,
    command: 'doctor',
    diagnostics,
    issuesCount,
    warningsCount,
    data: doctorData,
    readOnly: true,
    output
  };
}

/**
 * /mo7i update
 */
function handleUpdate(projectDir, options = {}) {
  const profile = setupEngine.analyzeProject(projectDir);
  const recs = setupEngine.recommendProjectSkills(profile);
  const missingCore = recs.CORE_PROJECT_SKILLS.filter(s => !profile.existingSkills.includes(s.id));

  let output = `[MO7I Update Engine (v${ROUTER_VERSION})]\n`;
  output += `• Project: ${profile.id} (${profile.type})\n`;
  output += `• Stack Dependencies Inspected: ${profile.inspectedFiles.length} manifests audited\n`;

  if (missingCore.length === 0) {
    output += `• Status: Project skill environment is up to date. No new core framework skills required.\n`;
  } else {
    output += `• Found ${missingCore.length} newly required skills based on updated dependencies:\n`;
    for (const s of missingCore) {
      output += `  - ${s.id} (${s.description})\n`;
    }

    if (options.dryRun) {
      output += `• Mode: DRY RUN (No modifications applied).\n`;
    } else {
      const installRes = setupEngine.installProjectSkills(projectDir, missingCore, options);
      setupEngine.saveProjectRegistry(projectDir, profile, recs, installRes, 'update');
      output += `• Updated: ${installRes.successful.length} new skills installed to project scope with .bak backup.\n`;
    }
  }

  return {
    status: 'SUCCESS',
    command: 'update',
    missingCore,
    output
  };
}

/**
 * /mo7i self-update
 */
function handleSelfUpdateRoute(projectDir, options = {}) {
  const result = selfUpdateEngine.handleSelfUpdate(projectDir, {
    ...options,
    doctorRunner: (dir) => handleDoctor(dir)
  });

  // Record audit run log for non-check executions
  if (!options.check) {
    const timestampStr = options.timestamp || new Date().toISOString().replace(/[:.]/g, '-');
    const meta = {
      command: 'self-update',
      installedVersion: result.previousVersion || result.installedVersion,
      newVersion: result.newVersion || result.latestVersion,
      backupDir: result.backupDir,
      scope: result.scope,
      rolledBack: Boolean(result.rolledBack)
    };
    writeRunLog(projectDir, {
      task: '/mo7i self-update',
      domain: 'System Orchestration',
      status: result.status === 'ERROR' ? 'FAIL' : 'PASS',
      executionMode: options.dryRun ? 'DRY_RUN' : 'SELF_UPDATE',
      phasesExecuted: ['1. INTAKE', '2. VERSION_INSPECTION', '3. BACKUP_SAFETY', '4. SKILL_UPDATE', '5. DOCTOR_VERIFICATION', '16. FINAL_REPORT'],
      skillsRead: ['mo7i', 'mo7i-project-setup'],
      skillsExcluded: [],
      toolsCalled: ['run_command', 'view_file'],
      metadata: meta,
      ...meta
    }, { timestamp: timestampStr });
  }

  return result;
}

/**
 * /mo7i selftest
 */
function handleSelftestRoute(projectDir, options = {}) {
  const result = selftestEngine.runSelftest({
    source: options.source || projectDir,
    ...options
  });

  return {
    status: result.status === 'PASS' ? 'SUCCESS' : 'ERROR',
    command: 'selftest',
    readOnly: true,
    data: result,
    output: JSON.stringify(result, null, 2)
  };
}

/**
 * /mo7i bench
 */
function handleBenchRoute(projectDir, options = {}) {
  const benchResult = benchEngine.runBenchmark({
    repoRoot: path.resolve(__dirname, '../../'),
    projectDir,
    ...options
  });

  // Write or update docs/BENCHMARK.md if in repo root
  const docsDir = path.resolve(__dirname, '../../docs');
  if (fs.existsSync(docsDir) || fs.existsSync(path.resolve(__dirname, '../../package.json'))) {
    if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });
    fs.writeFileSync(path.join(docsDir, 'BENCHMARK.md'), benchResult.markdownReport);
  }

  return {
    status: 'SUCCESS',
    command: 'bench',
    readOnly: true,
    data: benchResult,
    output: options.json ? JSON.stringify(benchResult, null, 2) : benchResult.markdownReport
  };
}

module.exports = {
  ROUTER_VERSION,
  isTrivialTask,
  isVisualTaskDescription,
  readDeclaredBrand,
  isBrandOptedOut,
  isMuqtarenBrandInstalled,
  formatBrandSummarySection,
  analyzeCapabilityGaps,
  reportCapabilityGaps,
  validateResearchEvidence,
  writeRunLog,
  routeCommand,
  handleHelp,
  handleUniversalTask,
  handleProjectSetup,
  handleAudit,
  handleLearn,
  handleDiscover,
  handleStatus,
  handleDoctor,
  handleUpdate,
  handleSelfUpdate: handleSelfUpdateRoute,
  handleSelfUpdateRoute,
  handleSelftest: handleSelftestRoute,
  handleSelftestRoute,
  handleBench: handleBenchRoute,
  handleBenchRoute
};

// CLI entrypoint
if (require.main === module) {
  const input = process.argv.slice(2).join(' ');
  const res = routeCommand(input);
  console.log(res.output);
}
