import { renderMarkdown } from "./solution.mjs";
import { marked } from "marked";

const md = `# Hello, World!

## Sub Heading
## Sub Heading
## Sub Heading

Some **bold** and *italic* text with \`code\`.

[External link](https://example.com "A Title")
[Another external](http://example.com)
[Relative link](./page.html)
[Anchor](#section)
[Mailto](mailto:<email> "Email me")
<https://auto.example.com>

An ![image](https://example.com/img.png "alt title")

A [link with **bold** text](https://example.com/bold)
`;

const html = renderMarkdown(md);
console.log("=== solution output ===");
console.log(html);

console.log("\n=== plain marked output (no customizations) ===");
console.log(marked.parse(md));
