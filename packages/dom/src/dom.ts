/*!
 * dom.js
 * Copyright (C) 2021-2022 Sebastian Riedel
 * MIT Licensed
 */
import type {Child, DOMParser, Parent} from './types.ts';
import {CODE} from './constants.ts';
import {Selector} from './css.ts';
import {CDATANode} from './nodes/cdata.ts';
import {CommentNode} from './nodes/comment.ts';
import {DoctypeNode} from './nodes/doctype.ts';
import {DocumentNode} from './nodes/document.ts';
import {ElementNode} from './nodes/element.ts';
import {FragmentNode} from './nodes/fragment.ts';
import {PINode} from './nodes/pi.ts';
import {TextNode} from './nodes/text.ts';
import {Parser} from './parser.ts';
import {SafeString} from '@mojojs/util';

export * from '@mojojs/util';
export {CDATANode, CommentNode, DoctypeNode, DocumentNode, ElementNode, FragmentNode, PINode, TextNode};

type FormValue = string | string[] | null | FormValue[];

/**
 * HTML/XML DOM API class.
 * @example
 * // Find elements with CSS selectors
 * const dom = new DOM('<div><p id="a">Test</p><p id="b">123</p></div>');
 * console.log(dom.at('#b').text());
 * for (const el of dom.find('p[id]')) {
 *   console.log(`${el.attr.id}: ${el.text()}`);
 * }
 */
export default class DOM {
  /**
   * Current node in the DOM tree.
   */
  currentNode: Parent;
  _xml: boolean;

  /**
   * Parse HTML document, or HTML fragment and XML with the `fragment` and `xml` options.
   * @example
   * // HTML document
   * const dom = new DOM('<!DOCTYPE html><p>Hello World!</p>');
   *
   * // HTML fragment
   * const dom = new DOM('<p>Hello World!</p>', {fragment: true});
   *
   * // XML
   * const dom = new DOM('<foo><bar>Hello World!</bar></foo>', {xml: true});
   */
  constructor(input: string | Parent, options: {fragment?: boolean; parser?: DOMParser; xml?: boolean} = {}) {
    const xml = (this._xml = options.xml ?? false);

    // Parse
    if (typeof input === 'string') {
      const parser = options.parser ?? new Parser();
      if (options.fragment === true) {
        this.currentNode = parser.parseFragment(input, xml);
      } else {
        this.currentNode = parser.parse(input, xml);
      }
    }

    // Node
    else {
      this.currentNode = input;
    }
  }

  /**
   * Find all ancestor elements of this element, optionally only those matching the CSS selector.
   * @example
   * // ["p","div"]
   * const dom = new DOM('<div><p><b>Test</b></p></div>', {fragment: true});
   * dom.at('b').ancestors().map(el => el.tag);
   */
  ancestors(selector?: string): DOM[] {
    return this._filter(selector, this.currentNode.ancestors());
  }

  /**
   * Append HTML/XML fragment to this element.
   * @example
   * // "<div><h1>Test</h1><h2>123</h2></div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').append('<h2>123</h2>');
   * dom.toString();
   */
  append(content: string | DOM): this {
    return this._addSibling(this._ensureNode(content), false);
  }

  /**
   * Append HTML/XML fragment to this element's content.
   * @example
   * // "<div><h1>Test<i>123</i></h1></div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').appendContent('<i>123</i>');
   * dom.toString();
   */
  appendContent(content: string | DOM): this {
    return this._addChild(content, false);
  }

  /**
   * Find first descendant element of this element matching the CSS selector, or `null` if there is none. An object can
   * be used to declare XML namespace aliases.
   * @example
   * // "Test"
   * const dom = new DOM('<div><p id="a">Test</p></div>');
   * dom.at('div > #a').text();
   *
   * // "<rect />"
   * const dom = new DOM('<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>', {xml: true});
   * dom.at('svg|rect', {svg: 'http://www.w3.org/2000/svg'}).toString();
   */
  at(selector: string, namespaces?: Record<string, string>): DOM | null {
    const first = new Selector(selector, namespaces).first(this.currentNode);
    return first === null ? null : this._newDOM(first);
  }

  /**
   * This element's attributes.
   * @example
   * // "a"
   * const dom = new DOM('<p id="a">Test</p>', {fragment: true});
   * dom.at('p').attr.id;
   *
   * // "<p class="foo">Test</p>"
   * const dom = new DOM('<p id="a">Test</p>', {fragment: true});
   * const {attr} = dom.at('p');
   * attr.class = 'foo';
   * delete attr.id;
   * dom.toString();
   */
  get attr(): Record<string, string> {
    const current = this.currentNode;
    return current.nodeType === '#element' ? current.attributes : {};
  }

