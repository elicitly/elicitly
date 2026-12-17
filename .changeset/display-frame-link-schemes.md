---
"elicitly": patch
"@elicitly/tools": patch
---

Hardening: in an `elicit_display` view, clicking a `javascript:` or `data:` link now does nothing, even when the host's Content-Security-Policy allows inline script, so a URL from `context` placed in an `href` can't run code when clicked. Web links still open through the host, and `mailto:`, `tel:` and in-page links work as before. Thanks to HOG3 for the report.
