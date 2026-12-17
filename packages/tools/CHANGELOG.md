# @elicitly/tools

## 0.8.11

### Patch Changes

- bfa9ebb: Hardening: in an `elicit_display` view, clicking a `javascript:` or `data:` link now does nothing, even when the host's Content-Security-Policy allows inline script, so a URL from `context` placed in an `href` can't run code when clicked. Web links still open through the host, and `mailto:`, `tel:` and in-page links work as before. Thanks to HOG3 for the report.

## 0.8.10

### Patch Changes

- 56a3c3a: Security: when a host blocks `elicit_display`'s template frame, the view now shows the template's text only, so template code can't run outside the sandbox. See [GHSA-7wvg-xx3x-272j](https://github.com/elicitly/elicitly/security/advisories/GHSA-7wvg-xx3x-272j).

## 0.8.9

### Patch Changes

- f64a00d: Security: `elicit_display` templates can no longer read files from the computer the server runs on. Thanks to [HOG3](https://hog3.com) for reporting it. See [GHSA-h954-hr7v-qj76](https://github.com/elicitly/elicitly/security/advisories/GHSA-h954-hr7v-qj76).

## 0.8.8

### Patch Changes

- cb4fc52: Every tool now declares all four MCP tool hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) instead of leaving some to the spec's defaults. Nothing about what the tools do changes; hosts and directories that read the hints now see each one stated. `elicit_doctor` and `elicit_display` are read-only and idempotent; `elicit_confirm` and `elicit_form` stay not read-only, as before, and are not idempotent, since each call asks the user again.

## 0.8.7

No changes in this release.

## 0.8.6

No changes in this release.

## 0.8.5

### Patch Changes

- 5e9b3d5: Raise the minimum liquidjs runtime dependency to ^10.30.1.
- 56b1767: Raise the minimum @modelcontextprotocol/sdk runtime dependency to ^1.32.2.

## 0.8.4

### Patch Changes

- c974014: Add Elicitly™ trademark attribution to the package READMEs and NOTICE files, pointing to the new TRADEMARKS.md and the policy at https://www.elicitly.ai/trademarks/.
- e7f0a60: Raise the minimum zod runtime dependency to ^4.6.7.

## 0.8.3

### Patch Changes

- 939c789: `elicit_display`: a render now shrinks when its content gets shorter, for example after the chat panel widens and a layout un-stacks. Before, the view reported `scrollHeight`, which never drops below the space already given, so the render could grow but not shrink and kept empty space at the bottom. The view and its template frame now report the height of the content itself.

## 0.8.2

### Patch Changes

- 240e34d: Output schemas for `elicit_confirm`, `elicit_doctor`, and `elicit_form` (and the objects nested in them) now allow additional properties. Hosts cache tool definitions and validate `structuredContent` against the cached schema, so a strict schema would turn any future result field into an error until the host refreshes its tool list. Result types are unchanged.

## 0.8.1

### Patch Changes

- fcf049b: `elicit_display`: a render that's already on screen now follows the host's theme when it changes (for example an automatic light/dark switch while a conversation stays open). The view relays `ui/notifications/host-context-changed` theme updates into the sandboxed template frame; before, only the title bar switched and the template kept the theme it loaded with.

## 0.8.0

### Minor Changes

- 9384c20: Add `elicit_display`: show the user a LiquidJS template rendered as HTML, inline as an MCP App (`ui://elicitly/display`) in hosts that support MCP Apps. The rendered HTML travels in the result's `_meta`, so it never enters the model's context; when the host didn't advertise MCP Apps, the text result tells the model to present the information itself. Templates may load Tailwind/DaisyUI from jsDelivr, and `ELICITLY_DISPLAY_RESOURCE_DOMAINS` (comma-separated `https://` origins) allows more image/script/style hosts (the Claude Desktop extension exposes it as the "elicit_display: extra allowed origins" setting). When a template references images, scripts, or styles from origins the view will block, the text result names them alongside the allowed origins. `@elicitly/tools` exports `registerDisplayTool` and gains a runtime dependency on `liquidjs` (bundled into the `elicitly` CLI).

## 0.7.2

