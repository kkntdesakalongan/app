---
name: skill-creator
description: Create or update a skill with appropriately scoped instructions, frontmatter, and supporting resources.
metadata:
  short-description: Create or update a skill
---

# Skill creator

Follow [writing-for-agents](../writing-for-agents/SKILL.md) for pointer wording, co-location, and progressive disclosure.

## Workflow

1. **Define scope and triggers.** Collect representative user requests and check existing skills before creating a new one. Keep product choices, permissions, and scope decisions with the user. Done when the skill's boundary and trigger branches do not overlap an existing skill.
2. **Structure the folder.** Match the folder name and YAML `name` in lowercase hyphenated form. Disclose detail across three stages:
   - `name` and `description` in YAML frontmatter: always loaded for skill selection. Lead with the action and name each genuine trigger branch once.
   - `SKILL.md` body: loaded when selected. Keep purpose, ordered steps, essential constraints, and links here.
   - Optional folders (`references/`, `scripts/`, `assets/`): create only when the workflow needs them. Put conditional detail in `references/`, repeatable or fragile commands in `scripts/`, and generated output templates in `assets/`. Keep inherited policies and unrelated workflows out.
3. **Validate and test routing.** Check frontmatter, relative links, and referenced paths. Run any new or changed scripts to confirm they work. When changing triggers or structure, test representative prompts in a clean context and tighten instructions that misroute.

## Helper scripts

- `scripts/init_skill.py <skill-name> --path <output-directory> [--resources scripts,references,assets] [--examples]`
- `scripts/quick_validate.py <path-to-skill-folder>`
- `scripts/generate_openai_yaml.py <path-to-skill-folder> --interface key=value`

## UI metadata (`agents/openai.yaml`)

- Use unquoted keys and quoted string values.
- Supported `interface` keys: `display_name`, `short_description` (25-64 characters), `icon_small`, `icon_large`, `brand_color`, and `default_prompt`. Use relative icon paths under `assets/` and mention the skill as `$skill-name` in `default_prompt`.
- Each `dependencies.tools` entry uses `type: "mcp"`, `value`, `description`, `transport`, and `url`.
- Omit `policy.allow_implicit_invocation` for default model discovery; set it to `false` for user-only invocation.
- `generate_openai_yaml.py` overwrites the file. Edit existing metadata in place when preserving other fields.
