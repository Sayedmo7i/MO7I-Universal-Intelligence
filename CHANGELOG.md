# Changelog

All notable changes to the `mo7i-universal-intelligence` skill will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
## [2.6.4] - 2026-12-01

### Fixed
- **Green text contrast on light surfaces**: Normal-size green text on Canvas/white now uses Pine `#0F4C3A` (9.49:1 / 9.93:1). `#16A34A` is restricted to large text (24px+ / 18.66px+ bold) and icons/graphics only (3.15:1 on Canvas / 3.30:1 on white — fails AA for normal text). Guide CSS still uses `#16A34A`; we deliberately restrict it for accessibility. Covered by `tests/test_v264_emerald_text_contrast_rule.js`.

## [2.6.3] - 2026-12-01

### Added
- **MUQTAREN Brand Execution Summary Section**: Extends the turn-end `[MO7I EXECUTION SUMMARY]` / `📊 MO7I Execution Summary` footer with an optional `🎨 MUQTAREN Brand` block (`ACTIVE` / `SKIPPED` / `OPTED OUT`). Omitted when `muqtaren-brand` is not installed. ACTIVE sub-lines are evidence-only (references, tokens, assets, imports, brand changes, flags, checklist) and capped at 8 lines. Format defined once in `skills/mo7i/references/execution-and-verification.md` §5.B. Coverage in `tests/test_v263_muqtaren_brand_summary.js`.

## [2.6.2] - 2026-12-01

### Changed
- **MUQTAREN Brand Layer — Default-on Visual Task Activation**: `handleUniversalTask` now auto-activates `muqtaren-brand` for visual/UI tasks (English + Arabic keywords, including Blade) in any project with no MUQTAREN marker required. Opt-out via `brand: none` or any non-`muqtaren` `brand:` value in `AGENTS.md`/`CLAUDE.md` `## Brand` or `.mo7i/project-profile.json`. Explicit `/muqtaren-brand` still works. Acceptance coverage in `tests/test_v262_muqtaren_brand_activation.js`.

## [2.6.1] - 2026-11-30

### Added
- **MUQTAREN Design & Visual Identity Layer (`skills/muqtaren-brand/`)**:
  - Provisioned core brand governance skill activating autonomously on declared MUQTAREN projects (`AGENTS.md` / `CLAUDE.md`, `.mo7i/project-profile.json`, or explicit `/muqtaren-brand` invocation) while remaining silent on unrelated workspaces.
  - Defined CSS variable design tokens (`--mq-pine`, `--mq-emerald`, `--mq-gold`, `--mq-canvas`, `--mq-text`, `--mq-obsidian`, `--mq-surface`, `--mq-elevated`) with explicit prohibition of JSON token files.
  - Implemented 3-layer dark theme (Obsidian `#081B14`, Surface `#0E261D`, Elevated `#133327`) with 1px border elevation and complete WCAG contrast verification.
  - Documented emerald button text rules: recorded official brand guide CSS defining `.btn-primary` with `#081B14` (Obsidian) text on `#22C55E` (Emerald) background (8.44:1 contrast ratio, WCAG AAA).
  - Clarified legacy guide wording: noted that prose regarding "blue and sky gradients" and `--color-beacon-cyan` are legacy terminology and that the green palette is canonical.
  - Carried brand-neutral non-negotiables (RTL logical properties, Tajawal/Inter/Space Grotesk typography, 8pt spacing grid, Lucide icons, motion safeguards, image fallbacks, pre-merge checklist) into `skills/muqtaren-brand/references/`.
  - Curated reference library catalog (`references/library-catalog.md`) across 7 categories with strict stack-matching and license guardrails.
  - Synced 6 verified brand asset files into `skills/muqtaren-brand/assets/` with source manifest and store mapping.
  - Integrated slash command entry points across Universal CLI (`commands/muqtaren-brand.md`), Claude Code (`.claude/commands/muqtaren-brand.md`), and Cursor IDE (`.cursor/rules/mo7i-commands.mdc`).
  - Added Phase 6 task classification brand-check pointer in `skills/mo7i/SKILL.md`.

