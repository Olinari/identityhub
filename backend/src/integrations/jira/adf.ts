/** User text only ever goes in text nodes, so it can't become markup, a link or a mention in the ticket. */

interface AdfText {
  type: 'text';
  text: string;
  marks?: { type: 'strong' }[];
}
interface AdfHardBreak {
  type: 'hardBreak';
}
type AdfInline = AdfText | AdfHardBreak;

interface AdfParagraph {
  type: 'paragraph';
  content: AdfInline[];
}
interface AdfRule {
  type: 'rule';
}

export interface AdfDocument {
  type: 'doc';
  version: 1;
  content: (AdfParagraph | AdfRule)[];
}

function linesToInline(lines: string[]): AdfInline[] {
  const content: AdfInline[] = [];
  lines.forEach((line, index) => {
    if (index > 0) content.push({ type: 'hardBreak' });
    if (line.length > 0) content.push({ type: 'text', text: line });
  });
  return content;
}

/** Blank lines separate paragraphs; single newlines become line breaks. */
export function textToParagraphs(text: string): AdfParagraph[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => ({ type: 'paragraph' as const, content: linesToInline(block.split('\n')) }));
}

export function textToAdf(text: string): AdfDocument {
  return { type: 'doc', version: 1, content: textToParagraphs(text) };
}

export function findingDescriptionToAdf(facts: [label: string, value: string][], body: string): AdfDocument {
  const header: AdfInline[] = [];
  facts.forEach(([label, value], index) => {
    if (index > 0) header.push({ type: 'hardBreak' });
    header.push({ type: 'text', text: `${label}: `, marks: [{ type: 'strong' }] });
    header.push({ type: 'text', text: value });
  });
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: header }, { type: 'rule' }, ...textToParagraphs(body)],
  };
}
