import type {ElementNode} from './nodes/element.ts';
import type {Parent} from './types.ts';
import {cssUnescape, escapeRegExp, stickyMatch} from '@mojojs/util';

interface Attribute {
  name: string;
  type: 'attr';
  value: RegExp | null;
}

interface Tag {
  name: RegExp | null;
  namespace: string | null;
  type: 'tag';
}

interface PseudoClassIsNot {
  class: 'has' | 'is' | 'not';
  type: 'pc';
  value: SelectorList;
}

interface PseudoClassNth {
  class: 'nth-child' | 'nth-last-child' | 'nth-of-type' | 'nth-last-of-type';
  type: 'pc';
  value: [number, number];
}

interface PseudoClassPlain {
  class: 'any-link' | 'checked' | 'empty' | 'link' | 'only-child' | 'only-of-type' | 'root' | 'scope' | 'visited';
  type: 'pc';
}

interface PseudoClassText {
  class: 'text';
  type: 'pc';
  value: RegExp;
}

type PseudoClass = PseudoClassIsNot | PseudoClassNth | PseudoClassPlain | PseudoClassText;

type SimpleSelector = Attribute | Tag | PseudoClass;

interface Combinator {
  type: 'combinator';
  value: string;
}

interface CompoundSelector {
  type: 'compound';
  value: SimpleSelector[];
}

type ComplexSelector = Array<Combinator | CompoundSelector>;
type SelectorList = ComplexSelector[];

interface HasOptions {
  scoped: boolean;
  start: number[];
}

interface SiblingGroup {
  index: Map<ElementNode, number>;
  siblings: ElementNode[];
}

// Sibling positions and the results of combinators, collected once for the duration of a selection, so selectors like
// "p + p", ":nth-child()", ":not(div p)" or ":has(p)" do not have to collect them again for every element (which would
// be quadratic)
let cache: Map<unknown, any> | null = null;

const ESCAPE_RE = '\\\\[^0-9a-fA-F]|\\\\[0-9a-fA-F]{1,6}';
const SEPARATOR_RE = new RegExp(`\\s*,\\s*`, 'y');
const COMBINATOR_RE = new RegExp(`\\s*([>+~])\\s*`, 'y');
const DESCENDANT_RE = new RegExp(`\\s+`, 'y');
const PC_RE = new RegExp(`:([\\w\\-]+)(?:\\(((?:\\([^)]+\\)|[^)])+)\\))?`, 'y');
const TAG_RE = new RegExp(`((?:${ESCAPE_RE}\\s|\\\\[\\s\\S]|[^,.#:[\\s>~+])+)`, 'y');
const CLASS_ID_RE = new RegExp(`([.#])((?:${ESCAPE_RE}\\s?|[^,.#:[\\s>~+])+)`, 'y');
const ATTR_RE = new RegExp(
  `\\[` +
    `((?:${ESCAPE_RE}|[\\w\\-])+)` +
    `(?:` +
    `(\\W)?=` +
    `(?:"((?:\\\\"|[^"])*)"|'((?:\\\\'|[^'])*)'|([^\\]]+?))` +
    `(?:\\s+(?:(i|I)|s|S))?` +
    `)?` +
    `\\]`,
  'y'
);

export class Selector {
  _ast: SelectorList;

  constructor(selector: string, namespaces: Record<string, string> = {}) {
    this._ast = compileSelector(selector, namespaces);
  }

  all(tree: Parent): ElementNode[] {
    return withCache(() => selectElements(false, tree, this._ast));
  }

  filter(nodes: ElementNode[]): ElementNode[] {
    if (nodes.length === 0) return nodes;
    const root = nodes[0].root() as Parent;
    return withCache(() => nodes.filter(node => matchList(this._ast, node, root) === true));
  }

  first(tree: Parent): ElementNode | null {
    return withCache(() => selectElements(true, tree, this._ast))[0] ?? null;
  }

