export const EXCERPT_LENGTH = 50;

const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });

function stripBlocks(markdown: string): string[] {
  const lines: string[] = [];
  let fence: string | null = null;
  for (const line of markdown.split(/\r\n|\r|\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence === null) {
      if (marker) fence = marker[0];
      else lines.push(line);
    } else if (marker && marker[0] === fence) {
      fence = null;
    }
  }
  return lines;
}

function cleanLine(line: string): string {
  if (/^\s*([-*_]\s*){3,}$/.test(line)) return "";
  if (/^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes("-")) return "";
  if (/^\s*:::/.test(line)) return "";
  return line
    .replace(/^\s{0,3}#{1,6}\s+/, "")
    .replace(/^\s*(>\s?)+/, "")
    .replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?[A-Za-z][^>]*>|<!--[\s\S]*?-->/g, "")
    .replace(/`+/g, "")
    .replace(/\*+|__|~~/g, "")
    .replace(/\|/g, " ");
}

// 本文のMarkdownから、一覧に表示する平文の冒頭を作る。
// コードブロックは内容ごと除き、改行と連続する空白は1つの空白にする。
export function createExcerpt(
  content: string | null | undefined,
  length = EXCERPT_LENGTH,
): string {
  if (!content) return "";
  const text = stripBlocks(content)
    .map(cleanLine)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const graphemes: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (graphemes.length === length) return graphemes.join("") + "…";
    graphemes.push(segment);
  }
  return text;
}
