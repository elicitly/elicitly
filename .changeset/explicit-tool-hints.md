---
"elicitly": patch
"@elicitly/tools": patch
---

Every tool now declares all four MCP tool hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) instead of leaving some to the spec's defaults. Nothing about what the tools do changes; hosts and directories that read the hints now see each one stated. `elicit_doctor` and `elicit_display` are read-only and idempotent; `elicit_confirm` and `elicit_form` stay not read-only, as before, and are not idempotent, since each call asks the user again.
