---
"elicitly": patch
"@elicitly/tools": patch
---

Security: when a host blocks `elicit_display`'s template frame, the view now shows the template's text only, so template code can't run outside the sandbox. See [GHSA-7wvg-xx3x-272j](https://github.com/elicitly/elicitly/security/advisories/GHSA-7wvg-xx3x-272j).