  /**
   * Find all child elements of this element, optionally only those matching the CSS selector.
   * @example
   * // ["h1","p"]
   * const dom = new DOM('<div><h1>Test</h1><p>123</p></div>', {fragment: true});
   * dom.at('div').children().map(el => el.tag);
   */
  children(selector?: string): DOM[] {
    return this._filter(
      selector,
      this.currentNode.childNodes.filter(node => node.nodeType === '#element')
    );
  }

  /**
   * This element's rendered content.
   * @example
   * // "<b>Test</b>"
   * const dom = new DOM('<div><b>Test</b></div>', {fragment: true});
   * dom.at('div').content();
   */
  content(): string {
    return this.currentNode.childNodes.map(node => node.toString({xml: this._xml})).join('');
  }

  /**
   * Find all descendant elements of this element matching the CSS selector. An object can be used to declare XML
   * namespace aliases.
   * @example
   * // ["Test","123"]
   * const dom = new DOM('<div><p>Test</p><p>123</p></div>');
   * dom.find('div > p').map(el => el.text());
   *
   * // Extract information from multiple elements
   * const links = dom.find('a[href]').map(el => el.attr.href);
   */
  find(selector: string, namespaces?: Record<string, string>): DOM[] {
    return new Selector(selector, namespaces).all(this.currentNode).map(node => this._newDOM(node));
  }

  /**
   * Find all sibling elements after this element, optionally only those matching the CSS selector.
   * @example
   * // ["p","i"]
   * const dom = new DOM('<b>A</b><p>B</p><i>C</i>', {fragment: true});
   * dom.at('b').following().map(el => el.tag);
   */
  following(selector?: string): DOM[] {
    return this._filter(selector, this.currentNode.siblings().following);
  }

  /**
   * Find this element's namespace, or `null` if there is none.
   * @example
   * // "http://www.w3.org/2000/svg"
   * const dom = new DOM('<svg xmlns="http://www.w3.org/2000/svg"><circle /></svg>', {xml: true});
   * dom.at('circle').namespace();
   */
  namespace(): string | null {
    const current = this.currentNode;
    if (current.nodeType !== '#element') return null;

    // Extract namespace prefix and search parents
    const nsMatch = current.tagName.match(/^(.*?):/);
    const namespace = nsMatch?.[1] ?? null;
    for (const node of [current, ...current.ancestors()]) {
      const attrs = node.attributes;

      // Namespace for prefix
      if (namespace !== null) {
        const value = attrs[`xmlns:${namespace}`];
        if (value !== undefined) return value;
      }

      // Namespace attribute
      else if (attrs.xmlns !== undefined) {
        return attrs.xmlns;
      }
    }

    return null;
  }

  /**
   * Check if this element matches the CSS selector. An object can be used to declare XML namespace aliases.
   * @example
   * // true
   * const dom = new DOM('<p class="a">A</p>', {fragment: true});
   * dom.at('p').matches('.a');
   *
   * // false
   * const dom = new DOM('<p class="a">A</p>', {fragment: true});
   * dom.at('p').matches('.b');
   */
  matches(selector: string, namespaces?: Record<string, string>): boolean {
    const current = this.currentNode;
    if (current.nodeType !== '#element') return false;
    return new Selector(selector, namespaces).matches(current);
  }

  /**
   * Next sibling element, or `null` if there is none.
   * @example
   * // "<h2>123</h2>"
   * const dom = new DOM('<div><h1>Test</h1><h2>123</h2></div>', {fragment: true});
   * dom.at('h1').next().toString();
   */
  next(): DOM | null {
    return this._sibling(1);
  }

  /**
   * Create a new `DOM` object with one tag. Attributes and content are escaped automatically, but content can be marked
   * as safe with `SafeString` objects.
   * @example
   * // "<br>"
   * DOM.newTag('br').toString();
   *
   * // "<div id="foo" hidden>safe &amp; secure</div>"
   * DOM.newTag('div', {id: 'foo', hidden: true}, 'safe & secure').toString();
   *
   * // "<div data-foo="bar">test</div>"
   * DOM.newTag('div', {data: {foo: 'bar'}}, 'test').toString();
   */
  static newTag(
    name: string,
    attrs: Record<string, string | number | boolean | SafeString | Record<string, string>> | string | SafeString = {},
    content: string | SafeString = ''
  ): DOM {
    if (typeof attrs === 'string' || attrs instanceof SafeString) [content, attrs] = [attrs, {}];

    const processedAttrs: Record<string, string> = {};
    for (const [name, value] of Object.entries(attrs)) {
      if (typeof value === 'boolean') {
        if (value === true) processedAttrs[name] = '';
      } else if (typeof value === 'number' || value instanceof SafeString) {
        processedAttrs[name] = value.toString();
      } else if (typeof value !== 'string') {
        if (name !== 'data') continue;
        Object.entries(value).forEach(([name, value]) => (processedAttrs[`data-${name}`] = value));
      } else {
        processedAttrs[name] = value;
      }
    }

    const fragment = new FragmentNode();
    const el = new ElementNode(name, '', processedAttrs);
    fragment.appendChild(el);
    el.appendChild(new TextNode(content));

    return new DOM(fragment);
  }

