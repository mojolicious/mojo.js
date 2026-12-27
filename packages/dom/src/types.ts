import type {CDATANode} from './nodes/cdata.ts';
import type {CommentNode} from './nodes/comment.ts';
import type {DoctypeNode} from './nodes/doctype.ts';
import type {DocumentNode} from './nodes/document.ts';
import type {ElementNode} from './nodes/element.ts';
import type {FragmentNode} from './nodes/fragment.ts';
import type {PINode} from './nodes/pi.ts';
import type {TextNode} from './nodes/text.ts';

/**
 * Nodes that can be a child of another node.
 */
export type Child = CommentNode | CDATANode | DoctypeNode | ElementNode | FragmentNode | PINode | TextNode;
/**
 * Nodes that can have children.
 */
export type Parent = DocumentNode | ElementNode | FragmentNode;

/**
 * Interface for alternative HTML/XML parsers, to be used with the `parser` option of `DOM`.
 */
export interface DOMParser {
  /**
   * Parse document.
   */
  parse(text: string, xml: boolean): Parent;
  /**
   * Parse fragment.
   */
  parseFragment(text: string, xml: boolean): Parent;
}