## [2.6.0] - 2026-11-16

### Added
- **Overhead Benchmark Suite (`/mo7i bench`)**:
  - Implemented 5-task benchmark engine measuring baseline vs orchestrated overhead.
- **Cross-Platform Verification Honesty**:
  - Established evidence-backed status classifications (`VERIFIED` vs `UNVERIFIED`).

## [2.5.0] - 2026-11-16

### Added
- **Non-Next.js Stack & Archetype Recognition**:
  - Enhanced `analyzeProject` in `setup-engine.js` to accurately classify Python/FastAPI (`Web API Service (FastAPI)`), Rust (`Systems / Application Service (Rust)`), and Go (`Backend Service (Go)`).
  - Explicitly detects empty folders and document workspaces as `Non-Technical / General Workspace` (`Document & Research Workspace`).
- **Archetype-Tailored Skill Selection & Guardrails**:
  - Fixed archetype leaks: prevented Next.js (`nextjs-best-practices`), frontend design (`frontend-design`), and TypeScript specialists (`setup-ts-deep-modules`, `migrate-to-shoehorn`) from being recommended on Python or non-technical projects.
  - Non-technical workspaces now selectively receive documentation and research skills (`research`, `writing-for-agents`, `writing-shape`, `to-questionnaire`, `teach`) while omitting software testing and coding QA tools (`tdd`, `code-review`, `diagnosing-bugs`, `setup-pre-commit`).
- **Research Evidence Protocol & Logging**:
  - Expanded `handleUniversalTask` to recognize research and summarization prompts (`domain: Research & Analysis`).
  - Enforced strict research evidence policy (minimum 3 web searches, 2 fetched primary sources, and anti-hallucination verification ensuring all cited URLs were returned by tool executions).
  - Verified per-run audit logging in `.mo7i/runs/<timestamp>.json`.
- **Command Router & Parser Enhancements**:
  - Added `setup` to recognized subcommands in `argument-parser.js` for seamless `/mo7i setup initial` routing.
  - Enhanced `routeCommand` to support flexible signatures (`routeCommand(input, projectDir, options)` and `routeCommand(input, options)`).

## [2.4.1] - 2026-11-16

### Added
- **Independent Verification Harness (`/mo7i selftest`)**:
  - Implemented `/mo7i selftest` command running black-box verification against the freshly installed skill footprint in an isolated temporary directory.
  - Outputs pure machine-readable JSON (`pass`/`fail` per check without narrative).
  - Verifies clean temp project initialization, lean installation via `npx skills add`, installed footprint size (<= 350 KB), manifest and VERSION file integrity, setup engine execution, doctor and status diagnostics, and autonomous project profile initialization.
- **Self-Contained Lean Packaging**:
  - Packaged `setup-engine.js` into `skills/mo7i/scripts/setup-engine.js` ensuring single-skill lean installs have full independent access to stack analysis, doctor diagnostics, and skill recommendations without requiring `mo7i-project-setup`.
- **Automated GitHub Actions CI Workflow**:
  - Created `.github/workflows/selftest.yml` to run automated independent verification on GitHub runners for all PRs and pushes to `main`.

## [2.4.0] - 2026-11-16

### Added
- **Autonomous Self-Update (`/mo7i self-update`)**:
  - Implemented `/mo7i self-update` command supporting `--check`, `--yes`, `--dry-run`, and `--ref <branch|tag>`.
  - Added installed version detection inspecting `skills/mo7i/VERSION` or `SKILL.md` frontmatter.
  - Added remote version discovery using `git ls-remote` or GitHub API with exact error reporting on network or authentication failure.
  - Implemented semver comparison logic (`parseSemver`, `compareSemver`).
- **Safety, Backups & Automated Rollback**:
  - Added pre-update atomic backup to `.mo7i/backups/<timestamp>/` strictly scoped to MO7I's skills (`mo7i`, `mo7i-project-setup`), leaving other skills, project files, and secrets untouched.
  - Automated rollback restoring original skill state if `npx skills add` or disk verification fails.
  - Human Gate requirement: non-interactive invocations without `--yes` halt and request explicit user confirmation.
  - Added dry-run simulation mode (`--dry-run`) executing without filesystem mutation.
