import type {Parent} from './types.ts';
import {
  BLOCK,
  CLOSE,
  EMPTY,
  END,
  INTEGRATION,
  NAME_START_CHAR,
  NAME_CHAR,
  NO_MORE_CONTENT,
  PHRASING,
  RAW,
  RCDATA,
  SCOPE
} from './constants.ts';
import {CDATANode} from './nodes/cdata.ts';
import {CommentNode} from './nodes/comment.ts';
import {DoctypeNode} from './nodes/doctype.ts';
import {ElementNode} from './nodes/element.ts';
import {FragmentNode} from './nodes/fragment.ts';
import {PINode} from './nodes/pi.ts';
import {TextNode} from './nodes/text.ts';
import {SafeString, escapeRegExp, htmlAttrUnescape, htmlUnescape, stickyMatch} from '@mojojs/util';

const NAME_RE = new RegExp(`[${NAME_START_CHAR}][${NAME_CHAR}]*`, 'u');

const TEXT_RE = new RegExp(`([^<]+)`, 'ys');
const DOCTYPE_RE = new RegExp(
  `<!DOCTYPE\\s*(\\w+(?:(?:\\s+\\w+)?(?:\\s+(?:"[^"]*"|'[^']*'))+)?(?:\\s+\\[(?:[^<\\]]|<(?!!DOCTYPE)|\\](?!\\s*>))*\\])?\\s*)>`,
  'ysi'
);
const COMMENT_RE = new RegExp(`<!--(.*?)(?:--!?|(?<=<!--)-?(?=>))>`, 'ys');
const CDATA_RE = new RegExp(`<!\\[CDATA\\[(.*?)\\]\\]>`, 'ysi');
const PI_RE = new RegExp(`<\\?(.*?)\\?>`, 'ys');

// DOCTYPE, CDATA (outside of foreign content) and processing instructions end at the first ">" in HTML
const HTML_DOCTYPE_RE = new RegExp(`<!DOCTYPE([^>]*)>`, 'yi');
const HTML_CDATA_RE = new RegExp(`<!\\[CDATA\\[([^>]*?)(?:\\]\\])?>`, 'yi');
const HTML_PI_RE = new RegExp(`<\\?([^>]*?)\\??>`, 'y');

const TAG_ATTR_RE = new RegExp(
  `\\s*(${NAME_RE.source})(?:\\s*=\\s*(?:(?:"([^"]*)")|(?:'([^']*)')|([^>\\s]*)))?`,
  'ysu'
);
const TAG_END_RE = new RegExp(`\\s*(?:(/)\\s*)?>`, 'ys');
const TAG_START_RE = new RegExp(`<(?:(\\/)\\s*)?(${NAME_RE.source})`, 'ysu');
const RUNAWAY_RE = new RegExp(`<`, 'y');

// Deeper elements are added as siblings (like in browsers), so deeply nested markup cannot make parsing quadratic
const MAX_DEPTH = 512;

const SCRIPT_NO_LT_RE = new RegExp(`[^<]*`, 'ys');
const SCRIPT_NO_LT_OR_DASH_RE = new RegExp(`[^<\\-]*`, 'ys');
const SCRIPT_CLOSE_RE = new RegExp(`</script(?=[\\s/>])[^>]*>?`, 'ysi');
const SCRIPT_NESTED_CLOSE_RE = new RegExp(`</script(?=[\\s/>])`, 'ysi');
const SCRIPT_COMMENT_START_RE = new RegExp(`<!--`, 'ys');
const SCRIPT_COMMENT_END_RE = new RegExp(`-->`, 'ys');
const SCRIPT_OPEN_RE = new RegExp(`<script(?=[\\s/>])`, 'ysi');

// Once a construct has no end, there is none after any later start either
function unclosedMatch(
  sticky: {offset: number; value: string},
  re: RegExp,
  start: string,
  unclosed: Set<RegExp | string>
): RegExpMatchArray | null {
  const {offset, value} = sticky;
  if (value.slice(offset, offset + start.length).toUpperCase() !== start || unclosed.has(re) === true) return null;
  const match = stickyMatch(sticky, re);

  // DOCTYPE can fail for other reasons in XML
  if (match === null && re !== DOCTYPE_RE) unclosed.add(re);
  return match;
}

