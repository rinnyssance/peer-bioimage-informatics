// A small, HTML-escaping renderer for the bundled research documents. Raw HTML
// and executable URL schemes are never accepted as rendered markup.
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const slug = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";

export function markdown(
  text,
  base,
  { prefix = "document", headingOffset = 0 } = {},
) {
  function url(href) {
    if (/^(?:https?):\/\//i.test(href)) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || /^[\/\\]/.test(href)) return null;
    return base + href;
  }
  function inline(input) {
    const tokens =
      /`([^`]+)`|(!?)\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|https?:\/\/[^\s<>]+/g;
    let output = "",
      position = 0,
      match;
    while ((match = tokens.exec(input))) {
      output += escape(input.slice(position, match.index));
      if (match[1] !== undefined)
        output += "<code>" + escape(match[1]) + "</code>";
      else if (match[3] !== undefined) {
        const href = match[4].trim();
        if (href.startsWith("#") && !match[2]) {
          const target = prefix + "-" + slug(href.slice(1));
          output += `<a href="#${escape(target)}" data-doc-anchor="${escape(target)}">${escape(match[3])}</a>`;
        } else {
          const safe = url(href);
          if (!safe) output += escape(match[3]);
          else if (match[2])
            output += `<img src="${escape(safe)}" alt="${escape(match[3])}" loading="lazy">`;
          else
            output += `<a href="${escape(safe)}" target="_blank" rel="noopener noreferrer">${escape(match[3])}</a>`;
        }
      } else if (match[5] !== undefined)
        output += "<strong>" + escape(match[5]) + "</strong>";
      else {
        const clean = match[0].replace(/[.,;]+$/, "");
        output +=
          `<a href="${escape(clean)}" target="_blank" rel="noopener noreferrer">${escape(clean)}</a>` +
          escape(match[0].slice(clean.length));
      }
      position = tokens.lastIndex;
    }
    return output + escape(input.slice(position));
  }
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const headings = new Map();
  let output = "",
    paragraph = [],
    list = null;
  const flushParagraph = () => {
    if (paragraph.length) {
      output += "<p>" + inline(paragraph.join(" ")) + "</p>";
      paragraph = [];
    }
  };
  const closeList = () => {
    if (list) {
      output += `</${list}>`;
      list = null;
    }
  };
  const block = () => {
    flushParagraph();
    closeList();
  };
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((value) => value.trim());
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line.trim()) {
      block();
      continue;
    }
    const fence = line.match(/^```\s*([\w-]*)\s*$/);
    if (fence) {
      block();
      const code = [];
      while (++index < lines.length && !/^```\s*$/.test(lines[index]))
        code.push(lines[index]);
      output +=
        "<pre><code" +
        (fence[1] ? ` class="language-${escape(fence[1])}"` : "") +
        ">" +
        escape(code.join("\n")) +
        "</code></pre>";
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      block();
      const key = slug(heading[2]),
        count = (headings.get(key) || 0) + 1;
      headings.set(key, count);
      const id = prefix + "-" + key + (count > 1 ? "-" + count : ""),
        level = Math.min(6, heading[1].length + headingOffset);
      output += `<h${level} id="${escape(id)}" tabindex="-1">${inline(heading[2])}</h${level}>`;
      continue;
    }
    if (
      line.includes("|") &&
      index + 1 < lines.length &&
      /^\s*\|?\s*:?-{3,}/.test(lines[index + 1]) &&
      cells(lines[index + 1]).every((value) => /^:?-{3,}:?$/.test(value))
    ) {
      block();
      const headers = cells(line);
      index++;
      output +=
        '<div class="table-scroll"><table><thead><tr>' +
        headers
          .map((value) => '<th scope="col">' + inline(value) + "</th>")
          .join("") +
        "</tr></thead><tbody>";
      while (
        index + 1 < lines.length &&
        lines[index + 1].includes("|") &&
        lines[index + 1].trim()
      ) {
        output +=
          "<tr>" +
          cells(lines[++index])
            .map((value) => "<td>" + inline(value) + "</td>")
            .join("") +
          "</tr>";
      }
      output += "</tbody></table></div>";
      continue;
    }
    const item = line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/);
    if (item) {
      flushParagraph();
      const kind = item[2] ? "ol" : "ul";
      if (list !== kind) {
        closeList();
        output += kind === "ol" ? `<ol start="${Number(item[2])}">` : "<ul>";
        list = kind;
      }
      output += "<li>" + inline(item[3]) + "</li>";
      continue;
    }
    closeList();
    paragraph.push(line.trim());
  }
  block();
  return output;
}