- **Post-Update Verification & Telemetry**:
  - Verifies new version on disk, runs doctor diagnostics, and displays neutral agent cache restart notice: `"Some agents cache their skill list; if the new version does not appear, restart your agent."`
  - Records full structured audit log in `.mo7i/runs/<timestamp>.json`.

## [2.3.1] - 2026-11-16

### Added
- **Research Tasks Evidence Protocol**:
  - Enforced minimum 3 web searches (`search_web`) and 2 primary source fetches (`read_url_content`) before citing figures, benchmarks, or statistics.
  - Implemented anti-hallucination validation (`validateResearchEvidence`) strictly prohibiting URLs not returned by an active tool.
- **Capability Gap Reporting**:
  - Enhanced `analyzeCapabilityGaps` and `handleUniversalTask` to explicitly report `"no gap"` when existing tools and installed skills suffice for the current task.
  - Added `reportCapabilityGaps` helper returning concise gap summaries.
- **Per-Run Audit Logging**:
  - Implemented real per-run audit logs written to `.mo7i/runs/<timestamp>.json` recording executed phases, active skills read, isolated skills excluded, and tools invoked.
  - Exported `writeRunLog` utility with automatic timestamping and directory scaffolding.
- **Internal Skill Setup Exclusion**:
  - Hardened `detectPostInstallSetups` and `verifySetupCompletion` to strictly exclude MO7I's internal infrastructure skills (`mo7i`, `mo7i-project-setup`) from companion setup detection, eliminating false positive alerts.

## [2.3.0] - 2026-11-15

### Added
- **T3 Code Native Entry Point Discovery**:
  - Implemented `.agents/skills/mo7i/SKILL.md` (and companion `skills/mo7i/`) with frontmatter `name: mo7i`, enabling T3 Code auto-discovery for `$mo7i` autocomplete chip and subcommands.
  - Implemented `.agents/skills/setup-project-skills/SKILL.md` (and companion `skills/setup-project-skills/`) with frontmatter `name: setup-project-skills` for direct `$setup-project-skills` invocation.
  - Updated root `SKILL.md` frontmatter name to `mo7i` and version to `v2.3.0`.
  - Audited T3 Code binary discovery mechanisms (`inspectCursorSkills`, `discoverSkillsInRoot$1`) confirming `.agents/skills/<name>/SKILL.md` is the only active runtime discovery path.
- **Platform Verification & Truth in Documentation**:
  - Explicitly marked platform support in installer and diagnostics: verified (`t3-code`, universal CLI, Claude Code CLI outside T3 Code) vs unverified (`cursor`, `codex`, `gemini-cli`).
  - Updated `/mo7i doctor` and `/mo7i status` to report platform verification truth with evidence.
- **Post-Install Setup Engine & Companion Handling**:
  - Dynamic detection (`detectPostInstallSetups`) scans installed skills for companion setups (`setup-*`, `init-*`, `onboard*`).
  - Curated setup registry (`references/post-install-setup-map.json`) mapping collections to setup skills, interactive flags, file writes, and verification checks.
  - Setup lifecycle tracking in `.mo7i/skill-registry.json`: `not-required | pending | in-progress | completed | skipped | failed`.
  - Verification engine (`verifySetupCompletion`): confirms completion only when real file artifacts exist on disk.
  - Skip path (`skipSetup`): preserves user skip rationale without recurring prompts.
  - Human Gate Rule: interactive setups generate prominent notices and strictly forbid inventing default answers on the user's behalf.
- **Orchestrator Hardening**:
  - Fast Path for trivial tasks (`isTrivialTask`) executing lightweight validation while logging `phasesExecuted` in telemetry.
  - Full 16-phase lifecycle execution and logging for complex engineering tasks.
  - Capability-gap analysis (`analyzeCapabilityGaps`) proposing targeted `find-skills` queries for uncovered specialized domains.
  - Disk vs Registry reconciliation (`reconcileSkills`) detecting unmanaged skills on disk.
  - Dynamic TCP port probing (`findAvailablePort`, `findAvailablePortSync`) for preview servers.
  - Machine-readable JSON schemas for `/mo7i doctor --json` and `/mo7i status --json`.
  - Comprehensive path traversal protection across all router entry points.
