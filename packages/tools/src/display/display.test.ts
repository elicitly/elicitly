import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { Liquid } from "liquidjs"
import { describe, expect, it, vi } from "vitest"
import { MAX_CONTEXT_BYTES, MCP_APPS_EXTENSION, registerDisplayTool } from "./register.js"
import { MAX_TEMPLATE_CHARS, renderTemplate } from "./render.js"
import {
  buildFrameDocument,
  buildViewHtml,
  DISPLAY_META_KEY,
  DISPLAY_VIEW_URI,
  displayCsp,
  displayViewUri,
  MCP_APP_MIME_TYPE,
} from "./view.js"

type Rendered = { title: string | null; html: string }

async function connect(opts: { apps?: boolean; extra?: string[]; unknownCaps?: boolean } = {}) {
  const server = new McpServer({ name: "t", version: "9.9.9" })
  registerDisplayTool(server, { version: "9.9.9", extraResourceDomains: opts.extra })
  // A transport that never captured the client's initialize (e.g. a stateless lane).
  if (opts.unknownCaps) vi.spyOn(server.server, "getClientCapabilities").mockReturnValue(undefined)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client(
    { name: "c", version: "0" },
    {
      capabilities: opts.apps
        ? { extensions: { [MCP_APPS_EXTENSION]: { mimeTypes: [MCP_APP_MIME_TYPE] } } }
        : {},
    },
  )
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  return client
}

async function display(client: Client, args: Record<string, unknown>) {
  const res = await client.callTool({ name: "elicit_display", arguments: args })
  const text = (res.content as { type: string; text: string }[])[0].text
  const rendered = (res._meta as Record<string, Rendered> | undefined)?.[DISPLAY_META_KEY]
  return { isError: res.isError === true, text, rendered }
}

describe("renderTemplate", () => {
  it("escapes interpolated values but keeps template markup", async () => {
    const r = await renderTemplate("<b>{{ context.name }}</b>", { name: "<script>x</script>" })
    expect(r).toEqual({ ok: true, html: "<b>&lt;script&gt;x&lt;/script&gt;</b>" })
  })

  it("passes a data: URI from context through escaping intact", async () => {
    const src = "data:image/png;base64,iVBORw0KGgo+/A=="
    const r = await renderTemplate('<img src="{{ context.src }}">', { src })
    expect(r).toEqual({ ok: true, html: `<img src="${src}">` })
  })

  it("uses JavaScript-style truthiness (0 and empty string are falsy)", async () => {
    const r = await renderTemplate("{% if context.n %}yes{% else %}no{% endif %}", { n: 0 })
    expect(r).toEqual({ ok: true, html: "no" })
  })

  it("refuses a template over the size cap without parsing it", async () => {
    const r = await renderTemplate("x".repeat(MAX_TEMPLATE_CHARS + 1), {})
    expect(r).toEqual({ ok: false, error: `template exceeds ${MAX_TEMPLATE_CHARS} characters` })
  })

  it("stringifies a non-Error throw", async () => {
    const spy = vi.spyOn(Liquid.prototype, "parseAndRender").mockRejectedValueOnce("boom")
    expect(await renderTemplate("x", {})).toEqual({ ok: false, error: "boom" })
    spy.mockRestore()
  })

  it("reports parse errors as a message instead of throwing", async () => {
    const r = await renderTemplate("{% badtag %}", {})
    expect(r.ok).toBe(false)
  })

  // package.json sits in the working directory the tests run from, so each
  // tag would read it if the engine could load files.
  it.each([
    "{% include 'package.json' %}",
    "{% render 'package.json' %}",
    "{% layout 'package.json' %}x",
  ])("can't read files: %s", async (template) => {
    const r = await renderTemplate(template, {})
    expect(r.ok).toBe(false)
    expect(JSON.stringify(r)).not.toContain("@elicitly/tools")
  })
})

describe("displayCsp", () => {
  it("always allows jsDelivr and de-duplicates extra origins", () => {
    expect(displayCsp(["https://img.example.com", "https://cdn.jsdelivr.net"])).toEqual({
      resourceDomains: ["https://cdn.jsdelivr.net", "https://img.example.com"],
    })
  })
})

