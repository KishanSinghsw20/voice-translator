const MAX_LENGTH = 300;

/** Splits long speech at the ends of sentences, so each caption stays readable. */
export function splitText(text: string, max = MAX_LENGTH): string[] {
  if (text.length <= max) return [text];
  const pieces: string[] = [];
  let current = '';
  for (const part of text.match(/[^.?!।]+[.?!।]*\s*|[.?!।]+\s*/g) ?? [text]) {
    if (current && current.length + part.length > max) {
      pieces.push(current.trim());
      current = '';
    }
    current += part;
  }
  if (current.trim()) pieces.push(current.trim());
  return pieces;
}

/** For comparing what was heard with what the app itself just said. */
export const plain = (text: string) => text.toLowerCase().replace(/[\s\p{P}]+/gu, '');