  matches(tree: ElementNode): boolean {
    return withCache(() => matchList(this._ast, tree, tree.root() as Parent));
  }
}

function absolutize(group: SelectorList): SelectorList {
  return group.map(selector => {
    if (isScoped(selector) === true) return selector;
    return [{type: 'compound', value: [{type: 'pc', class: 'scope'}]}, {type: 'combinator', value: ' '}, ...selector];
  });
}

function allTags(tree: Parent, seen?: Set<ElementNode>): ElementNode[] {
  // Stack in reverse document order, because shift/unshift on large arrays would be quadratic
  const tags: ElementNode[] = [];
  const stack = [...tree.childNodes].reverse();
  let current;
  while ((current = stack.pop()) !== undefined) {
    if (current.nodeType !== '#element' || seen?.has(current) === true) continue;
    seen?.add(current);
    tags.push(current);
    const children = current.childNodes;
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
  return tags;
}

function cached<T>(keys: unknown[], create: () => T): T {
  let map = cache as Map<unknown, any>;
  const last = keys.length - 1;
  for (let i = 0; i < last; i++) {
    let next = map.get(keys[i]);
    if (next === undefined) map.set(keys[i], (next = new Map()));
    map = next;
  }
  let value = map.get(keys[last]);
  if (value === undefined) map.set(keys[last], (value = create()));
  return value;
}

function compileAttrValue(op: string, value: string | undefined, insensitive: boolean): RegExp | null {
  if (value === undefined) return null;
  const flags = insensitive === true ? 'i' : undefined;
  value = escapeRegExp(cssUnescape(value));

  // "~=" (word)
  if (op === '~') return new RegExp(`(?:^|\\s)${value}(?:\\s|$)`, flags);

  // "|=" (hyphen-separated)
  if (op === '|') return new RegExp(`^${value}(?:-|$)`, flags);

  // "*=" (contains)
  if (op === '*') return new RegExp(value, flags);

  // "^=" (begins with)
  if (op === '^') return new RegExp(`^${value}`, flags);

  // "$=" (ends with)
  if (op === '$') return new RegExp(`${value}$`, flags);

  // Everything else
  return new RegExp(`^${value}$`, flags);
}

function compileEquation(values: string | undefined): [number, number] {
  if (values === undefined) return [0, 0];

  // "even"
  if (/^\s*even\s*$/i.test(values)) return [2, 0];

  // "odd"
  if (/^\s*odd\s*$/i.test(values)) return [2, 1];

  // "4", "+4" or "-4"
  const numMatch = values.match(/^\s*((?:\+|-)?\d+)\s*$/);
  if (numMatch !== null) return [0, parseInt(numMatch[1])];

  // "n", "4n", "+4n", "-4n", "n+1", "4n-1", "+4n-1" (and other variations)
  const complexMatch = values.match(/^\s*((?:\+|-)?(?:\d+)?)?n\s*((?:\+|-)\s*\d+)?\s*$/i);
  if (complexMatch === null) return [0, 0];

  const first = complexMatch[1] ?? '1';
  const second = complexMatch[2]?.replaceAll(' ', '') ?? '0';
  return [first === '-' ? -1 : parseInt(first), parseInt(second)];
}

function compileName(value: string): RegExp {
  return new RegExp('(?:^|\\:)' + escapeRegExp(cssUnescape(value)) + '$');
}

function compilePseudoClass(name: string, args: string, namespaces: Record<string, string>): PseudoClass {
  // ":text"
  if (name === 'text') {
    const textMatch = args.match(/^\/(.+)\/(i)?$/);
    const regex =
      textMatch === null ? new RegExp(escapeRegExp(args), 'i') : new RegExp(textMatch[1], textMatch[2] ?? '');
    return {type: 'pc', class: 'text', value: regex};
  }

  // ":has", ":is" and ":not" (contains more selectors)
  if (name === 'has' || name === 'not' || name === 'is') {
    return {type: 'pc', class: name, value: compileSelector(args, namespaces)};
  }

  // ":nth-*" (with An+B notation)
  else if (name === 'nth-child' || name === 'nth-last-child' || name === 'nth-of-type' || name === 'nth-last-of-type') {
    return {type: 'pc', class: name, value: compileEquation(args)};
  }

  // ":first-child"
  else if (name === 'first-child') {
    return {type: 'pc', class: 'nth-child', value: [0, 1]};
  }

  // ":first-of-type"
  else if (name === 'first-of-type') {
    return {type: 'pc', class: 'nth-of-type', value: [0, 1]};
  }

  // ":last-child"
  else if (name === 'last-child') {
    return {type: 'pc', class: 'nth-last-child', value: [0, 1]};
  }

  // ":last-of-type"
  else if (name === 'last-of-type') {
    return {type: 'pc', class: 'nth-last-of-type', value: [0, 1]};
  }

  // ":checked", ":empty", ":only-child", ":only-of-type", ":root", ":scope"
  else if (
    name === 'any-link' ||
    name === 'checked' ||
    name === 'empty' ||
    name === 'link' ||
    name === 'only-child' ||
    name === 'only-of-type' ||
    name === 'root' ||
    name === 'scope' ||
    name === 'visited'
  ) {
    return {type: 'pc', class: name};
  }

  // Unknown
  return {type: 'pc', class: 'nth-child', value: [0, 0]};
}

function compileSelector(selector: string, namespaces: Record<string, string>): SelectorList {
  const group: SelectorList = [[]];

  const trimmed = selector.trim();
  const sticky = {offset: 0, value: trimmed};
  while (trimmed.length > sticky.offset) {
    const complex = group[group.length - 1];
    if (complex.length === 0 || complex[complex.length - 1].type !== 'compound') {
      complex.push({type: 'compound', value: []});
    }
    const last = (complex[complex.length - 1] as CompoundSelector).value;

    // Separator
    const separatorMatch = stickyMatch(sticky, SEPARATOR_RE);
    if (separatorMatch !== null) {
      group.push([]);
      continue;
    }

    // Combinator
    const combinatorMatch = stickyMatch(sticky, COMBINATOR_RE);
    if (combinatorMatch !== null) {
      if (last.length === 0) last.push({type: 'pc', class: 'scope'});
      complex.push({type: 'combinator', value: combinatorMatch[1]});
      continue;
    }

    // Descendant combinator
    const descendantMatch = stickyMatch(sticky, DESCENDANT_RE);
    if (descendantMatch !== null) {
      if (last.length === 0) last.push({type: 'pc', class: 'scope'});
      complex.push({type: 'combinator', value: ' '});
      continue;
    }

    // Class or ID
    const classMatch = stickyMatch(sticky, CLASS_ID_RE);
    if (classMatch !== null) {
      if (classMatch[1] === '#') {
        last.push({type: 'attr', name: 'id', value: compileAttrValue('', classMatch[2], false)});
      } else {
        last.push({type: 'attr', name: 'class', value: compileAttrValue('~', classMatch[2], false)});
      }
      continue;
    }

    // Attribute
    const attrMatch = stickyMatch(sticky, ATTR_RE);
    if (attrMatch !== null) {
      const insensitive = attrMatch[6] !== undefined;
      last.push({
        type: 'attr',
        // shortcut: cssUnescape from @mojojs/util keeps backslashes, remove once it matches upstream _unescape
        name: cssUnescape(attrMatch[1]).replaceAll('\\', ''),
        value: compileAttrValue(attrMatch[2] ?? '', attrMatch[3] ?? attrMatch[4] ?? attrMatch[5], insensitive)
      });
      continue;
    }

    // Pseudo-class
    const pcMatch = stickyMatch(sticky, PC_RE);
    if (pcMatch !== null) {
      last.push(compilePseudoClass(pcMatch[1], pcMatch[2], namespaces));
      continue;
    }

    // Tag
    const tagMatch = stickyMatch(sticky, TAG_RE);
    if (tagMatch !== null) {
      let tag = tagMatch[0];

      // "A|E" (namespace alias, "*|E" for any namespace and "|E" for no namespace)
      let namespace: string | null = null;
      const nsMatch = tag.match(/^([^|]*)\|/);
      if (nsMatch !== null) {
        tag = tag.slice(nsMatch[0].length);
        const alias = nsMatch[1];
        if (alias === '') {
          namespace = '';
        } else if (alias !== '*') {
          const value = namespaces[alias];
          if (value === undefined) return [];
          namespace = value;
        }
      }

      last.push({type: 'tag', name: tag === '*' ? null : compileName(tag), namespace});
      continue;
    }

    throw new Error(`Unknown CSS selector: ${trimmed}`);
  }

  return group;
}

function earliest(nodes: Parent[]): ElementNode[] {
  const first = new Map<Parent, [ElementNode, number]>();
  for (const node of nodes) {
    if (node.nodeType !== '#element' || node.parentNode === null) continue;
    const index = position(node)[1];
    const seen = first.get(node.parentNode);
    if (seen === undefined || index < seen[1]) first.set(node.parentNode, [node, index]);
  }
  return [...first.values()].map(([node]) => node);
}

function evaluate(group: SelectorList, scope: Parent, pool: Parent[]): Parent[] {
  const results: Parent[] = [];
  const seen = new Set<Parent>();
  for (const selector of group) {
    for (const node of evaluateOne(selector, scope, pool)) {
      if (seen.has(node) === true) continue;
      seen.add(node);
      results.push(node);
    }
  }
  return results;
}

function evaluateOne(selector: ComplexSelector, scope: Parent, pool: Parent[]): Parent[] {
  const parts = [...selector];
  const compound = parts.shift();
  if (compound === undefined || compound.type !== 'compound') return [];
  let candidates = pool.filter(node => matchSelector(compound, node, scope) === true);

  while (parts.length > 0) {
    const combinator = parts.shift() as Combinator;
    const next = parts.shift();
    if (next === undefined || next.type !== 'compound') return [];

    // The following siblings of a node include those of all later siblings, so for "~" only the earliest node of
    // every parent needs to be expanded, otherwise "p ~ p" would be quadratic
    const seen = new Set<ElementNode>();
    const newCandidates: Parent[] = [];
    for (const node of combinator.value === '~' ? earliest(candidates) : candidates) {
      for (const candidate of stepForward(combinator.value, node, seen)) {
        if (matchSelector(next, candidate, scope) === true) newCandidates.push(candidate);
      }
    }
    candidates = newCandidates;
  }

  return candidates;
}

function has(group: SelectorList, current: ElementNode, scope: Parent): boolean {
  const {scoped, start} = cached<HasOptions>(['has', group], () => ({
    // Selectors can start with ":scope", but if it is used anywhere else the whole tree has to be searched
    scoped: group.some(selector => isScoped(selector) === true && isRelative(selector) === false),

    // Relative selectors continue after ":scope"
    start: group.map(selector => (isRelative(selector) === true ? 2 : 0))
  }));
  if (scoped === true) return selectElements(true, current, group).length > 0;
  return group.some((selector, i) => hasOne(selector, current, scope, start[i]));
}

function hasMatch(selector: ComplexSelector, current: ElementNode, scope: Parent, i: number): boolean {
  const compound = selector[i];
  if (compound.type !== 'compound' || matchSelector(compound, current, scope) === false) return false;
  return i === selector.length - 1 || hasOne(selector, current, scope, i + 2);
}

// Propagate forward through combinators until every compound has matched at least one node
function hasOne(selector: ComplexSelector, current: ElementNode, scope: Parent, i: number): boolean {
  if (selector[i] === undefined) return false;
  const combinator = i === 0 ? ' ' : (selector[i - 1] as Combinator).value;

  // " " (descendants)
  if (combinator === ' ') {
    const results = cached(['descendants', selector, i], () => new Map<ElementNode, boolean>());
    let result = results.get(current);
    if (result === undefined) {
      result = current.childNodes.some(
        node =>
          node.nodeType === '#element' &&
          (hasMatch(selector, node, scope, i) === true || hasOne(selector, node, scope, i) === true)
      );
      results.set(current, result);
    }
    return result;
  }

  // ">" (children only)
  if (combinator === '>') {
    return current.childNodes.some(node => node.nodeType === '#element' && hasMatch(selector, node, scope, i));
  }

  // "+" (immediately following)
  const [siblings, index] = position(current);
  if (combinator === '+') return index + 1 < siblings.length && hasMatch(selector, siblings[index + 1], scope, i);

  // "~" (following siblings, only the last match matters)
  const last = cached(['following', selector, i, siblings], () => ({match: -1, next: siblings.length - 1}));
  while (last.match < 0 && last.next > index) {
    const next = last.next--;
    if (hasMatch(selector, siblings[next], scope, i) === true) last.match = next;
  }
  return last.match > index;
}

// Selector that starts with ":scope", but does not use it anywhere else
function isRelative(selector: ComplexSelector): boolean {
  const [first, ...rest] = selector;
  if (rest.length === 0 || first.type !== 'compound' || first.value.length !== 1) return false;
  const simple = first.value[0];
  return simple.type === 'pc' && simple.class === 'scope' && isScoped(rest) === false;
}

function isScoped(selector: ComplexSelector): boolean {
  for (const compound of selector) {
    if (compound.type !== 'compound') continue;

    for (const simple of compound.value) {
      if (simple.type !== 'pc') continue;

      // Selector with ":scope"
      const name = simple.class;
      if (name === 'scope') return true;

      // Argument of functional pseudo-class with ":scope" (":has" has its own scope)
      if ((name === 'is' || name === 'not') && simple.value.some(isScoped) === true) return true;
    }
  }

  return false;
}

function matchAttribute(selector: Attribute, current: ElementNode): boolean {
  const attrs = current.attributes;
  const name = selector.name;
  if (Object.hasOwn(attrs, name) === false) return false;

  const valueRegex = selector.value;
  return valueRegex === null || valueRegex.test(attrs[name]) === true;
}

function matchList(group: SelectorList, current: ElementNode, scope: Parent): boolean {
  for (const selector of group) {
    if (matchOne(selector, current, scope) === true) return true;
  }
  return false;
}

// Match the rightmost compound, then propagate backward through combinators
function matchOne(selector: ComplexSelector, current: Parent, scope: Parent, i = selector.length - 1): boolean {
  const compound = selector[i];
  if (compound === undefined || compound.type !== 'compound') return false;
  if (matchSelector(compound, current, scope) === false) return false;
  if (i === 0) return true;
  if (current.nodeType !== '#element') return false;
  const combinator = (selector[i - 1] as Combinator).value;
  i -= 2;

  // ">" (parent only)
  if (combinator === '>') return current.parentNode !== null && matchParent(selector, current.parentNode, scope, i);

  // " " (ancestors, the result is the same for all nodes on the way up to the closest match)
  if (combinator === ' ') {
    const results = cached(['ancestors', selector, i, scope], () => new Map<Parent, boolean>());
    const nodes: Parent[] = [];
    let node: Parent = current;
    let result = results.get(node);
    while (result === undefined) {
      nodes.push(node);
      const parent: Parent | null = node.parentNode;
      if (parent === null) {
        result = false;
      } else if (matchParent(selector, parent, scope, i) === true) {
        result = true;
      } else {
        node = parent;
        result = results.get(node);
      }
    }
    for (const node of nodes) results.set(node, result);
    return result;
  }

  // "+" (immediately preceding)
  const [siblings, index] = position(current);
  if (combinator === '+') return index > 0 && matchOne(selector, siblings[index - 1], scope, i);

  // "~" (preceding siblings, only the first match matters)
  const first = cached(['preceding', selector, i, scope, siblings], () => ({match: Infinity, next: 0}));
  while (first.match === Infinity && first.next < index) {
    const next = first.next++;
    if (matchOne(selector, siblings[next], scope, i) === true) first.match = next;
  }
  return first.match < index;
}

// Only once for all children
function matchParent(selector: ComplexSelector, current: Parent, scope: Parent, i: number): boolean {
  return cached(['parent', selector, i, scope, current], () => matchOne(selector, current, scope, i));
}

function matchNamespace(namespace: string, current: ElementNode): boolean {
  const nsMatch = current.tagName.match(/^([^:]+):/);
  const attr = nsMatch === null ? 'xmlns' : `xmlns:${nsMatch[1]}`;

  let node: Parent | null = current;
  while (node !== null && node.nodeType === '#element') {
    const value = node.attributes[attr];
    if (value !== undefined) return value === namespace;
    node = node.parentNode;
  }

  // Failing to match yields true if searching for no namespace, false otherwise
  return namespace === '';
}

function matchPseudoClass(simple: PseudoClass, current: ElementNode, scope: Parent): boolean {
  const name = simple.class;

  // ":scope"
  if (name === 'scope') {
    if (current === scope) return true;
  }

  // ":not"
  else if (name === 'not') {
    if (matchList(simple.value, current, scope) === false) return true;
  }

  // ":is"
  else if (name === 'is') {
    if (matchList(simple.value, current, scope) === true) return true;
  }

  // ":has"
  else if (name === 'has') {
    if (has(simple.value, current, scope) === true) return true;
  }

  // ":root"
  else if (name === 'root') {
    if (current.parentNode === current.root()) return true;
  }

  // ":empty"
  else if (name === 'empty') {
    if (current.childNodes.filter(node => node.nodeType !== '#comment' && node.nodeType !== '#pi').length === 0) {
      return true;
    }
  }

  // ":checked"
  else if (name === 'checked') {
    const attrs = current.attributes;
    if (attrs.checked !== undefined || attrs.selected !== undefined) return true;
  }

  // ":text"
  else if (name === 'text') {
    const regex = simple.value;
    for (const node of current.childNodes) {
      if (node.nodeType === '#text' && regex.test(node.value.toString()) === true) return true;
    }
  }

  // ":any-link", ":link", ":visited"
  else if (name === 'any-link' || name === 'link' || name === 'visited') {
    const tag = current.tagName;
    if ((tag === 'a' || tag === 'area' || tag === 'link') && current.attributes.href !== undefined) return true;
  }

  // ":only-*"
  else if (name === 'only-child' || name === 'only-of-type') {
    const type = name === 'only-of-type' ? current.tagName : undefined;
    if (current.parentNode !== null && position(current, type)[0].length === 1) return true;
  }

  // ":nth-*"
  else if (name === 'nth-child' || name === 'nth-last-child' || name === 'nth-of-type' || name === 'nth-last-of-type') {
    const equation = simple.value;

    // ":*-of-type"
    const type = name === 'nth-of-type' || name === 'nth-last-of-type' ? current.tagName : undefined;
    const [siblings, at] = position(current, type);
    let index = name === 'nth-last-child' || name === 'nth-last-of-type' ? siblings.length - at - 1 : at;
    index++;

    const delta = index - equation[1];
    if (delta === 0) return true;
    return equation[0] !== 0 && delta < 0 === equation[0] < 0 && delta % equation[0] === 0;
  }

  // Everything else
  return false;
}

function matchSelector(compound: CompoundSelector, current: Parent, scope: Parent): boolean {
  // The root might be the scope
  if (current.nodeType !== '#element') {
    return current === scope && compound.value.every(selector => selector.type === 'pc' && selector.class === 'scope');
  }

  for (const selector of compound.value) {
    const type = selector.type;

    // Tag
    if (type === 'tag') {
      const name = selector.name;
      if (name !== null && name.test(current.tagName) === false) return false;
      const namespace = selector.namespace;
      if (namespace !== null && matchNamespace(namespace, current) === false) return false;
    }

    // Attribute
    else if (type === 'attr') {
      if (matchAttribute(selector, current) === false) return false;
    }

    // Pseudo-class
    else if (type === 'pc') {
      if (matchPseudoClass(selector, current, scope) === false) return false;
    }

    // No match
    else {
      return false;
    }
  }

  return true;
}

function position(current: ElementNode, type?: string): [ElementNode[], number] {
  const parent = current.parentNode;
  if (parent === null) return [[current], 0];

  // Siblings are grouped by type in one pass, so many different types do not have to be collected one by one
  const groups = cached(['siblings', parent, type !== undefined], () => {
    const groups = new Map<string | undefined, SiblingGroup>();
    for (const node of parent.childNodes) {
      if (node.nodeType !== '#element') continue;
      const key = type === undefined ? undefined : node.tagName;
      let group = groups.get(key);
      if (group === undefined) groups.set(key, (group = {index: new Map(), siblings: []}));
      group.index.set(node, group.siblings.length);
      group.siblings.push(node);
    }
    return groups;
  });

  const group = groups.get(type) as SiblingGroup;
  return [group.siblings, group.index.get(current) as number];
}

function selectElements(one: boolean, scope: Parent, group: SelectorList): ElementNode[] {
  // Scoped selectors require the whole tree to be searched, unless they are relative to the scope
  let tree = scope;
  if (group.some(isScoped) === true) {
    group = absolutize(group);
    if (group.every(isRelative) === false) {
      tree = scope.root() as Parent;
    } else if (group.some(([, combinator]) => /[+~]/.test((combinator as Combinator).value)) === true) {
      tree = scope.parentNode ?? scope;
    }
  }

  // Without combinators the first match in document order can be returned right away
  if (one === true && group.every(selector => selector.length === 1) === true) {
    const stack = [...tree.childNodes].reverse();
    let current;
    while ((current = stack.pop()) !== undefined) {
      if (current.nodeType !== '#element') continue;
      const node = current;
      if (group.some(([compound]) => matchSelector(compound as CompoundSelector, node, scope)) === true) return [node];
      const children = node.childNodes;
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return [];
  }

  // Pool includes tree so ":scope" can match it, but results exclude it
  const tags = allTags(tree);
  const matches = new Set(evaluate(group, scope, [tree, ...tags]));

  const results: ElementNode[] = [];
  for (const node of tags) {
    if (matches.has(node) === false) continue;
    if (one === true) return [node];
    results.push(node);
  }

  return results;
}

function stepForward(combinator: string, node: Parent, seen: Set<ElementNode>): ElementNode[] {
  // " " (descendants, only once for nested nodes)
  if (combinator === ' ') return allTags(node, seen);

  // ">" (children only)
  if (combinator === '>') {
    const children: ElementNode[] = [];
    for (const child of node.childNodes) {
      if (child.nodeType !== '#element') continue;
      children.push(child);
    }
    return children;
  }

  // "~" (following siblings) and "+" (immediately following)
  if (node.nodeType !== '#element' || node.parentNode === null) return [];
  const [siblings, index] = position(node);
  if (combinator === '+') return index + 1 < siblings.length ? [siblings[index + 1]] : [];
  return siblings.slice(index + 1);
}

function withCache<T>(fn: () => T): T {
  cache = new Map();
  try {
    return fn();
  } finally {
    cache = null;
  }
}
