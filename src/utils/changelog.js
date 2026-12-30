// Reads CHANGELOG.md: "## 2.1.0 - 2026-12-29" starts a version, with "**Heading**" lines, "- item" lines, paragraphs and
// code blocks between ``` lines.
export const parseChangelog = (markdown) => {
  const versions = [];
  let code = null;
  markdown.split(/\r?\n/).forEach((line) => {
    if (line.startsWith('```')) {
      if (code) versions.at(-1)?.blocks.push({ type: 'code', text: code.join('\n') });
      code = code ? null : [];
      return;
    }
    if (code) {
      code.push(line);
      return;
    }
    const title = /^## (\d+\.\d+\.\d+)(?: - (.+))?$/.exec(line);
    if (title) {
      versions.push({ version: title[1], date: title[2] ?? '', blocks: [] });
      return;
    }
    const blocks = versions.at(-1)?.blocks;
    if (!blocks || line.trim() === '') return;
    const heading = /^\*\*(.+)\*\*$/.exec(line);
    if (heading) blocks.push({ type: 'heading', text: heading[1] });
    else if (line.startsWith('- ')) {
      if (blocks.at(-1)?.type !== 'list') blocks.push({ type: 'list', items: [] });
      blocks.at(-1).items.push(line.slice(2));
    } else blocks.push({ type: 'text', text: line });
  });
  return versions;
};

// Splits a line into plain text, `code`, *emphasis*, **strong** and [links](url)
export const parseInline = (text) =>
  text
    .split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/)
    .filter(Boolean)
    .map((part) => {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (link) return { type: 'link', text: link[1].replaceAll('`', ''), url: link[2] };
      if (/^`.+`$/.test(part)) return { type: 'code', text: part.slice(1, -1) };
      if (/^\*\*.+\*\*$/.test(part)) return { type: 'strong', text: part.slice(2, -2) };
      if (/^\*.+\*$/.test(part)) return { type: 'em', text: part.slice(1, -1) };
      return { type: 'text', text: part };
    });

// Positive if a is newer than b
export const compareVersions = (a, b) => {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number));
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
};
