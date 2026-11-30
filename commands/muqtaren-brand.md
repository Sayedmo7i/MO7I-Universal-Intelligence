---
name: "/muqtaren-brand"
description: "MUQTAREN Design & Visual Identity Layer. Activates brand governance for MUQTAREN Digital Solutions products. Use for any color, typography, layout, motion, logo, voice, or component library decision on a MUQTAREN-branded project."
usage: "/muqtaren-brand [check|assets|voice|logo|checklist]"
---

# /muqtaren-brand

Loads the MUQTAREN Design & Visual Identity skill for the current project.

**Only activates for MUQTAREN products.** The project must be declared via one of:
- `## Brand` section in `AGENTS.md` / `CLAUDE.md` with `brand: muqtaren`
- `.mo7i/project-profile.json` containing `"brand": "muqtaren"`
- Explicit invocation of this command

## Usage

```text
/muqtaren-brand              # Load the skill and begin brand-governed design work
/muqtaren-brand check        # Verify project is a MUQTAREN product and declaration is present
/muqtaren-brand assets       # Show assets manifest and pending items
/muqtaren-brand voice        # Show voice guidelines and say-this/not-this pairs
/muqtaren-brand logo         # Show logo usage rules and variant availability
/muqtaren-brand checklist    # Run pre-merge brand checklist interactively
```

## Examples
- `/muqtaren-brand` — apply MUQTAREN brand rules to current design task
- `/muqtaren-brand checklist` — verify all brand requirements before PR

## Direct Execution
```bash
# This skill is content-only (no binary). Read SKILL.md directly:
cat skills/muqtaren-brand/SKILL.md
```
