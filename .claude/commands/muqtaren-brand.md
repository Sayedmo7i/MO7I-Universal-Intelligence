---
name: "muqtaren-brand"
description: "MUQTAREN Design & Visual Identity Layer. Use for any color, typography, layout, motion, logo, voice, or component library decision on a MUQTAREN-branded project."
usage: "/muqtaren-brand [check|assets|voice|logo|checklist]"
---

# /muqtaren-brand

Loads the MUQTAREN Design & Visual Identity skill.

**Activation check**: This skill is silent on unrelated projects. Verify one of:
1. `AGENTS.md` has `brand: muqtaren` in a `## Brand` section.
2. `.mo7i/project-profile.json` has `"brand": "muqtaren"`.
3. User explicitly invoked this command.

## Usage
```text
/muqtaren-brand              # Apply brand rules to current design task
/muqtaren-brand check        # Verify brand declaration
/muqtaren-brand assets       # Show assets manifest
/muqtaren-brand voice        # Show voice guidelines
/muqtaren-brand logo         # Show logo usage rules
/muqtaren-brand checklist    # Pre-merge brand checklist
```

Read `skills/muqtaren-brand/SKILL.md` and its `references/` files for the full system.