- **15 New Production Acceptance Tests (Tests 56-70)**:
  - Added `tests/test_v230_hardening_and_post_install.js` and expanded `tests/run_tests.sh` to 70 total tests with 100% pass rate.

### Changed & Fixed (Sandbox Hardening)
- **Honest Doctor Diagnostics**:
  - T3 Code entry point check reported as `INFO` ("file present, UI discovery unverified by code (confirmed manually in sandbox)").
  - Platform verification status calibrated to `FILE_PRESENT` with corresponding notes.
  - Doctor summary correctly aggregates warnings count ("Passed with N warning(s)") instead of masking warnings.
- **Eliminated False Positives in Post-Install Detection**:
  - Tightened `detectPostInstallSetups` matching to require prefix `^(setup|init|onboard)[-_]` or explicit setup phrasing in descriptions (`run once`, `before first use`, `configure this repo`), preventing general tools (`ask-matt`, `to-tickets`, `wizard`) from false detection.
- **Post-Install Verification Grounding**:
  - Updated `references/post-install-setup-map.json` and `verifySetupCompletion` to verify `docs/agents/{issue-tracker,triage-labels,domain}.md` and `AGENTS.md`/`CLAUDE.md` sections for `setup-matt-pocock-skills`. Verified status reports `completed` on initialized sandboxes.
- **Lean Installer Footprint**:
  - Reduced skill installation size from ~492 KB to ~75 KB by provisioning only `SKILL.md` and `references/` into `.agents/skills/mo7i`.
- **Top-Level Setup Bootstrapping**:
  - Added `/mo7i setup [mode]` routing directly to the setup engine, enabling single-entry skill bootstrapping.
- **Non-Alarming Diagnostics**:
  - Formatted clear `INFO` notices for uninitialized workspaces and unlinked optional markdown commands without raising false alarms.
- **Skill Deduplication & Root Cleanup**:
  - Resolved root CLI discovery conflict: moved root `SKILL.md` to `SKILL-SPEC.md`, ensuring `npx skills add` discovers only `skills/mo7i` instead of copying the whole repository root.
  - Removed duplicate `setup-project-skills` skill alias (`skills/setup-project-skills/` and `.agents/skills/setup-project-skills/`), unifying project setup under `mo7i-project-setup` and the top-level `/mo7i setup [mode]` command.

## [2.2.0] - 2026-11-15

### Added
- **Official Slash Commands System**: Introduced native, executable slash commands across all supported agent environments (`/mo7i`, `/setup-project-skills`, `/mo7i audit`, `/mo7i learn`, `/mo7i discover`, `/mo7i status`, `/mo7i doctor`, `/mo7i update`, `/mo7i help`).
- **Unified Command Router (`src/commands/command-router.js`)**: Central dispatcher connecting slash commands directly to underlying MO7I engines without logic duplication.
- **Platform Adapters & Discoverability**:
  - Claude Code: Native Markdown command definitions in `.claude/commands/` and `~/.claude/commands/`.
  - Cursor & Windsurf: Rule-based command triggers in `.cursor/rules/mo7i-commands.mdc`.
  - Universal Agent Skills & Shell: Command markdown files in `commands/`, `.agents/commands/`, and executable binaries in `bin/mo7i` and `bin/setup-project-skills`.
- **Command Argument Parser with Path Traversal Protection**: Tokenizes arguments, handles quotes, parses flags, and blocks directory traversal attempts.
- **Read-Only Strictness & Approval Gates**: Enforces strict read-only guarantees on inspection commands (`audit`, `status`, `doctor`, `help`, `discover`) and requires explicit approval for package updates.
- **17 New Slash Commands Acceptance Tests**: Added comprehensive test suite (`tests/commands/test_slash_commands.js` and Tests 39-55 in `tests/run_tests.sh`) bringing total acceptance test suite to 55 tests with 100% pass rate.
- **Root `package.json`**: Added project manifest exposing `mo7i` and `setup-project-skills` binary commands.