  /**
   * Parent of this element, or `null` if there is none.
   * @example
   * // "<b><i>Test</i></b>"
   * const dom = new DOM('<p><b><i>Test</i></b></p>', {fragment: true});
   * dom.at('i').parent().toString();
   */
  parent(): DOM | null {
    const parent = this.currentNode.parentNode;
    return parent === null ? null : this._newDOM(parent);
  }

  /**
   * Find all sibling elements before this element, optionally only those matching the CSS selector.
   * @example
   * // ["b","p"]
   * const dom = new DOM('<b>A</b><p>B</p><i>C</i>', {fragment: true});
   * dom.at('i').preceding().map(el => el.tag);
   */
  preceding(selector?: string): DOM[] {
    return this._filter(selector, this.currentNode.siblings().preceding);
  }

  /**
   * Prepend HTML/XML fragment to this element.
   * @example
   * // "<div><h1>Test</h1><h2>123</h2></div>"
   * const dom = new DOM('<div><h2>123</h2></div>', {fragment: true});
   * dom.at('h2').prepend('<h1>Test</h1>');
   * dom.toString();
   */
  prepend(content: string | DOM): this {
    return this._addSibling(this._ensureNode(content), true);
  }

  /**
   * Prepend HTML/XML fragment to this element's content.
   * @example
   * // "<div><h2>Test<i>123</i></h2></div>"
   * const dom = new DOM('<div><h2><i>123</i></h2></div>', {fragment: true});
   * dom.at('h2').prependContent('Test');
   * dom.toString();
   */
  prependContent(content: string | DOM): this {
    return this._addChild(content, true);
  }

  /**
   * Previous sibling element, or `null` if there is none.
   * @example
   * // "<h1>Test</h1>"
   * const dom = new DOM('<div><h1>Test</h1><h2>123</h2></div>', {fragment: true});
   * dom.at('h2').previous().toString();
   */
  previous(): DOM | null {
    return this._sibling(-1);
  }

  /**
   * Remove this element and its children.
   * @example
   * // "<div></div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').remove();
   * dom.toString();
   */
  remove(): void {
    this.currentNode.detach();
  }

  /**
   * Replace this element with HTML/XML fragment.
   * @example
   * // "<div><h2>123</h2></div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').replace('<h2>123</h2>');
   * dom.toString();
   */
  replace(content: string | DOM): void {
    this.prepend(content).remove();
  }

  /**
   * Replace this element's content with HTML/XML fragment.
   * @example
   * // "<div><h1>123</h1></div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').replaceContent('123');
   * dom.toString();
   */
  replaceContent(content: string | DOM): void {
    // The content can be this element or one of its ancestors, so it has to be copied first
    const nodes = this._extractNodes(this._ensureNode(content));
    const current = this.currentNode;
    for (const node of current.childNodes) node.parentNode = null;
    current.childNodes = [];
    nodes.forEach(node => current.appendChild(node));
  }

  /**
   * Root node of the document or fragment this element belongs to.
   * @example
   * // "<p><b>Test</b></p>"
   * const dom = new DOM('<p><b>Test</b></p>', {fragment: true});
   * dom.at('b').root().toString();
   */
  root(): DOM | null {
    const root = this.currentNode.root();
    const type = root.nodeType;
    return type === '#document' || type === '#fragment' ? this._newDOM(root) : null;
  }

  /**
   * Get a unique CSS selector for this element, or `null` if this is not an element.
   * @example
   * // "ul:nth-child(1) > li:nth-child(2)"
   * const dom = new DOM('<ul><li>Test</li><li>123</li></ul>', {fragment: true});
   * dom.find('li')[1].selector();
   */
  selector(): string | null {
    const current = this.currentNode;
    if (current.nodeType !== '#element') return null;

    const selector: string[] = [];
    for (const node of [current, ...current.ancestors()]) {
      selector.push(node.tagName + ':nth-child(' + (node.siblings().preceding.length + 1) + ')');
    }
    return selector.reverse().join(' > ');
  }

