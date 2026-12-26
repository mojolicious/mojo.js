import assert from 'node:assert/strict';
import test from 'node:test';
import DOM, {CommentNode, DoctypeNode, DocumentNode, ElementNode, FragmentNode, TextNode} from '../src/dom.ts';
import {Parser} from './support/parse5.js';

test('DOM', async t => {
  const parser = new Parser();

  await t.test('HTML document', () => {
    const dom = new DOM('<!DOCTYPE html><p class="foo">Mojo</p>', {parser});

    assert.ok(dom.currentNode instanceof DocumentNode);
    assert.ok(dom.currentNode.childNodes[0] instanceof DoctypeNode);
    assert.ok(dom.currentNode.childNodes[1] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[1].tagName, 'html');
    assert.ok(dom.currentNode.childNodes[1].childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[1].childNodes[0].tagName, 'head');
    assert.ok(dom.currentNode.childNodes[1].childNodes[1] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[1].childNodes[1].tagName, 'body');
    assert.ok(dom.currentNode.childNodes[1].childNodes[1].childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[1].childNodes[1].childNodes[0].tagName, 'p');
    assert.equal(dom.currentNode.childNodes[1].childNodes[1].childNodes[0].attributes.class, 'foo');
    assert.deepEqual(dom.currentNode.childNodes[1].childNodes[1].childNodes[1], undefined);
    assert.ok(dom.currentNode.childNodes[1].childNodes[1].childNodes[0].childNodes[0] instanceof TextNode);
    assert.equal(dom.currentNode.childNodes[1].childNodes[1].childNodes[0].childNodes[0].value, 'Mojo');
    assert.deepEqual(dom.currentNode.childNodes[1].childNodes[1].childNodes[0].childNodes[1], undefined);
    assert.deepEqual(dom.currentNode.childNodes[1].childNodes[2], undefined);
    assert.deepEqual(dom.currentNode.childNodes[2], undefined);

    assert.equal(dom.toString(), '<!DOCTYPE html><html><head></head><body><p class="foo">Mojo</p></body></html>');
    assert.equal(
      new DOM(dom.currentNode.clone()).toString(),
      '<!DOCTYPE html><html><head></head><body><p class="foo">Mojo</p></body></html>'
    );
  });

  await t.test('HTML fragment', () => {
    const dom = new DOM('<p class="foo">Mojo</p><!-- Test -->', {fragment: true, parser});

    assert.ok(dom.currentNode instanceof FragmentNode);
    assert.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[0].tagName, 'p');
    assert.equal(dom.currentNode.childNodes[0].attributes.class, 'foo');
    assert.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    assert.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'Mojo');
    assert.ok(dom.currentNode.childNodes[1] instanceof CommentNode);
    assert.equal(dom.currentNode.childNodes[1].value, ' Test ');
    assert.deepEqual(dom.currentNode.childNodes[2], undefined);

    assert.equal(dom.toString(), '<p class="foo">Mojo</p><!-- Test -->');
    assert.equal(new DOM(dom.currentNode.clone()).toString(), '<p class="foo">Mojo</p><!-- Test -->');
  });
});