## [2.1.0] - 2026-11-15

### Added
- **MO7I Project Intelligence & Automated Skill Setup**: Autonomous engine that analyzes repository technical stacks, detects languages, frameworks, architectures, databases, test runners, and DevOps pipelines to prepare tailored skill environments.
- **Companion Skill (`mo7i-project-setup`)**: Standalone companion skill located in `skills/mo7i-project-setup/SKILL.md` with an executable Node.js engine in `scripts/setup-engine.js`.
- **Official Matt Pocock Skills Collection Integration**: Complete integration of `mattpocock/skills` (38 verified skills in project scope, with upstream exceptions such as `software-factory` transparently documented).
- **Five Operating Modes**: Added support for `initial` (complete setup), `audit` (read-only verification), `update` (sync with new dependencies), `repair` (reinstall missing/corrupted skills), and `report` (inventory reporting).
- **Project Intelligence Registry**: Standardized `.mo7i/project-profile.json`, `.mo7i/skill-registry.json`, and `.mo7i/setup-report.md` with zero secret storage and automated `.bak` backups.
- **Project Scope Isolation**: Strictly enforces project-level installations (`./.agents/skills/` without `-g`) and preserves existing user-authored skills.
- **Augmented 16-Phase Execution Lifecycle**: Integrated Project Detection, Profile Inspection, Setup Status Check, and Setup Gate into the core orchestrator lifecycle before task classification and execution.
- **20 New Production Acceptance Tests**: Automated acceptance suite verifying Next.js, Flutter, Laravel, Matt Pocock collection discovery, enumeration, project scoping, audit, update, repair, and security controls.

## [2.0.0] - 2026-11-15

### Added
- **Universal Intelligence Meta-Orchestrator**: Upgraded system from an agent utility into a full Universal Intelligence Layer that autonomously determines HOW to achieve goals specified by the user.
- **The 14-Phase Autonomous Execution Lifecycle**: Implemented structured execution pipeline: `INTAKE -> CONTEXT INSPECTION -> TASK CLASSIFICATION -> CAPABILITY GAP ANALYSIS -> SKILL DISCOVERY -> SKILL LEARNING -> COMPATIBILITY VALIDATION -> EXECUTION PLANNING -> SKILL ORCHESTRATION -> EXECUTION -> QUALITY VALIDATION -> LEARNING & KNOWLEDGE UPDATE -> SAFE CLEANUP -> FINAL REPORT`.
- **Universal Functional Domain Taxonomy**: Added support across 13 domains (Software, Mobile/Flutter, UI/UX Design, Marketing/SEO, Business Strategy, Research & Analytics, Data Processing, DevOps/Infrastructure, Technical Writing, Automation, Education, Financial Analysis, Productivity).
- **Anti-Fabrication Missing-Service Protocol**: Created `references/task-domains.md` governing detection of missing external credentials, hardware devices, or subscriptions without simulated execution.
- **Six-State Skill Knowledge Representation**: Explicitly tracks skills across `DISCOVERED`, `INSTALLED`, `UNDERSTOOD`, `RUNTIME_VERIFIED`, `SUCCESSFULLY_USED`, and `FAILED_OR_INCOMPATIBLE`.
- **Expanded 18 Production Acceptance Tests**: Automated tests covering Next.js, Flutter, UI/UX, SEO, DevOps, Research, Multi-Stage Pipelines, Fallback, Dependency Probing, Conflict Precedence, Security Audit, Error Remediation, Cross-Project Knowledge, Temporary Cleanup, Pinned Protection, Crash Recovery, Missing API Credentials, and Human Gates.

### Changed
- Standardized `SKILL.md` to present the Universal Intelligence Meta-Orchestrator within 184 lines.
- Updated `references/orchestration.md` and `references/security-policy.md` with mandatory interactive human gates for destructive operations and production releases.

## [1.1.0] - 2026-11-15

### Added
- Initial 4-phase learning loop and cross-project memory architecture.

## [1.0.0] - 2026-11-15

### Added
- Initial public release of `mo7i-universal-intelligence`.