describe("displayViewUri", () => {
  it("keeps the bare URI for the default policy", () => {
    expect(displayViewUri(displayCsp())).toBe(DISPLAY_VIEW_URI)
  })

  it("gives a widened policy its own stable, order-independent URI", () => {
    const a = displayViewUri(displayCsp(["https://a.example.com", "https://b.example.com"]))
    const b = displayViewUri(displayCsp(["https://b.example.com", "https://a.example.com"]))
    expect(a).toMatch(/^ui:\/\/elicitly\/display\?csp=[0-9a-f]{8}$/)
    expect(b).toBe(a)
    expect(displayViewUri(displayCsp(["https://c.example.com"]))).not.toBe(a)
  })
})

describe("buildFrameDocument", () => {
  it("wraps the render in a standalone document with the height reporter", () => {
    const doc = buildFrameDocument("<p>hi</p>")
    expect(doc.startsWith("<!doctype html>")).toBe(true)
    expect(doc).toContain("<p>hi</p>")
    expect(doc).toContain("elicitly:'height'")
    expect(doc).toContain("@layer elicitly-base{")
    expect(doc).toContain("m.elicitly!=='theme'")
  })

  // scrollHeight never drops below the frame's current height, so a render
  // that reflows shorter (a wider panel, a stylesheet loading) kept the old
  // height. Both reporters must measure the root's box instead.
  it("reports heights that can shrink, in the frame and in the view", () => {
    const doc = buildFrameDocument("<p>hi</p>")
    expect(doc).toContain("h:Math.ceil(document.documentElement.getBoundingClientRect().height)")
    expect(doc).not.toContain("h:document.documentElement.scrollHeight")
    const view = buildViewHtml("9.9.9")
    expect(view).toContain("Math.ceil(el.getBoundingClientRect().height)")
    expect(view).not.toContain("height: el.scrollHeight")
  })
})

describe("frame links", () => {
  // The frame has only the host's CSP, which may allow inline script, so a
  // javascript: or data: URL from context in an href would run when clicked.
  it("cancels clicks on links that aren't web, mail, phone or in-page", () => {
    const doc = buildFrameDocument("<p>hi</p>")
    expect(doc).toContain("closest('a[href],area[href]')")
    expect(doc).toContain("if(/^https?:$/.test(a.protocol)){e.preventDefault();p({elicitly:'open'")
    expect(doc).toContain("else if(!/^(about|mailto|tel):$/.test(a.protocol))e.preventDefault()")
  })

  it("asks the host to open only http(s) URLs", () => {
    const view = buildViewHtml("9.9.9")
    expect(view).toContain(
      'm.elicitly === "open" && typeof m.url === "string" && /^https?:/i.test(m.url)',
    )
  })
})

describe("buildViewHtml", () => {
  // The template's HTML runs only inside the sandboxed srcdoc frame. Put into
  // the view itself, its event-handler attributes would run with the view's
  // access to the host, so nothing may insert it there as HTML.
  it("never inserts template HTML into the view", () => {
    const view = buildViewHtml("9.9.9")
    expect(view).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/)
    expect(view).toContain("frame.srcdoc = doc")
  })
})

