import type {SSEEvent} from './types.ts';

const SPLIT_RE = /\r\n?|\n/;
const END_RE = /(?:\n[\r\n]|\r(?:\r|\n[\r\n]))[\r\n]*/g;

/**
 * Build Server-Sent Event. Note that this function is EXPERIMENTAL and might change without warning!
 * @example
 * // "event: greeting\r\ndata: Hello\r\nid: 23\r\n\r\n"
 * buildEvent({id: 23, type: 'greeting', text: 'Hello'}).toString();
 */
export function buildEvent(event: SSEEvent): Buffer {
  if (/[\r\n]/.test(`${event.type ?? ''}${event.id ?? ''}`) === true) {
    throw new Error('Invalid characters in server-sent event');
  }

  const data = splitLines(event.text);
  const comment = splitLines(event.comment);

  const parts: string[] = [];
  if (comment.length > 0) {
    for (const line of comment) parts.push(`: ${line}`);
  } else {
    if (event.type !== undefined) parts.push(`event: ${event.type}`);
    for (const line of data) parts.push(`data: ${line}`);
    if (event.id !== undefined && event.id !== null) parts.push(`id: ${event.id}`);
  }

  return Buffer.from([...parts, '', ''].join('\r\n'));
}

/**
 * Parse Server-Sent Event, returns the event (or `null` if no complete event was found) and the remaining buffer.
 * Everything before the optional offset has already been searched. Note that this function is EXPERIMENTAL and might
 * change without warning!
 * @example
 * // {"id":"23","type":"greeting","text":"Hello"}
 * const [event, rest] = parseEvent('event: greeting\ndata: Hello\nid: 23\n\ndata: incomplete');
 * event;
 */
export function parseEvent(buffer: string, offset = 0): [SSEEvent | null, string] {
  let start = 0;
  END_RE.lastIndex = Math.max(offset, 0);
  for (let match = END_RE.exec(buffer); match !== null; match = END_RE.exec(buffer)) {
    const lines = buffer.slice(start, match.index);
    start = END_RE.lastIndex;

    const event: SSEEvent = {id: null, type: 'message', text: ''};
    const data: string[] = [];
    for (const line of lines.split(SPLIT_RE)) {
      let field: RegExpMatchArray | null;
      if ((field = line.match(/^event(?:: ?(.+)?)?$/s)) !== null) {
        event.type = field[1] ?? 'message';
      } else if ((field = line.match(/^data(?:: ?(.*))?$/s)) !== null) {
        data.push(field[1] ?? '');
      } else if ((field = line.match(/^id(?:: ?(.*))?$/s)) !== null) {
        event.id = field[1] ?? null;
      }
    }

    // Skip comments and events without data
    if (data.length === 0) continue;
    event.text = data.join('\n');
    return [event, buffer.slice(start)];
  }

  return [null, buffer.slice(start)];
}

// Split like Perl, without trailing empty lines
function splitLines(value: string | undefined): string[] {
  if (value === undefined) return [];
  const lines = value.split(SPLIT_RE);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}
