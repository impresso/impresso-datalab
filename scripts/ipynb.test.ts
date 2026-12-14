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
    expect(content).toContain("[{label}]({wp})")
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
})