function scriptContent(sticky: {offset: number; value: string}): {content: string; foundEnd: boolean} {
  const start = sticky.offset;
  const length = sticky.value.length;
  let state: 0 | 1 | 2 = 0;

  while (length > sticky.offset) {
    stickyMatch(sticky, state === 0 ? SCRIPT_NO_LT_RE : SCRIPT_NO_LT_OR_DASH_RE);
    const pos = sticky.offset;
    if (pos >= length) break;

    // "</script>"
    if (state !== 2 && stickyMatch(sticky, SCRIPT_CLOSE_RE) !== null) {
      return {content: sticky.value.slice(start, pos), foundEnd: true};
    }

    // "</script" (end of nested script)
    if (state === 2 && stickyMatch(sticky, SCRIPT_NESTED_CLOSE_RE) !== null) {
      state = 1;
      continue;
    }

    // "<!--" (only outside HTML comment)
    if (state === 0) {
      if (stickyMatch(sticky, SCRIPT_COMMENT_START_RE) !== null) state = 1;
      else sticky.offset = pos + 1;
      continue;
    }

    // "-->" (only inside HTML comment)
    if (stickyMatch(sticky, SCRIPT_COMMENT_END_RE) !== null) {
      state = 0;
      continue;
    }

    // "<script>" (only inside HTML comment)
    if (state === 1 && stickyMatch(sticky, SCRIPT_OPEN_RE) !== null) {
      state = 2;
      continue;
    }

    sticky.offset = pos + 1;
  }

  return {content: sticky.value.slice(start), foundEnd: false};
}

export class Parser {
  parse(text: string, xml: boolean): FragmentNode {
    return this.parseFragment(text, xml);
  }

  parseFragment(text: string, xml: boolean): FragmentNode {
    const doc = new FragmentNode();
    let current: Parent = doc;

    // Constructs without end are remembered, so they cannot make parsing quadratic
    const unclosed = new Set<RegExp | string>();
    const depth = new WeakMap<Parent, number>();

    // Attributes of incomplete tags are only parsed once for all the "<" characters in them
    let incomplete = 0;
    const tried = new Set<number>();

    const sticky = {offset: 0, value: text};
    const textLength = text.length;
    while (textLength > sticky.offset) {
      const before = sticky.offset;

      // Text
      const textMatch = stickyMatch(sticky, TEXT_RE);
      if (textMatch !== null) {
        current.insertText(htmlUnescape(textMatch[1]));
        continue;
      }

      // DOCTYPE
      const doctypeMatch = unclosedMatch(sticky, xml === true ? DOCTYPE_RE : HTML_DOCTYPE_RE, '<!DOCTYPE', unclosed);
      if (doctypeMatch !== null) {
        current.appendChild(new DoctypeNode(doctypeMatch[1].trimStart(), '', ''));
        continue;
      }

      // Comment
      const commentMatch = unclosedMatch(sticky, COMMENT_RE, '<!--', unclosed);
      if (commentMatch !== null) {
        current.appendChild(new CommentNode(commentMatch[1]));
        continue;
      }

      // CDATA
      const cdataRegex = xml === true || this._foreign(current) === true ? CDATA_RE : HTML_CDATA_RE;
      const cdataMatch = unclosedMatch(sticky, cdataRegex, '<![CDATA[', unclosed);
      if (cdataMatch !== null) {
        current.appendChild(new CDATANode(cdataMatch[1]));
        continue;
      }

      // Processing instruction
      const piMatch = unclosedMatch(sticky, xml === true ? PI_RE : HTML_PI_RE, '<?', unclosed);
      if (piMatch !== null) {
        current.appendChild(new PINode(piMatch[1]));
        continue;
      }

      // Tag
      const startMatch = stickyMatch(sticky, TAG_START_RE);
      if (startMatch !== null) {
        let tag = xml === true ? startMatch[2] : startMatch[2].toLowerCase();

        // Attributes
        const attrs: Record<string, string> = {};
        const retry = before < incomplete;
        while (textLength > sticky.offset) {
          if (retry === true) {
            if (tried.has(sticky.offset) === true) break;
            tried.add(sticky.offset);
          }
          const attrMatch = stickyMatch(sticky, TAG_ATTR_RE);
          if (attrMatch === null) break;
          const name = xml === true ? attrMatch[1] : attrMatch[1].toLowerCase();
          attrs[name] = htmlAttrUnescape(attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '');
        }

        let close = false;
        const endMatch = stickyMatch(sticky, TAG_END_RE);
        if (endMatch !== null) {
          if (endMatch[1] !== undefined) close = true;

          // Start
          if (startMatch[1] === undefined) {
            // "image" is an alias for "img"
            if (xml === false && tag === 'image') tag = 'img';

            // Elements nested too deeply become siblings
            if ((depth.get(current) ?? 0) >= MAX_DEPTH && current.parentNode !== null) current = current.parentNode;
            current = this._start(current, xml, tag, attrs);
            if (current.parentNode !== null) depth.set(current, (depth.get(current.parentNode) ?? 0) + 1);

            // Element without end tag (self-closing)
            const isSelfClosing =
              (xml !== true && EMPTY.has(tag) === true) ||
              ((xml === true || BLOCK.has(tag) === false) && close === true);
            if (isSelfClosing === true) current = this._end(current, xml, tag);

            // Raw text elements (not in foreign content)
            if (xml === true || (RAW.has(tag) === false && RCDATA.has(tag) === false)) continue;
            if (this._foreign(current.parentNode) === true) continue;

            // "script" (allows nested tags inside HTML comments)
            if (tag === 'script') {
              const {content, foundEnd} = scriptContent(sticky);
              if (content.length > 0) current.appendChild(new TextNode(new SafeString(content)));
              if (foundEnd === true) current = this._end(current, xml, tag);
              continue;
            }

            if (unclosed.has(tag) === true) continue;
            const rawMatch = stickyMatch(sticky, new RegExp(`(.*?)</${escapeRegExp(tag)}(?=[\\s/>])[^>]*>?`, 'ysi'));
            if (rawMatch === null) {
              unclosed.add(tag);
              continue;
            }
            const text = RCDATA.has(tag) === true ? htmlUnescape(rawMatch[1]) : new SafeString(rawMatch[1]);
            current.appendChild(new TextNode(text));
            current = this._end(current, xml, tag);
          }

          // End
          else {
            // No more content
            if (xml !== true && NO_MORE_CONTENT[tag] !== undefined) {
              for (const noMoreContent of NO_MORE_CONTENT[tag]) {
                current = this._end(current, xml, noMoreContent);
              }
            }

            current = this._end(current, xml, tag);
          }

          continue;
        }

        // No full tag (reset offset)
        else {
          incomplete = Math.max(incomplete, sticky.offset);
          sticky.offset = before;
        }
      }

      // Runaway "<"
      const runawayMatch = stickyMatch(sticky, RUNAWAY_RE);
      if (runawayMatch !== null) {
        current.insertText('<');
        continue;
      }

      break;
    }

    return doc;
  }