  /**
   * Remove this element while preserving its content.
   * @example
   * // "<div>Test</div>"
   * const dom = new DOM('<div><h1>Test</h1></div>', {fragment: true});
   * dom.at('h1').strip();
   * dom.toString();
   */
  strip(): void {
    const current = this.currentNode;
    const parent = current.parentNode;
    if (parent === null) return;

    const nodes = current.childNodes.map(node => unraw(node, parent));
    current.childNodes = [];
    parent._insertNodes(nodes, current as Child, 0);
    current.detach();
  }

  /**
   * This element's tag name, or an empty string if this is not an element.
   * @example
   * // ["h1","p"]
   * const dom = new DOM('<h1>Test</h1><p>123</p>', {fragment: true});
   * dom.children().map(el => el.tag);
   *
   * // "<h2>Test</h2>"
   * const dom = new DOM('<h1>Test</h1>', {fragment: true});
   * dom.at('h1').tag = 'h2';
   * dom.toString();
   */
  get tag(): string {
    const current = this.currentNode;
    if (current.nodeType !== '#element') return '';
    return current.tagName;
  }

  set tag(name: string) {
    const current = this.currentNode;
    if (current.nodeType !== '#element') return;
    current.tagName = name;
  }

  /**
   * Extract text content from this element only, or with the `recursive` option from all descendant elements too.
   * Recursive extraction excludes `<script>` and `<style>` elements in HTML documents.
   * @example
   * // "foobaz"
   * const dom = new DOM('<div>foo<p>bar</p>baz</div>', {fragment: true});
   * dom.at('div').text();
   *
   * // "foobarbaz"
   * const dom = new DOM('<div>foo<p>bar</p>baz</div>', {fragment: true});
   * dom.at('div').text({recursive: true});
   */
  text(options = {recursive: false}): string {
    const recursive = options.recursive;

    const current = this.currentNode;
    const type = current.nodeType;
    if (type !== '#element' && type !== '#fragment' && type !== '#document') return '';

    // Stack in reverse document order, because shift/unshift on large arrays would be quadratic
    const stack = [...current.childNodes].reverse();
    const buffer: string[] = [];
    let node;
    while ((node = stack.pop()) !== undefined) {
      const type = node.nodeType;

      // Text
      if (type === '#text' || type === '#cdata') {
        buffer.push(node.value.toString());
      }

      // Element
      else if (recursive === true && type === '#element') {
        if (this._xml === false && CODE.has(node.tagName) === true) continue;
        const children = node.childNodes;
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
      }
    }

    return buffer.join('');
  }

  /**
   * Render this element and its content to HTML or XML, defaults to the format that has been parsed.
   * @example
   * // "<b>Test</b>"
   * const dom = new DOM('<div><b>Test</b></div>', {fragment: true});
   * dom.at('b').toString();
   *
   * // "<br />"
   * const dom = new DOM('<br>', {fragment: true});
   * dom.toString({xml: true});
   */
  toString(options = {xml: this._xml}): string {
    return this.currentNode.toString(options);
  }

  /**
   * Extract value from form element (such as `<button>`, `<input>`, `<option>`, `<select>` and `<textarea>`), or
   * return `null` if this element has no value. In the case of `<select>` with `multiple` attribute, find `<option>`
   * elements with `selected` attribute and return an array with all values, or `null` if none could be found.
   * @example
   * // "a"
   * const dom = new DOM('<input name="test" value="a">', {fragment: true});
   * dom.at('input').val();
   *
   * // "b"
   * const dom = new DOM('<textarea>b</textarea>', {fragment: true});
   * dom.at('textarea').val();
   *
   * // "c"
   * const dom = new DOM('<select><option value="c" selected>C</option></select>', {fragment: true});
   * dom.at('select').val();
   *
   * // ["d"]
   * const dom = new DOM('<select multiple><option selected>d</option></select>', {fragment: true});
   * dom.at('select').val();
   *
   * // "on"
   * const dom = new DOM('<input name="test" type="checkbox">', {fragment: true});
   * dom.at('input').val();
   */
  val(): FormValue {
    const tag = this.tag;
    const attr = this.attr;

    // "option"
    if (tag === 'option') return attr.value ?? this.text();

    // "input" ("type=checkbox" and "type=radio")
    if (tag === 'input') {
      const type = attr.type;
      if (type === 'radio' || type === 'checkbox') return attr.value ?? 'on';
    }

    // "textarea", "input" or "button"
    if (tag !== 'select') return tag === 'textarea' ? this.text() : attr.value;

    // "select"
    const values = this.find('option:checked:not([disabled])')
      .filter(el => el.ancestors('optgroup[disabled]').length === 0)
      .map(el => el.val());
    return attr.multiple !== undefined ? (values.length > 0 ? values : null) : values[values.length - 1];
  }

