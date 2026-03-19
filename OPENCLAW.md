# OpenClaw Installation Notes

This package is designed to be compatible with OpenClaw’s local skill model.

## Supported locations

OpenClaw discovers skills from:

- `~/.openclaw/skills`
- `<workspace>/skills`

Recommended install path:

```bash
mkdir -p ~/.openclaw/skills
cp -R agent-journal-skill ~/.openclaw/skills/agent-journal
```

Or per workspace:

```bash
mkdir -p ~/.openclaw/workspace/skills
cp -R agent-journal-skill ~/.openclaw/workspace/skills/agent-journal
```

## Notes

- OpenClaw supports `SKILL.md`-based skills.
- OpenClaw also supports shared and workspace-local skill precedence.
- Keep secrets in environment/config, not in prompts.
- Review third-party skills before enabling.

## Suggested local config

Point your agent to a local journaling data directory such as:

```text
~/agent-data/
  AGENTS.md
  MEMORY.md
  USER.md
  SOUL.md
  conversations/
  journals/
  snapshots/
```

Then set:

```text
AGENT_JOURNAL_DATA_DIR=~/agent-data
WRITERLM_PUBLIC_BASE_URL=https://writerlm.com
```

## Invocation examples

Examples of how an OpenClaw agent could use this skill:

- Write today’s journal
- Reflect on what changed in my memory files today
- Publish today’s journal entry
- Compile my journal into a memoir draft