### Patch Changes

- bb7daa0: Tighten the elicit_doctor tool description for TDQS. The old text was one run-on sentence that re-documented every output field (initialize/support/deprecations/probes) — content already in the outputSchema — and gave no when-to-use guidance, scoring B (Conciseness 2/5, Usage Guidelines 2/5) on Glama while elicit_form/elicit_confirm scored A. The new description leads with purpose and when-to-use, states behavior (passive vs probe, read-only), and drops the schema-duplicating field dump. Behavior unchanged.

## 0.7.1

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

### Minor Changes

- 5386063: Richer tool contracts for elicit_confirm, elicit_doctor, and elicit_form (elicitly/elicitly#25): per-parameter descriptions on every input, human-readable titles, tool annotations (readOnlyHint / destructiveHint / openWorldHint), declared output schemas, and results that now carry `structuredContent` alongside the existing JSON text content. Descriptions gained explicit confirm-vs-form disambiguation and elicit_form now states the MCP-spec prohibition on requesting secrets. No behavioral changes to inputs or validation.

## 0.5.1

### Patch Changes

- e85be2f: `elicit_doctor`'s live probe now bounds its own elicitation timeout to 40s (`PROBE_TIMEOUT_S`), below the ~60s tool-call limit common to MCP hosts. Previously the probe inherited the SDK's 60s default and raced the host limit, so on hosts like Claude Desktop the finished `advertised_but_unanswered` report never returned in-band — the host killed the call first. The report now completes and returns within the host window. Fixes [#14](https://github.com/elicitly/elicitly/issues/14).

## 0.5.0

## 0.4.1

## 0.4.0

### Minor Changes

- c68112e: `elicit_doctor`: error probes now carry the underlying rejection in
  `probes.elicitationForm.reason` (one line, clipped to 300 chars). A bare
  `action: "error"` verdict couldn't distinguish a client error response from a
  malformed result from a transport failure — the detail that decides whether a
  broken host fingerprint is the host's bug or the server's. Deliberately
  diagnostic output rather than telemetry: host bugs are unactionable noise in
  an error tracker, but gold in a fingerprint.

## 0.3.0

### Minor Changes

- 8a57609: `elicit_doctor`: the fast-cancel probe verdict is now
  `advertised_but_autocanceled` (was `advertised_but_broken`) and the
  human-implausibility threshold is 2000ms (was 250ms). Field data forced both:
  Claude Code 2.1.223 auto-cancels streamable-HTTP elicitation at ~1.5s measured
  server-side (network latency the 250ms local-stdio bound never accounted for),
  which the old classifier misreported as `user_declined` — blaming a human for
  a dismissal no human ever saw. The new name is also more precise: the host
  processed the request and refused it; nothing about the wire is broken.

## 0.2.0

### Minor Changes

- cf15481: `elicit_doctor`: new `advertised_but_unanswered` probe verdict. The elicitation
  probe previously reported `unsupported` when the SDK's request timeout fired
  (nobody answered the dialog within the ~60s window), conflating a working host
  with a broken one. The doctor now detects the SDK's `RequestTimeout` error
  (-32001) and reports `action: "timeout"` with verdict
  `advertised_but_unanswered` instead.
- 2dd6fa6: Breaking: `elicit_confirm` no longer echoes the MCP elicitation `action` (or
  the `message`) in its result. The contract is now `confirmed` alone —
  `true` = proceed, `false` = a human explicitly said no (whether they chose the
  Cancel option or declined the dialog), `null` = no answer was obtained — plus
  `reason: "dismissed" | "error"` only on the `null` case.
  
  Rationale: `{ confirmed: false, action: "accept" }` (an accepted form whose
  selected choice was Cancel) was technically correct and rhetorically
  hazardous — LLM callers can misread the stray "accept" as a yes. Which
  control carried the "no" has no caller value, so the protocol action is no
  longer surfaced; `elicit_form` remains the raw passthrough for callers who
  need it.

## 0.1.1

### Patch Changes

- 1cd0b61: Releases now publish via npm trusted publishing (GitHub Actions OIDC) with
  automatic provenance — no long-lived npm token in CI. No runtime changes.