describe("registerDisplayTool", () => {
  it("links elicit_display to the view through _meta.ui.resourceUri", async () => {
    const client = await connect()
    const tool = (await client.listTools()).tools.find((t) => t.name === "elicit_display")
    expect(tool?._meta).toEqual({ ui: { resourceUri: DISPLAY_VIEW_URI } })
    expect(tool?.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    })
  })

  it("points the tool at the CSP-specific view URI when the allowlist is widened", async () => {
    const extra = ["https://img.example.com"]
    const client = await connect({ extra })
    const tool = (await client.listTools()).tools.find((t) => t.name === "elicit_display")
    expect(tool?._meta).toEqual({ ui: { resourceUri: displayViewUri(displayCsp(extra)) } })
  })

  it("serves the current view for the bare URI and any ?csp= variant", async () => {
    const client = await connect({ extra: ["https://img.example.com"] })
    for (const uri of [DISPLAY_VIEW_URI, `${DISPLAY_VIEW_URI}?csp=00000000`]) {
      const { contents } = await client.readResource({ uri })
      const [view] = contents as { uri: string; text: string; _meta: unknown }[]
      expect(view.uri).toBe(uri)
      expect(view.text).toContain('"ui/initialize"')
      expect(view._meta).toMatchObject({
        ui: { csp: { resourceDomains: ["https://cdn.jsdelivr.net", "https://img.example.com"] } },
      })
    }
  })

  it("names the allowed external origins in the tool description", async () => {
    const client = await connect({ extra: ["https://img.example.com"] })
    const tool = (await client.listTools()).tools.find((t) => t.name === "elicit_display")
    expect(tool?.description).toContain("https://cdn.jsdelivr.net, https://img.example.com")
  })

  it("serves the view as an MCP App resource with its CSP", async () => {
    const client = await connect({ extra: ["https://img.example.com"] })
    const { contents } = await client.readResource({ uri: DISPLAY_VIEW_URI })
    const [view] = contents as { mimeType: string; text: string; _meta: unknown }[]
    expect(view.mimeType).toBe(MCP_APP_MIME_TYPE)
    expect(view.text).toContain('"ui/initialize"')
    // The frame wrapper ships in the view, with its own </script> escaped.
    expect(view.text).toContain("@layer elicitly-base{")
    expect(view.text.match(/<\/script>/g)).toHaveLength(1)
    expect(view._meta).toEqual({
      ui: {
        csp: { resourceDomains: ["https://cdn.jsdelivr.net", "https://img.example.com"] },
        prefersBorder: true,
      },
    })
  })

  it("returns the render under _meta and a summary as text", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, {
      template: "<ul>{% for i in context.items %}<li>{{ i }}</li>{% endfor %}</ul>",
      context: { items: ["a", "b"] },
      title: "Items",
    })
    expect(r.isError).toBe(false)
    expect(r.text).toBe('Displayed "Items".')
    expect(r.rendered?.title).toBe("Items")
    expect(r.rendered?.html).toBe("<ul><li>a</li><li>b</li></ul>")
    expect(Object.keys(r.rendered ?? {}).sort()).toEqual(["html", "title"])
  })

  it("prefers the caller's summary for the text result", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, { template: "x", summary: "Three open invoices." })
    expect(r.text).toBe("Three open invoices.")
  })

  it("warns the model when the host did not advertise MCP Apps", async () => {
    const client = await connect({ apps: false })
    const r = await display(client, { template: "x" })
    expect(r.text).toContain("did not advertise MCP Apps support")
    expect(r.rendered).toBeDefined()
  })

  it("doesn't warn when the host's capabilities are unknown", async () => {
    const client = await connect({ unknownCaps: true })
    const r = await display(client, { template: "x" })
    expect(r.text).toBe("Displayed the rendered content.")
  })

  it("names blocked origins and the allowlist in the result text", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, {
      template: '<img src="{{ context.src }}"><img src="{{ context.src }}?2">',
      context: { src: "https://upload.wikimedia.org/jupiter.png" },
      summary: "Jupiter.",
    })
    expect(r.text).toBe(
      "Jupiter. The view blocks content from https://upload.wikimedia.org (2 references), so it won't load. Allowed origins: https://cdn.jsdelivr.net. Use an allowed origin, leave it out, or tell the user which origin to allow.",
    )
    expect(r.rendered).toBeDefined()
  })

  it("uses the singular for a single blocked reference", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, { template: '<img src="https://a.test/x.png">' })
    expect(r.text).toContain("https://a.test (1 reference), so")
  })

  it("adds nothing when every external reference is allowed", async () => {
    const client = await connect({ apps: true, extra: ["https://upload.wikimedia.org"] })
    const r = await display(client, {
      template: '<img src="https://upload.wikimedia.org/jupiter.png">',
      summary: "Jupiter.",
    })
    expect(r.text).toBe("Jupiter.")
  })

  it("returns a tool error the model can fix when the template fails", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, { template: "{% badtag %}" })
    expect(r.isError).toBe(true)
    expect(r.text).toMatch(/^template failed to render: /)
    expect(r.rendered).toBeUndefined()
  })

  it("rejects an oversized context", async () => {
    const client = await connect({ apps: true })
    const r = await display(client, {
      template: "x",
      context: { blob: "x".repeat(MAX_CONTEXT_BYTES) },
    })
    expect(r.isError).toBe(true)
    expect(r.text).toContain("context exceeds")
  })
})