  _foreign(node: Parent | null): boolean {
    // Search stack for SVG and MathML elements, but stop at HTML integration points
    while (node !== null && node.nodeType === '#element') {
      const tag = node.tagName;
      if (SCOPE.has(tag) === true) return true;
      if (INTEGRATION.has(tag) === true) return false;
      if (
        tag === 'annotation-xml' &&
        /^(?:text\/html|application\/xhtml\+xml)$/i.test(node.attributes.encoding ?? '')
      ) {
        return false;
      }
      node = node.parentNode;
    }

    return false;
  }

  _end(current: Parent, xml: boolean, tag: string): Parent {
    let node: Parent | null = current;
    while (node !== null) {
      const parent: Parent | null = node.parentNode;
      if (parent === null) break;

      if (node.nodeType === '#element') {
        const tagName = node.tagName;

        // Don’t traverse a container tag
        if (SCOPE.has(tagName) === true && tagName !== tag) break;

        // Right tag
        if (tagName === tag) {
          // "template"
          if (xml === false && tag === 'template') {
            const fragment = new FragmentNode();
            node.content = fragment;
            const children = node.childNodes;
            node.childNodes = [];
            for (const child of children) fragment.appendChild(child);
          }

          return parent;
        }

        // Phrasing content can only cross phrasing content
        if (xml === false && PHRASING.has(tag) === true && PHRASING.has(tagName) === false) break;
      }

      node = parent;
    }

    return current;
  }

  _start(current: Parent, xml: boolean, tag: string, attrs: Record<string, string>): Parent {
    // Autoclose optional HTML elements
    if (xml === false && current.nodeType === '#element') {
      if (END[tag] !== undefined) {
        current = this._end(current, xml, END[tag]);
      }

      // Close allowed parent elements in scope
      else if (CLOSE[tag] !== undefined) {
        const {allowed, scope} = CLOSE[tag];

        let parent: ElementNode = current;
        while (scope.has(parent.tagName) === false) {
          if (allowed.has(parent.tagName) === true) current = this._end(current, xml, parent.tagName);
          if (parent.parentNode === null || parent.parentNode.nodeType !== '#element') break;
          parent = parent.parentNode;
        }
      }
    }

    // New tag
    const node = new ElementNode(tag, '', attrs);
    current.appendChild(node);
    return node;
  }
}