  /**
   * Wrap HTML/XML fragment around this element, placing it as the last child of the first innermost element.
   * @example
   * // "<p>123<b>Test</b></p>"
   * const dom = new DOM('<b>Test</b>', {fragment: true});
   * dom.at('b').wrap('<p>123</p>');
   * dom.toString();
   *
   * // "<div><p><b>Test</b></p>123</div>"
   * const dom = new DOM('<b>Test</b>', {fragment: true});
   * dom.at('b').wrap('<div><p></p>123</div>');
   * dom.toString();
   */
  wrap(content: string | DOM): void {
    this._wrap(content, true);
  }

  /**
   * Wrap HTML/XML fragment around the content of this element, placing it as the first children of the first innermost
   * element.
   * @example
   * // "<p><b>Test123</b></p>"
   * const dom = new DOM('<p>Test</p>', {fragment: true});
   * dom.at('p').wrapContent('<b>123</b>');
   * dom.toString();
   */
  wrapContent(content: string | DOM): void {
    this._wrap(content, false);
  }

  _addChild(content: string | DOM, before: boolean): this {
    const contentNode = this._ensureNode(content);
    const current = this.currentNode;
    const nodes: Child[] = this._extractNodes(contentNode);

    if (before === true) {
      nodes.reverse().forEach(node => current.prependChild(node));
    } else {
      nodes.forEach(node => current.appendChild(node));
    }

    return this;
  }

  _addSibling(contentNode: Parent, before: boolean): this {
    const current = this.currentNode;
    const parent = current.parentNode;
    if (parent === null) return this;

    const nodes: Child[] = this._extractNodes(contentNode);

    parent._insertNodes(nodes, current as Child, before === true ? 0 : 1);
    return this;
  }

  _ensureNode(content: string | DOM): Parent {
    if (content instanceof DOM) return content.currentNode.clone();
    const xml = this._xml;
    return new DOM(content, xml === true ? {xml} : {fragment: true}).currentNode;
  }

  _extractNodes(current: Parent): Child[] {
    const type = current.nodeType;
    return type === '#document' || type === '#fragment' ? current.childNodes : [current];
  }

  _filter(selector: string | undefined, nodes: ElementNode[]): DOM[] {
    const filtered = selector === undefined ? nodes : new Selector(selector).filter(nodes);
    return filtered.map(node => this._newDOM(node));
  }

  _innermostElement(node: Parent): Parent {
    const nodes = node.childNodes.filter(node => node.nodeType === '#element') as Parent[];
    return nodes.length > 0 ? this._innermostElement(nodes[0]) : node;
  }

  _newDOM(node: Parent): DOM {
    return new DOM(node, {xml: this._xml});
  }

  _sibling(step: 1 | -1): DOM | null {
    const current = this.currentNode;
    const nodes = current.parentNode?.childNodes ?? [];
    for (let i = nodes.indexOf(current as Child) + step; i >= 0 && i < nodes.length; i += step) {
      const node = nodes[i];
      if (node.nodeType === '#element') return this._newDOM(node);
    }
    return null;
  }

  _wrap(content: string | DOM, outer: boolean): void {
    const current = this.currentNode;

    const contentNode = this._ensureNode(content);
    const innerNode = this._innermostElement(contentNode);
    if (innerNode === contentNode) return;

    // Wrap around element
    if (outer === true) {
      if (current.parentNode === null) return;

      this._addSibling(contentNode, true);
      current.detach();
      innerNode.appendChild(current as Child);
    }

    // Wrap content
    else {
      const children = current.childNodes;
      current.childNodes = [];
      children.reverse().forEach(node => innerNode.prependChild(unraw(node, innerNode)));
      contentNode.childNodes.forEach(node => current.appendChild(node));
    }
  }
}

// Raw text is only allowed in "script" and "style" elements
function unraw(node: Child, parent: Parent): Child {
  if (node.nodeType !== '#text' || node.value instanceof SafeString === false) return node;
  if (parent.nodeType === '#element' && CODE.has(parent.tagName) === true) return node;
  node.value = node.value.toString();
  return node;
}
