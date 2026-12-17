import { describe, expect, it } from "vitest"
import { extractMdFromIpynbCells } from "../utils/ipynb.js"

describe("extractMdFromIpynbCells", () => {
  it("extracts valid HTTP(S) links and filters invalid destinations", () => {
    const source = [
      "[Secure](https://example.com/path?q=1)",
      "[Insecure](http://example.org/)",
      "[{label}]({wp})",
      "[Template](https://example.com/{id})",
      "[Relative](../notebook.ipynb)",
      "[Malformed](https://)",
      "[Invalid host](https://[invalid])",
      "[Spaces](https://example.com/not a url)",
      "[Script](javascript:alert)",
      "![Image](data:image/png;base64,abc)",
    ].join("\n")

    const { content, links } = extractMdFromIpynbCells({}, [
      { cell_type: "markdown", source },
    ])

    expect(links).toEqual([
      { href: "https://example.com/path?q=1", label: "Secure" },
      { href: "http://example.org/", label: "Insecure" },
    ])
    expect(content).toContain("[&#123;label}](&#123;wp})")
  })

  it("does not extract template links from code cells", () => {
    const source = 'print(f"[{label}]({wp})")'
    const { content, links } = extractMdFromIpynbCells(
      { language: "python" },
      [{ cell_type: "code", source: [source] }],
    )

    expect(links).toEqual([])
    expect(content).toContain(source)
  })

  it("escapes left-pointing text arrows in markdown for MDX", () => {
    const { content } = extractMdFromIpynbCells({}, [
      { cell_type: "markdown", source: "Opposite directions <-- -->!" },
      { cell_type: "code", source: 'print("<--")' },
    ])

    expect(content).toContain("Opposite directions &lt;-- -->!")
    expect(content).toContain('print("<--")')
  })

  it("removes nested comments and escapes incomplete comment openers", () => {
    const { content } = extractMdFromIpynbCells({}, [
      {
        cell_type: "markdown",
        source:
          "Before <!-- ordinary --> middle <!<!-- inner -->-->hidden--> after <!<!-- inner -->--<tag>",
      },
      { cell_type: "code", source: 'print("<!-- untouched -->")' },
    ])

    expect(content).toContain("Before  middle  after &lt;!--<tag>")
    expect(content).toContain('print("<!-- untouched -->")')
  })

  it("escapes literal markdown braces without changing code or HTML", () => {
    const source = [
      '> Failed: 409 {“status”:409}',
      "Already escaped: \\{value}",
      "Inline code: `{value}`",
      "```python",
      'print({"value": 1})',
      "```",
      "- Nested code:",
      "  ```python",
      '  print({"nested": 1})',
      "  ```",
      "",
      "Another {value}",
      '<a href="{url}">Link</a>',
      "[Template](https://example.com/{id})",
    ].join("\n")

    const { content, links } = extractMdFromIpynbCells({}, [
      { cell_type: "markdown", source },
      { cell_type: "code", source: 'print({"value": 1})' },
    ])

    expect(content).toContain('> Failed: 409 &#123;“status”:409}')
    expect(content).toContain("Already escaped: \\{value}")
    expect(content).toContain("Inline code: `{value}`")
    expect(content).toContain('print({"value": 1})')
    expect(content).toContain('  print({"nested": 1})')
    expect(content).toContain("Another &#123;value}")
    expect(content).toContain('<a href="{url}">Link</a>')
    expect(links).toEqual([])
  })
})
