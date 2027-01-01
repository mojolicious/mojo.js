import assert from 'node:assert/strict';
import test from 'node:test';
import DOM, {CDATANode, CommentNode, DoctypeNode, ElementNode, FragmentNode, PINode, TextNode} from '../src/dom.ts';
import {SafeString} from '@mojojs/util';

test('DOM', async t => {
  await t.test('HTML fragment', () => {
    const dom = new DOM('<p class="foo">Mojo</p><!-- Test -->', {fragment: true});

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

  await t.test('HTML fragment (<template>)', () => {
    const dom = new DOM('<p>Mojo</p><template><div>Hello</div></template>');

    assert.ok(dom.currentNode instanceof FragmentNode);
    assert.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[0].tagName, 'p');
    assert.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    assert.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'Mojo');
    assert.ok(dom.currentNode.childNodes[1] instanceof ElementNode);
    assert.ok(dom.currentNode.childNodes[1].content instanceof FragmentNode);
    assert.ok(dom.currentNode.childNodes[1].content.childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[1].content.childNodes[0].tagName, 'div');
    assert.ok(dom.currentNode.childNodes[1].content.childNodes[0].childNodes[0] instanceof TextNode);
    assert.equal(dom.currentNode.childNodes[1].content.childNodes[0].childNodes[0].value, 'Hello');
    assert.deepEqual(dom.currentNode.childNodes[2], undefined);

    assert.equal(dom.toString(), '<p>Mojo</p><template><div>Hello</div></template>');
    assert.equal(new DOM(dom.currentNode.clone()).toString(), '<p>Mojo</p><template><div>Hello</div></template>');
  });

  await t.test('XML document', () => {
    const dom = new DOM('<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>', {xml: true});

    assert.ok(dom.currentNode instanceof FragmentNode);
    assert.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    assert.equal(dom.currentNode.childNodes[0].tagName, 'link');
    assert.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    assert.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'http://mojolicious.org');
    assert.ok(dom.currentNode.childNodes[0].childNodes[1] instanceof PINode);
    assert.equal(dom.currentNode.childNodes[0].childNodes[1].value, 'just a test');
    assert.ok(dom.currentNode.childNodes[0].childNodes[2] instanceof CDATANode);
    assert.equal(dom.currentNode.childNodes[0].childNodes[2].value, 'another test');
    assert.deepEqual(dom.currentNode.childNodes[0].childNodes[3], undefined);
    assert.deepEqual(dom.currentNode.childNodes[1], undefined);

    assert.equal(dom.toString(), '<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>');
    assert.equal(
      new DOM(dom.currentNode.clone(), {xml: true}).toString(),
      '<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>'
    );
    assert.equal(dom.toString({xml: false}), '<link>');
  });

  await t.test('Entities', () => {
    const dom = new DOM('<p class="&lt;foo&gt;">&lt;Mojo&gt;</p>');
    assert.equal(dom.currentNode.childNodes[0].attributes.class, '<foo>');
    assert.equal(dom.currentNode.childNodes[0].childNodes[0].value, '<Mojo>');
    assert.equal(dom.toString(), '<p class="&lt;foo&gt;">&lt;Mojo&gt;</p>');

    const dom2 = new DOM('<link class="&lt;foo&gt;">&lt;Mojo&gt;</link>', {xml: true});
    assert.equal(dom2.currentNode.childNodes[0].attributes.class, '<foo>');
    assert.equal(dom2.currentNode.childNodes[0].childNodes[0].value, '<Mojo>');
    assert.equal(dom2.toString(), '<link class="&lt;foo&gt;">&lt;Mojo&gt;</link>');
  });

  await t.test('Tag', () => {
    const dom = new DOM('<p class="foo">Foo</p><div>Bar</div>');
    assert.equal(dom.tag, '');
    assert.deepEqual(dom.matches('*'), false);
    assert.equal(dom.at('p').tag, 'p');
    assert.deepEqual(dom.at('p').matches('div'), false);
    assert.deepEqual(dom.at('p').matches('p'), true);
    assert.deepEqual(dom.at('p').matches('*'), true);
    assert.equal(dom.at('div').tag, 'div');
    assert.equal(dom.at('.foo').tag, 'p');
    assert.deepEqual(
      dom.find('*').map(el => el.tag),
      ['p', 'div']
    );
    dom.at('.foo').tag = 'div';
    assert.equal(dom.at('.foo').tag, 'div');
    assert.equal(dom.toString(), '<div class="foo">Foo</div><div>Bar</div>');
  });

  await t.test('Attribute', () => {
    const dom = new DOM('<p class="foo">Foo</p><div id="bar">Bar</div>');
    assert.deepEqual(dom.attr.class, undefined);
    assert.deepEqual(Object.keys(dom.attr), []);
    assert.equal(dom.at('p').attr.class, 'foo');
    assert.equal(dom.at('p').attr['class'], 'foo');
    assert.deepEqual(dom.at('p').attr.id, undefined);
    assert.deepEqual(Object.keys(dom.at('p').attr), ['class']);
    assert.equal(dom.at('[id]').attr.id, 'bar');
    assert.deepEqual(dom.at('[id]').attr.class, undefined);
    assert.deepEqual(Object.keys(dom.at('[id]').attr), ['id']);

    const dom2 = new DOM('<p class="foo">Foo</p>');
    dom2.at('p').attr.class += 'bar';
    dom2.at('p').attr.id = 'baz';
    assert.equal(dom2.toString(), '<p class="foobar" id="baz">Foo</p>');
    delete dom2.at('p').attr.class;
    assert.equal(dom2.toString(), '<p id="baz">Foo</p>');
  });

  await t.test('Text', () => {
    const dom = new DOM('<p>Hello Mojo<b>!</b></p>');
    assert.equal(dom.text(), '');
    assert.equal(dom.text({recursive: true}), 'Hello Mojo!');
    assert.equal(dom.at('p').text(), 'Hello Mojo');
    assert.equal(dom.at('p').text({recursive: true}), 'Hello Mojo!');
  });

  await t.test('Combinators', () => {
    const dom = new DOM(
      `
      <html>
        <head>
          <title>Foo</title>
        </head>
        <body>
          <div id="container">
            <div id="header">
              <div id="logo">Hello World</div>
              <div id="buttons">
                <p id="foo">Foo</p>
              </div>
              <div id="baz">Baz</div>
              <div id="yada">Yada</div>
            </div>
            <form>
              <div id="buttons">
                <p id="bar">Bar</p>
              </div>
            </form>
            <div id="content">More stuff</div>
          </div>
        </body>
      </html>`
    );
    assert.equal(dom.at('#container #foo').text(), 'Foo');
    assert.deepEqual(dom.at('#container > #foo'), null);
    assert.equal(dom.at('#buttons > #foo').text(), 'Foo');

    assert.equal(dom.at('#buttons ~ div').text(), 'Baz');
    assert.equal(dom.find('#buttons ~ div')[0].text(), 'Baz');
    assert.equal(dom.find('#buttons ~ div')[1].text(), 'Yada');
    assert.deepEqual(dom.find('#buttons ~ div')[2], undefined);
    assert.equal(dom.find('#buttons + div')[0].text(), 'Baz');
    assert.deepEqual(dom.find('#buttons + div')[1], undefined);

    assert.deepEqual(dom.at('#baz').matches('#buttons + div'), true);
    assert.deepEqual(dom.at('#yada').matches('#buttons + div'), false);
    assert.deepEqual(dom.at('#buttons').matches('#buttons + div'), false);
    assert.deepEqual(dom.at('#yada').matches('#buttons ~ div'), true);
    assert.deepEqual(dom.at('#baz').matches('#buttons ~ div'), true);
    assert.deepEqual(dom.at('#logo').matches('#buttons ~ div'), false);
    assert.deepEqual(dom.matches('#buttons + div'), false);
  });

  await t.test('Whitespace as descendant combinator', () => {
    const dom = new DOM('<ul> <li>Ax1</li> </ul>');
    assert.equal(dom.at('ul li').text(), 'Ax1');
    assert.equal(dom.at('ul\tli').text(), 'Ax1');
    assert.equal(dom.at('ul \tli').text(), 'Ax1');
    assert.equal(dom.at('ul\t li').text(), 'Ax1');
    assert.equal(dom.at('ul\t\tli').text(), 'Ax1');
    assert.equal(dom.at('ul\nli').text(), 'Ax1');
    assert.equal(dom.at('ul\rli').text(), 'Ax1');
    assert.equal(dom.at('ul\fli').text(), 'Ax1');

    const multi = new DOM('<ul><li>A</li><li>B</li></ul>');
    assert.deepEqual(
      multi.find('ul\tli').map(el => el.text()),
      ['A', 'B']
    );

    const child = new DOM('<ul><li>Ax1</li></ul>');
    assert.equal(child.at('ul\t>\tli').text(), 'Ax1');
    assert.equal(child.at('ul\n>\nli').text(), 'Ax1');
  });

  await t.test('HTML to XML', () => {
    const dom = new DOM('<p data-test data-two="data-two">Hello<br>Mojo!</p>');
    assert.equal(dom.at('p').text(), 'HelloMojo!');
    assert.equal(dom.toString({xml: true}), '<p data-test="data-test" data-two="data-two">Hello<br />Mojo!</p>');
    assert.equal(dom.toString(), '<p data-test data-two="data-two">Hello<br>Mojo!</p>');
  });

  await t.test('Select based on parent', () => {
    const dom = new DOM(
      `
      <body>
        <div>test1</div>
        <div><div>test2</div></div>
      </body>`
    );
    assert.equal(dom.find('body > div')[0].text(), 'test1');
    assert.equal(dom.find('body > div')[1].text(), '');
    assert.equal(dom.find('body > div')[2], undefined);
    assert.equal(dom.find('body > div > div')[0].text(), 'test2');
    assert.equal(dom.find('body > div > div')[1], undefined);
  });

  await t.test('Class and ID', () => {
    const dom = new DOM('<div id="id" class="class">a</div>');
    assert.equal(dom.at('div#id.class').text(), 'a');
  });

  await t.test('A bit of everything (basic navigation)', () => {
    const dom = new DOM(
      `
      <!doctype foo>
      <foo bar="ba&lt;z">
        test
        <simple class="working">easy</simple>
        <test foo="bar" id="test" />
        <!-- lala -->
        works well
        <![CDATA[ yada yada]]>
        <?boom lalalala ?>
        <a little bit broken>
        < very broken
        <br />
        more text
      </foo>`,
      {xml: true}
    );
    assert.equal(
      dom.toString(),
      `
      <!DOCTYPE foo>
      <foo bar="ba&lt;z">
        test
        <simple class="working">easy</simple>
        <test foo="bar" id="test" />
        <!-- lala -->
        works well
        <![CDATA[ yada yada]]>
        <?boom lalalala ?>
        <a little="little" bit="bit" broken="broken">
        &lt; very broken
        <br />
        more text
      </a></foo>`
    );
    assert.equal(
      dom.text({recursive: true}),
      `
      
      
        test
        easy
        
        
        works well
         yada yada
        
        
        < very broken
        
        more text
      `
    );

    const simple = dom.at('foo simple.working[class^="wor"]');
    assert.deepEqual(simple.root().tag, '');
    assert.deepEqual(dom.root().tag, '');
    assert.equal(simple.root().children()[0].tag, 'foo');
    assert.equal(simple.tag, 'simple');
    assert.equal(simple.attr.class, 'working');
    assert.equal(simple.text(), 'easy');
    assert.equal(simple.parent().tag, 'foo');
    assert.equal(simple.parent().attr.bar, 'ba<z');
    assert.equal(simple.parent().children()[1].tag, 'test');
    assert.equal(simple.toString(), '<simple class="working">easy</simple>');
    simple.parent().attr.bar = 'baz';
    assert.equal(simple.parent().attr.bar, 'baz');

    assert.equal(dom.at('test#test').tag, 'test');
    assert.equal(dom.at('[class$="ing"]').tag, 'simple');
    assert.equal(dom.at('[class="working"]').tag, 'simple');
    assert.equal(dom.at('[class$=ing]').tag, 'simple');
    assert.equal(dom.at('[class=working][class]').tag, 'simple');
    assert.equal(dom.at('foo > simple').next().tag, 'test');
    assert.equal(dom.at('foo > simple').next().next().tag, 'a');
    assert.deepEqual(
      dom
        .at('foo > simple')
        .following()
        .map(el => el.tag),
      ['test', 'a']
    );
    assert.equal(dom.at('foo > test').previous().tag, 'simple');
    assert.deepEqual(
      dom
        .at('foo > test')
        .preceding()
        .map(el => el.tag),
      ['simple']
    );
  });

  await t.test('Remove elements', () => {
    const dom = new DOM('<div>foo<p>lalala</p><br><i>bar</i></div>');
    dom.remove();
    dom.strip();
    assert.equal(dom.toString(), '<div>foo<p>lalala</p><br><i>bar</i></div>');
    dom.at('p').remove();
    assert.equal(dom.toString(), '<div>foo<br><i>bar</i></div>');
    dom.at('i').strip();
    assert.equal(dom.toString(), '<div>foo<br>bar</div>');
  });

  await t.test('Adding nodes', () => {
    const dom = new DOM(
      `
      <ul>
        <li>A</li>
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>`,
      {fragment: true}
    );

    dom.at('li').append('<p>A1</p>23').append(new DOM('22'));
    assert.equal(
      dom.toString(),
      `
      <ul>
        <li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>`
    );

    dom.at('li').prepend('24').prepend(new DOM('<div>A-1</div>25'));
    assert.equal(
      dom.toString(),
      `
      <ul>
        24<div>A-1</div>25<li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>`
    );
    assert.equal(dom.at('div').text(), 'A-1');
    assert.equal(dom.at('iv'), null);

    dom.prependContent('a').prependContent('lal').prependContent('la');
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1</div>25<li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>`
    );

    dom.appendContent('la').appendContent(new DOM('lal')).appendContent('a');
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1</div>25<li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>lalala`
    );

    dom.find('div').forEach(el => el.append('works'));
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1</div>works25<li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>workslalala`
    );

    dom.at('li').prependContent('A3<p>A2</p>').prependContent(new DOM('A4'));
    assert.equal(dom.at('li').text(), 'A4A3A');
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1</div>works25<li>A4A3<p>A2</p>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>workslalala`
    );

    dom.find('li')[1].appendContent('<p>C2</p>C3').appendContent(' C4').appendContent('C5');
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1</div>works25<li>A4A3<p>A2</p>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C<p>C2</p>C3 C4C5</li>
      </ul>
      <div>D</div>workslalala`
    );

    dom.at('div').appendContent(dom.at('p')).append(dom.at('ul ~ div'));
    assert.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1<p>A2</p></div><div>D</div>works25<li>A4A3<p>A2</p>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C<p>C2</p>C3 C4C5</li>
      </ul>
      <div>D</div>workslalala`
    );
  });

  await t.test('Replace elements', () => {
    const dom = new DOM('<div>foo<p>lalala</p>bar</div>');
    dom.at('p').replace('<foo>bar</foo>');
    assert.equal(dom.toString(), '<div>foo<foo>bar</foo>bar</div>');
    dom.at('foo').replace(new DOM('text'));
    assert.equal(dom.toString(), '<div>footextbar</div>');

    const dom2 = new DOM('<div>foo</div><div>bar</div>');
    dom2.find('div').forEach(el => el.replace('<p>test</p>'));
    assert.equal(dom2.toString(), '<p>test</p><p>test</p>');

    const dom3 = new DOM('<div>foo<p>lalala</p>bar</div>');
    assert.equal(dom3.at('div').content(), 'foo<p>lalala</p>bar');
    dom3.at('p').replace('♥');
    assert.equal(dom3.toString(), '<div>foo♥bar</div>');
    assert.equal(dom3.at('div').content(), 'foo♥bar');

    const dom4 = new DOM('<div>foo<p>lalala</p>bar</div>');
    dom4.at('p').replace('');
    assert.equal(dom4.toString(), '<div>foobar</div>');

    const dom5 = new DOM('A<div>B<p>C<b>D<i><u>E</u></i>F</b>G</p><div>H</div></div>I');
    dom5.find(':not(div):not(i):not(u)').forEach(el => el.strip());
    assert.equal(dom5.toString(), 'A<div>BCD<i><u>E</u></i>FG<div>H</div></div>I');

    const dom6 = new DOM('<div><div>A</div><div>B</div>C</div>');
    assert.equal(dom6.at('div').at('div').text(), 'A');
    dom6
      .at('div')
      .find('div')
      .forEach(el => el.strip());
    assert.equal(dom6.toString(), '<div>ABC</div>');

    const dom7 = new DOM('<div><b>♥</b></div>');
    dom7.at('div').replaceContent('<i>☃</i>');
    assert.equal(dom7.toString(), '<div><i>☃</i></div>');

    const dom8 = new DOM('<div><p><b>♥</b></p></div>');
    dom8.at('p').replaceContent(dom8.at('p'));
    assert.equal(dom8.toString(), '<div><p><p><b>♥</b></p></p></div>');

    const dom9 = new DOM('<div><p>♥</p></div>');
    dom9.at('p').replaceContent(dom9.at('div'));
    assert.equal(dom9.toString(), '<div><p><div><p>♥</p></div></p></div>');
  });

  await t.test('Pseudo-classes', () => {
    const dom = new DOM(
      `
      <form action="/foo">
        <input type="text" name="user" value="test" />
        <input type="checkbox" checked="checked" name="groovy">
        <select name="a">
            <option value="b">b</option>
            <optgroup label="c">
                <option value="d">d</option>
                <option selected="selected" value="e">E</option>
                <option value="f">f</option>
            </optgroup>
            <option value="g">g</option>
            <option selected value="h">H</option>
        </select>
        <input type="submit" value="Ok!" />
        <input type="checkbox" checked name="I">
        <p id="content">test 123</p>
        <p id="no_content"><? test ?><!-- 123 --></p>
      </form>`,
      {fragment: true}
    );

    assert.equal(dom.find(':root')[0].tag, 'form');
    assert.equal(dom.find('*:root')[0].tag, 'form');
    assert.equal(dom.find('form:root')[0].tag, 'form');
    assert.deepEqual(dom.find(':root')[1], undefined);

    assert.equal(dom.find(':checked')[0].attr.name, 'groovy');
    assert.equal(dom.find('option:checked')[0].attr.value, 'e');
    assert.equal(dom.find(':checked')[1].text(), 'E');
    assert.equal(dom.find('*:checked')[1].text(), 'E');
    assert.equal(dom.find(':checked')[2].text(), 'H');
    assert.equal(dom.find(':checked')[3].attr.name, 'I');
    assert.deepEqual(dom.find(':checked')[4], undefined);
    assert.equal(dom.find('option[selected]')[0].attr.value, 'e');
    assert.equal(dom.find('option[selected]')[1].text(), 'H');
    assert.deepEqual(dom.find('option[selected]')[2], undefined);
    assert.equal(dom.find(':checked[value="e"]')[0].text(), 'E');
    assert.equal(dom.find('*:checked[value="e"]')[0].text(), 'E');
    assert.equal(dom.find('option:checked[value="e"]')[0].text(), 'E');
    assert.equal(dom.at('optgroup option:checked[value="e"]').text(), 'E');
    assert.equal(dom.at('select option:checked[value="e"]').text(), 'E');
    assert.equal(dom.at('select :checked[value="e"]').text(), 'E');
    assert.equal(dom.at('optgroup > :checked[value="e"]').text(), 'E');
    assert.equal(dom.at('select *:checked[value="e"]').text(), 'E');
    assert.equal(dom.at('optgroup > *:checked[value="e"]').text(), 'E');
    assert.deepEqual(dom.find(':checked[value="e"]')[1], undefined);

    assert.equal(dom.find(':empty')[0].attr.name, 'user');
    assert.equal(dom.find('input:empty')[0].attr.name, 'user');
    assert.equal(dom.at(':empty[type^="ch"]').attr.name, 'groovy');
    assert.equal(dom.at('p').attr.id, 'content');
    assert.equal(dom.at('p:empty').attr.id, 'no_content');
  });

  await t.test('More pseudo-classes', () => {
    const dom = new DOM(
      `
      <ul>
        <li>A</li>
        <li>B</li>
        <li>C</li>
        <li>D</li>
        <li>E</li>
        <li>F</li>
        <li>G</li>
        <li>H</li>
      </ul>`,
      {fragment: true}
    );

    assert.deepEqual(
      dom.find('li:nth-child(even)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(   Even )').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(odd)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-child(  ODD  )').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(odd)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(even)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );

    assert.equal(dom.find(':nth-child(odd)')[0].tag, 'ul');
    assert.equal(dom.find(':nth-child(odd)')[1].text(), 'A');
    assert.equal(dom.find(':nth-child(1)')[0].tag, 'ul');
    assert.equal(dom.find(':nth-child(1)')[1].text(), 'A');
    assert.equal(dom.find(':nth-child(  1  )')[1].text(), 'A');
    assert.equal(dom.find(':nth-child(+1)')[1].text(), 'A');
    assert.equal(dom.find(':nth-last-child(odd)')[0].tag, 'ul');
    assert.equal(dom.find(':nth-last-child(odd)')[4].text(), 'H');
    assert.equal(dom.find(':nth-last-child(1)')[0].tag, 'ul');
    assert.equal(dom.find(':nth-last-child(1)')[1].text(), 'H');

    assert.deepEqual(
      dom.find('li:nth-child(2n+1)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-child(2n + 1)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(2n+1)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(even)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child( even )').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-child(2n+2)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child( 2N + 2 )').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(2n+2)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    assert.deepEqual(
      dom.find('li:nth-child(4n+1)').map(el => el.text()),
      ['A', 'E']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(4n+1)').map(el => el.text()),
      ['D', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(4n+4)').map(el => el.text()),
      ['D', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(4n+4)').map(el => el.text()),
      ['A', 'E']
    );
    assert.deepEqual(
      dom.find('li:nth-child(4n)').map(el => el.text()),
      ['D', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child( 4n )').map(el => el.text()),
      ['D', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(4n)').map(el => el.text()),
      ['A', 'E']
    );
    assert.deepEqual(
      dom.find('li:nth-child(5n-2)').map(el => el.text()),
      ['C', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child( 5n - 2 )').map(el => el.text()),
      ['C', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(5n-2)').map(el => el.text()),
      ['A', 'F']
    );
    assert.deepEqual(
      dom.find('li:nth-child(-n+3)').map(el => el.text()),
      ['A', 'B', 'C']
    );
    assert.deepEqual(
      dom.find('li:nth-child( -n + 3 )').map(el => el.text()),
      ['A', 'B', 'C']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(-n+3)').map(el => el.text()),
      ['F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(-1n+3)').map(el => el.text()),
      ['A', 'B', 'C']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(-1n+3)').map(el => el.text()),
      ['F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(3n)').map(el => el.text()),
      ['C', 'F']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(3n)').map(el => el.text()),
      ['C', 'F']
    );
    assert.deepEqual(
      dom.find('li:nth-child(3)').map(el => el.text()),
      ['C']
    );
    assert.deepEqual(
      dom.find('li:nth-last-child(+3)').map(el => el.text()),
      ['F']
    );
    assert.deepEqual(
      dom.find('li:nth-child(1n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(1n-0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(n)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(n)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(N+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    assert.deepEqual(
      dom.find('li:nth-child(N+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );

    assert.equal(dom.find('li:nth-child(0n+0)').length, 0);
    assert.equal(dom.find('li:nth-child(0)').length, 0);
    assert.equal(dom.find('li:nth-child()').length, 0);
    assert.equal(dom.find('li:nth-child(whatever)').length, 0);
  });

  await t.test('Even more pseudo-classes', () => {
    const dom = new DOM(
      `
      <ul>
        <li>A</li>
        <p>B</p>
        <li class="test ♥">C</li>
        <p>D</p>
        <li>E</li>
        <li>F</li>
        <p>G</p>
        <li>H</li>
        <li>I</li>
      </ul>
      <div>
          <div class="☃">J</div>
      </div>
      <div>
          <a href="http://mojolicious.org">Mojo!</a>
          <div class="☃">K</div>
          <a href="http://mojolicious.org">Mojolicious!</a>
      </div>`,
      {fragment: true}
    );

    assert.deepEqual(
      dom.find('li:nth-last-child(-n+2)').map(el => el.text()),
      ['H', 'I']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(odd)').map(el => el.text()),
      ['A', 'C', 'E', 'G', 'I']
    );
    assert.deepEqual(
      dom.find('li:first-child').map(el => el.text()),
      ['A']
    );
    assert.deepEqual(
      dom.find('p:first-of-type').map(el => el.text()),
      ['B']
    );
    assert.deepEqual(
      dom.find('p:last-of-type').map(el => el.text()),
      ['G']
    );
    assert.deepEqual(
      dom.find('li:last-child').map(el => el.text()),
      ['I']
    );
    assert.deepEqual(
      dom.find('li:nth-of-type(odd)').map(el => el.text()),
      ['A', 'E', 'H']
    );
    assert.deepEqual(
      dom.find('ul li:not(:first-child, :last-child)').map(el => el.text()),
      ['C', 'E', 'F', 'H']
    );
    assert.deepEqual(
      dom.find('ul li:is(:first-child, :last-child)').map(el => el.text()),
      ['A', 'I']
    );
    assert.deepEqual(
      dom.find('li:nth-last-of-type( odd )').map(el => el.text()),
      ['C', 'F', 'I']
    );
    assert.deepEqual(
      dom.find('p:nth-of-type(odd)').map(el => el.text()),
      ['B', 'G']
    );
    assert.deepEqual(
      dom.find('p:nth-last-of-type(odd)').map(el => el.text()),
      ['B', 'G']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(1)').map(el => el.text()),
      ['A']
    );
    assert.deepEqual(
      dom.find('ul :first-child').map(el => el.text()),
      ['A']
    );
    assert.deepEqual(
      dom.find('p:nth-of-type(1)').map(el => el.text()),
      ['B']
    );
    assert.deepEqual(
      dom.find('p:first-of-type').map(el => el.text()),
      ['B']
    );
    assert.deepEqual(
      dom.find('li:nth-of-type(1)').map(el => el.text()),
      ['A']
    );
    assert.deepEqual(
      dom.find('li:first-of-type').map(el => el.text()),
      ['A']
    );
    assert.deepEqual(
      dom.find('ul :nth-last-child(-n+1)').map(el => el.text()),
      ['I']
    );
    assert.deepEqual(
      dom.find('ul :last-child').map(el => el.text()),
      ['I']
    );
    assert.deepEqual(
      dom.find('p:nth-last-of-type(-n+1)').map(el => el.text()),
      ['G']
    );
    assert.deepEqual(
      dom.find('li:nth-last-of-type(-n+1)').map(el => el.text()),
      ['I']
    );
    assert.deepEqual(
      dom.find('li:last-of-type').map(el => el.text()),
      ['I']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(li)').map(el => el.text()),
      ['B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(:first-child)').map(el => el.text()),
      ['B', 'C']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(.♥)').map(el => el.text()),
      ['A', 'B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not([class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(li[class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not([class$="♥"][class^="test"])').map(el => el.text()),
      ['A', 'B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(*[class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(:nth-child(-n+2))').map(el => el.text()),
      ['C']
    );
    assert.deepEqual(
      dom.find('ul :nth-child(-n+3):not(:nth-child(1)):not(:nth-child(2))').map(el => el.text()),
      ['C']
    );
    assert.deepEqual(
      dom.find(':only-child').map(el => el.text()),
      ['J']
    );
    assert.deepEqual(
      dom.find('div :only-of-type').map(el => el.text()),
      ['J', 'K']
    );
    assert.deepEqual(
      dom.find('div:only-child').map(el => el.text()),
      ['J']
    );
    assert.deepEqual(
      dom.find('div div:only-of-type').map(el => el.text()),
      ['J', 'K']
    );
    assert.deepEqual(
      dom.find('div :nth-child(-n+2)').map(el => el.text()),
      ['J', 'Mojo!', 'K']
    );
  });

  await t.test('RSS', () => {
    const rss = `
      <?xml version="1.0" encoding="UTF-8"?>
      <rss xmlns:atom="http://www.w3.org/2005/Atom" version="2.0">
        <channel>
          <title>Test Blog</title>
          <link>http://blog.example.com</link>
          <description>lalala</description>
          <generator>Mojolicious</generator>
          <item>
            <pubDate>Mon, 12 Jul 2010 20:42:00</pubDate>
            <title>Works!</title>
            <link>http://blog.example.com/test</link>
            <guid>http://blog.example.com/test</guid>
            <description>
              <![CDATA[<p>trololololo>]]>
            </description>
            <my:extension foo:id="works" bar:id="too">
              <![CDATA[
                [awesome]]
              ]]>
            </my:extension>
          </item>
        </channel>
      </rss>`;
    const dom = new DOM(rss, {xml: true});

    assert.deepEqual(
      dom.find('*').map(el => el.tag),
      [
        'rss',
        'channel',
        'title',
        'link',
        'description',
        'generator',
        'item',
        'pubDate',
        'title',
        'link',
        'guid',
        'description',
        'my:extension'
      ]
    );
    assert.equal(dom.find('rss')[0].attr.version, '2.0');

    assert.deepEqual(
      dom
        .at('title')
        .ancestors()
        .map(el => el.tag),
      ['channel', 'rss']
    );
    assert.deepEqual(
      dom
        .at('title')
        .ancestors('channel')
        .map(el => el.tag),
      ['channel']
    );
    assert.deepEqual(
      dom
        .at('item')
        .preceding('generator, link')
        .map(el => el.tag),
      ['link', 'generator']
    );
    assert.deepEqual(
      dom
        .at('title')
        .following('generator, link')
        .map(el => el.tag),
      ['link', 'generator']
    );
    assert.deepEqual(
      dom
        .at('channel')
        .children('description, link')
        .map(el => el.tag),
      ['link', 'description']
    );

    assert.equal(dom.at('extension').attr['foo:id'], 'works');
    assert.match(dom.at('[foo\\:id]').text(), /\[awesome\]\]/);
    assert.match(dom.at('[foo\\:id="works"]').text(), /\[awesome\]\]/);
    assert.equal(dom.find('description')[1].text(), '\n              <p>trololololo>\n            ');
    assert.equal(dom.at('pubDate').text(), 'Mon, 12 Jul 2010 20:42:00');
    assert.match(dom.at('[foo\\:id*="ork"]').text(), /\[awesome\]\]/);
    assert.match(dom.at('[foo\\:id*="orks"]').text(), /\[awesome\]\]/);
    assert.match(dom.at('[foo\\:id*="work"]').text(), /\[awesome\]\]/);
    assert.match(dom.at('[foo\\:id*="or"]').text(), /\[awesome\]\]/);
    assert.equal(dom.toString(), rss);
  });

  await t.test('Links', () => {
    const dom = new DOM(
      `
      <a>A</a>
      <a href=/>B</a>
      <link rel=C>
      <link href=/ rel=D>
      <area alt=E>
      <area href=/ alt=F>
      <div href=borked>very borked</div>`,
      {fragment: true}
    );

    assert.equal(
      dom
        .find(':any-link')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );
    assert.equal(
      dom
        .find(':link')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );
    assert.equal(
      dom
        .find(':visited')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );

    assert.equal(dom.at('a:link').text(), 'B');
    assert.equal(dom.at('a:any-link').text(), 'B');
    assert.equal(dom.at('a:visited').text(), 'B');
    assert.equal(dom.at('link:any-link').attr.rel, 'D');
    assert.equal(dom.at('link:link').attr.rel, 'D');
    assert.equal(dom.at('link:visited').attr.rel, 'D');
    assert.equal(dom.at('area:link').attr.alt, 'F');
    assert.equal(dom.at('area:any-link').attr.alt, 'F');
    assert.equal(dom.at('area:visited').attr.alt, 'F');
  });

  await t.test('Unusual order', () => {
    const dom = new DOM('<a href="http://example.com" id="foo" class="bar">Ok!</a>');
    assert.equal(dom.at('a:not([href$=foo])[href^=h]').text(), 'Ok!');
    assert.deepEqual(dom.at('a:not([href$=example.com])[href^=h]'), null);
    assert.equal(dom.at('a[href^=h]#foo.bar').text(), 'Ok!');
    assert.deepEqual(dom.at('a[href^=h]#foo.baz'), null);
    assert.equal(dom.at('a[href^=h]#foo:not(b)').text(), 'Ok!');
    assert.deepEqual(dom.at('a[href^=h]#foo:not(a)'), null);
    assert.equal(dom.at('[href^=h].bar:not(b)[href$=m]#foo').text(), 'Ok!');
    assert.deepEqual(dom.at('[href^=h].bar:not(b)[href$=m]#bar'), null);
    assert.equal(dom.at(':not(b)#foo#foo').text(), 'Ok!');
    assert.deepEqual(dom.at(':not(b)#foo#bar'), null);
    assert.equal(dom.at('*:not([href^=h]#foo#bar)').text(), 'Ok!');
    assert.deepEqual(dom.at('*:not([href^=h]#foo#foo)'), null);

    assert.deepEqual(dom.at(':is(b)#foo#foo'), null);
    assert.equal(dom.at(':is(#foo):not(b).bar').text(), 'Ok!');
    assert.deepEqual(dom.at(':is(#foo):is(b).bar'), null);
    assert.deepEqual(dom.at('*:is([href^=h]#foo#bar)'), null);
    assert.equal(dom.at('*:is([href^=h]#foo#foo)').text(), 'Ok!');
  });

  await t.test('Text matching', () => {
    const dom = new DOM(
      `
      <p>Zero</p>
      <div>
        <p>One&lt;Two&gt;</p>
        <div>Two<!-- Three -->Four</div>
        <p>Five Six<a href="#">Seven</a>Eight</p>
      </div>`,
      {fragment: true}
    );

    assert.equal(dom.at(':text(ero)').text(), 'Zero');
    assert.equal(dom.at(':text(Zero)').text(), 'Zero');
    assert.equal(dom.at('p:text(Zero)').text(), 'Zero');
    assert.deepEqual(dom.at('div:text(Zero)'), null);
    assert.equal(dom.at('p:text(w)').text(), 'One<Two>');
    assert.equal(dom.at(':text(<Two>)').text(), 'One<Two>');
    assert.equal(dom.at(':text(Sev)').text(), 'Seven');
    assert.equal(dom.at(':text(/^Seven$/)').text(), 'Seven');
    assert.equal(dom.at('p a:text(even)').text(), 'Seven');
    assert.equal(dom.at(':text(v) :text(e)').text(), 'Seven');
    assert.equal(dom.at(':text(eight)').text({recursive: true}), 'Five SixSevenEight');
    assert.equal(dom.at(':text(/Ei.ht/)').text({recursive: true}), 'Five SixSevenEight');
    assert.equal(dom.at(':text(/ei.ht/i)').text({recursive: true}), 'Five SixSevenEight');
    assert.equal(dom.at(':text(/zero/i)').text(), 'Zero');
    assert.equal(dom.at(':text(/z\\w+/i)').text(), 'Zero');
    assert.deepEqual(dom.at(':text(v) :text(x)'), null);
    assert.deepEqual(dom.at('div:text(x)'), null);
    assert.deepEqual(dom.at(':text(three)'), null);
    assert.deepEqual(dom.at(':text(/three/)'), null);
    assert.deepEqual(dom.at(':text(/zero/)'), null);
  });

  await t.test('Wrap elements', () => {
    const dom = new DOM('<a>Test</a>', {xml: true});

    assert.equal(`${dom}`, '<a>Test</a>');
    dom.at('a').wrap('<b></b>');
    assert.equal(dom.toString(), '<b><a>Test</a></b>');
    dom.at('a').wrap('C<c><d>D</d><e>E</e></c>F');
    assert.equal(dom.toString(), '<b>C<c><d>D<a>Test</a></d><e>E</e></c>F</b>');

    dom.at('b').wrap(DOM.newTag('i'));
    assert.equal(dom.toString(), '<i><b>C<c><d>D<a>Test</a></d><e>E</e></c>F</b></i>');
  });

  await t.test('Wrap content', () => {
    const dom = new DOM('<a>Test</a>', {xml: true});

    assert.equal(`${dom}`, '<a>Test</a>');
    dom.wrapContent('<b></b>');
    assert.equal(dom.toString(), '<b><a>Test</a></b>');
    dom.at('a').wrapContent('1<e c="d"></e>');
    assert.equal(dom.toString(), '<b><a>1<e c="d">Test</e></a></b>');
    dom.at('a').wrapContent('C<c><d>D</d><e>E</e></c>F');
    assert.equal(dom.toString(), '<b><a>C<c><d>1<e c="d">Test</e>D</d><e>E</e></c>F</a></b>');

    dom.at('b').wrapContent(DOM.newTag('i'));
    assert.equal(dom.toString(), '<b><i><a>C<c><d>1<e c="d">Test</e>D</d><e>E</e></c>F</a></i></b>');
  });

  await t.test('Unicode and escaped selectors', () => {
    const dom = new DOM('<html><div id="☃x">Snowman</div><div class="x ♥">Heart</div></html>');

    assert.equal(dom.at('#\\n\\002603x').text(), 'Snowman');
    assert.equal(dom.at('#\\2603 x').text(), 'Snowman');
    assert.equal(dom.at('#\\n\\2603 x').text(), 'Snowman');
    assert.equal(dom.at('[id="\\n\\2603 x"]').text(), 'Snowman');
    assert.equal(dom.at('[id="\\n\\002603x"]').text(), 'Snowman');
    assert.equal(dom.at('[id="\\2603 x"]').text(), 'Snowman');
    assert.equal(dom.at('html #\\n\\002603x').text(), 'Snowman');
    assert.equal(dom.at('html #\\2603 x').text(), 'Snowman');
    assert.equal(dom.at('html #\\n\\2603 x').text(), 'Snowman');
    assert.equal(dom.at('html [id="\\n\\2603 x"]').text(), 'Snowman');
    assert.equal(dom.at('html [id="\\n\\002603x"]').text(), 'Snowman');
    assert.equal(dom.at('html [id="\\2603 x"]').text(), 'Snowman');
    assert.equal(dom.at('#☃x').text(), 'Snowman');
    assert.equal(dom.at('div#☃x').text(), 'Snowman');
    assert.equal(dom.at('html div#☃x').text(), 'Snowman');
    assert.equal(dom.at('[id^="☃"]').text(), 'Snowman');
    assert.equal(dom.at('div[id^="☃"]').text(), 'Snowman');
    assert.equal(dom.at('html div[id^="☃"]').text(), 'Snowman');
    assert.equal(dom.at('html > div[id^="☃"]').text(), 'Snowman');
    assert.equal(dom.at('[id^=☃]').text(), 'Snowman');
    assert.equal(dom.at('div[id^=☃]').text(), 'Snowman');
    assert.equal(dom.at('html div[id^=☃]').text(), 'Snowman');
    assert.equal(dom.at('html > div[id^=☃]').text(), 'Snowman');
    assert.equal(dom.at('.\\n\\002665').text(), 'Heart');
    assert.equal(dom.at('.\\2665').text(), 'Heart');
    assert.equal(dom.at('html .\\n\\002665').text(), 'Heart');
    assert.equal(dom.at('html .\\2665').text(), 'Heart');
    assert.equal(dom.at('html [class$="\\n\\002665"]').text(), 'Heart');
    assert.equal(dom.at('html [class$="\\2665"]').text(), 'Heart');
    assert.equal(dom.at('[class$="\\n\\002665"]').text(), 'Heart');
    assert.equal(dom.at('[class$="\\2665"]').text(), 'Heart');
    assert.equal(dom.at('.x').text(), 'Heart');
    assert.equal(dom.at('html .x').text(), 'Heart');
    assert.equal(dom.at('.♥').text(), 'Heart');
    assert.equal(dom.at('html .♥').text(), 'Heart');
    assert.equal(dom.at('div.♥').text(), 'Heart');
    assert.equal(dom.at('html div.♥').text(), 'Heart');
    assert.equal(dom.at('[class$="♥"]').text(), 'Heart');
    assert.equal(dom.at('div[class$="♥"]').text(), 'Heart');
    assert.equal(dom.at('html div[class$="♥"]').text(), 'Heart');
    assert.equal(dom.at('html > div[class$="♥"]').text(), 'Heart');
    assert.equal(dom.at('[class$=♥]').text(), 'Heart');
    assert.equal(dom.at('div[class$=♥]').text(), 'Heart');
    assert.equal(dom.at('html div[class$=♥]').text(), 'Heart');
    assert.equal(dom.at('html > div[class$=♥]').text(), 'Heart');
    assert.equal(dom.at('[class~="♥"]').text(), 'Heart');
    assert.equal(dom.at('div[class~="♥"]').text(), 'Heart');
    assert.equal(dom.at('html div[class~="♥"]').text(), 'Heart');
    assert.equal(dom.at('html > div[class~="♥"]').text(), 'Heart');
    assert.equal(dom.at('[class~=♥]').text(), 'Heart');
    assert.equal(dom.at('div[class~=♥]').text(), 'Heart');
    assert.equal(dom.at('html div[class~=♥]').text(), 'Heart');
    assert.equal(dom.at('html > div[class~=♥]').text(), 'Heart');
    assert.equal(dom.at('[class~="x"]').text(), 'Heart');
    assert.equal(dom.at('div[class~="x"]').text(), 'Heart');
    assert.equal(dom.at('html div[class~="x"]').text(), 'Heart');
    assert.equal(dom.at('html > div[class~="x"]').text(), 'Heart');
    assert.equal(dom.at('[class~=x]').text(), 'Heart');
    assert.equal(dom.at('div[class~=x]').text(), 'Heart');
    assert.equal(dom.at('html div[class~=x]').text(), 'Heart');
    assert.equal(dom.at('html > div[class~=x]').text(), 'Heart');
  });

  await t.test('Generate selector', () => {
    const dom = new DOM(
      `
      <html>
        <head>
          <title>Test</title>
        </head>
        <body>
          <p id="a">A</p>
          <p id="b">B</p>
          <p id="c">C</p>
          <p id="d">D</p>
        </body>
      <html>`
    );

    assert.deepEqual(dom.selector(), null);
    assert.equal(dom.at('#a').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(1)');
    assert.equal(dom.at(dom.at('#a').selector()).text(), 'A');
    assert.equal(dom.at('#b').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(2)');
    assert.equal(dom.at(dom.at('#b').selector()).text(), 'B');
    assert.equal(dom.at('#c').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(3)');
    assert.equal(dom.at(dom.at('#c').selector()).text(), 'C');
    assert.equal(dom.at('#d').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(4)');
    assert.equal(dom.at(dom.at('#d').selector()).text(), 'D');
    assert.equal(dom.at('title').selector(), 'html:nth-child(1) > head:nth-child(1) > title:nth-child(1)');
    assert.equal(dom.at(dom.at('title').selector()).text(), 'Test');
    assert.equal(dom.at('html').selector(), 'html:nth-child(1)');
  });

  await t.test('Form values', () => {
    const dom = new DOM(
      `
      <form action="/foo">
        <p>Test</p>
        <input type="text" name="a" value="A" />
        <input type="checkbox" name="q">
        <input type="checkbox" checked name="b" value="B">
        <input type="radio" name="r">
        <input type="radio" checked name="c" value="C">
        <input name="s">
        <input type="checkbox" name="t" value="">
        <input type=text name="u">
        <select multiple name="f">
          <option value="F">G</option>
          <optgroup>
            <option>H</option>
            <option selected>I</option>
            <option selected disabled>V</option>
          </optgroup>
          <option value="J" selected>K</option>
          <optgroup disabled>
            <option selected>I2</option>
          </optgroup>
        </select>
        <select name="n"><option>N</option></select>
        <select multiple name="q"><option>Q</option></select>
        <select name="y" disabled>
          <option selected>Y</option>
        </select>
        <select name="d">
          <option selected>R</option>
          <option selected>D</option>
        </select>
        <textarea name="m">M</textarea>
        <button name="o" value="O">No!</button>
        <input type="submit" name="p" value="P" />
      </form>`,
      {fragment: true}
    );

    assert.deepEqual(dom.at('p').val(), undefined);
    assert.equal(dom.at('input').val(), 'A');
    assert.equal(dom.at('input:checked').val(), 'B');
    assert.equal(dom.at('input:checked[type=radio]').val(), 'C');
    assert.deepEqual(dom.at('select').val(), ['I', 'J']);
    assert.equal(dom.at('select option').val(), 'F');
    assert.equal(dom.at('select optgroup option:not([selected])').val(), 'H');
    assert.equal(dom.find('select')[1].at('option').val(), 'N');
    assert.deepEqual(dom.find('select')[1].val(), undefined);
    assert.deepEqual(dom.find('select')[2].val(), null);
    assert.equal(dom.find('select')[2].at('option').val(), 'Q');
    assert.equal(dom.at('select[disabled]').val(), 'Y');
    assert.equal(dom.find('select')[4].val(), 'D');
    assert.equal(dom.find('select')[4].at('option').val(), 'R');
    assert.equal(dom.at('textarea').val(), 'M');
    assert.equal(dom.at('button').val(), 'O');
    assert.equal(dom.at('form').find('input')[8].val(), 'P');
    assert.equal(dom.at('input[name=q]').val(), 'on');
    assert.equal(dom.at('input[name=r]').val(), 'on');
    assert.deepEqual(dom.at('input[name=s]').val(), undefined);
    assert.equal(dom.at('input[name=t]').val(), '');
    assert.deepEqual(dom.at('input[name=u]').val(), undefined);
  });

  await t.test('Namespaces', () => {
    const dom = new DOM(
      `
      <?xml version="1.0"?>
      <bk:book xmlns='uri:default-ns'
              xmlns:bk='uri:book-ns'
              xmlns:isbn='uri:isbn-ns'>
        <bk:title>Programming Perl</bk:title>
        <comment>rocks!</comment>
        <nons xmlns=''>
          <section>Nothing</section>
        </nons>
        <meta xmlns='uri:meta-ns'>
          <isbn:number>978-0596000271</isbn:number>
        </meta>
      </bk:book>`,
      {xml: true}
    );

    assert.deepEqual(dom.namespace(), null);
    assert.equal(dom.at('book comment').namespace(), 'uri:default-ns');
    assert.equal(dom.at('book comment').text(), 'rocks!');
    assert.equal(dom.at('book nons section').namespace(), '');
    assert.equal(dom.at('book nons section').text(), 'Nothing');
    assert.equal(dom.at('book meta number').namespace(), 'uri:isbn-ns');
    assert.equal(dom.at('book meta number').text(), '978-0596000271');
    assert.equal(dom.children('book')[0].attr.xmlns, 'uri:default-ns');
    assert.deepEqual(dom.children('k:book')[0], undefined);
    assert.deepEqual(dom.children('ook')[0], undefined);
    assert.deepEqual(dom.at('k:book'), null);
    assert.deepEqual(dom.at('ook'), null);
    assert.deepEqual(dom.at('[bk]'), null);
    assert.deepEqual(dom.at('[k]'), null);
    assert.equal(dom.at('number').ancestors('meta')[0].attr.xmlns, 'uri:meta-ns');
    assert.deepEqual(dom.at('nons').matches('book > nons'), true);
    assert.deepEqual(dom.at('title').matches('book > nons > section'), false);
  });

  await t.test('Yadis', () => {
    const dom = new DOM(
      `
      <?xml version="1.0" encoding="UTF-8"?>
      <XRDS xmlns="xri://$xrds">
        <XRD xmlns="xri://$xrd*($v*2.0)">
          <Service>
            <Type>http://o.r.g/sso/2.0</Type>
          </Service>
          <Service>
            <Type>http://o.r.g/sso/1.0</Type>
          </Service>
        </XRD>
      </XRDS>`,
      {xml: true}
    );

    assert.equal(dom.at('XRDS').namespace(), 'xri://$xrds');
    assert.equal(dom.at('XRD').namespace(), 'xri://$xrd*($v*2.0)');
    const service = dom.find('XRDS XRD Service');
    assert.equal(service[0].at('Type').text(), 'http://o.r.g/sso/2.0');
    assert.equal(service[0].namespace(), 'xri://$xrd*($v*2.0)');
    assert.equal(service[1].at('Type').text(), 'http://o.r.g/sso/1.0');
    assert.equal(service[1].namespace(), 'xri://$xrd*($v*2.0)');
    assert.deepEqual(service[2], undefined);
    assert.equal(service.length, 2);
  });

  await t.test('Yadis (roundtrip with namespace)', () => {
    const yadis = `
    <?xml version="1.0" encoding="UTF-8"?>
    <xrds:XRDS xmlns="xri://$xrd*($v*2.0)" xmlns:xrds="xri://$xrds">
      <XRD>
        <Service>
          <Type>http://o.r.g/sso/3.0</Type>
        </Service>
        <xrds:Service>
          <Type>http://o.r.g/sso/4.0</Type>
        </xrds:Service>
      </XRD>
      <XRD>
        <Service>
          <Type test="23">http://o.r.g/sso/2.0</Type>
        </Service>
        <Service>
          <Type Test="23" test="24">http://o.r.g/sso/1.0</Type>
        </Service>
      </XRD>
    </xrds:XRDS>`;
    const dom = new DOM(yadis, {xml: true});

    assert.equal(dom.at('XRDS').namespace(), 'xri://$xrds');
    assert.equal(dom.at('XRD').namespace(), 'xri://$xrd*($v*2.0)');
    const service = dom.find('XRDS XRD Service');
    assert.equal(service[0].at('Type').text(), 'http://o.r.g/sso/3.0');
    assert.equal(service[0].namespace(), 'xri://$xrd*($v*2.0)');
    assert.equal(service[1].at('Type').text(), 'http://o.r.g/sso/4.0');
    assert.equal(service[1].namespace(), 'xri://$xrds');
    assert.equal(service[2].at('Type').text(), 'http://o.r.g/sso/2.0');
    assert.equal(service[2].namespace(), 'xri://$xrd*($v*2.0)');
    assert.equal(service[3].at('Type').text(), 'http://o.r.g/sso/1.0');
    assert.equal(service[3].namespace(), 'xri://$xrd*($v*2.0)');
    assert.deepEqual(service[4], undefined);
    assert.equal(service.length, 4);
    assert.equal(dom.at('[Test="23"]').text(), 'http://o.r.g/sso/1.0');
    assert.equal(dom.at('[test="23"]').text(), 'http://o.r.g/sso/2.0');
    assert.equal(dom.toString(), yadis);
  });

  await t.test('Create tags', () => {
    assert.equal(DOM.newTag('p', {}, 'Test').toString(), '<p>Test</p>');
    assert.equal(DOM.newTag('p', 'Test').toString(), '<p>Test</p>');
    assert.equal(
      DOM.newTag('p', new SafeString(DOM.newTag('i', 'Tes&t').toString())).toString(),
      '<p><i>Tes&amp;t</i></p>'
    );
    assert.equal(DOM.newTag('div').toString(), '<div></div>');
    assert.equal(DOM.newTag('div', {id: 'foo', class: 'bar baz'}).toString(), '<div id="foo" class="bar baz"></div>');
    assert.equal(
      DOM.newTag('div', {id: 'f&oo'}, new SafeString(DOM.newTag('i', {}, 'I ♥ Mojo&!').toString())).toString(),
      '<div id="f&amp;oo"><i>I ♥ Mojo&amp;!</i></div>'
    );

    assert.equal(DOM.newTag('input', {type: 'checkbox', checked: ''}).toString(), '<input type="checkbox" checked>');
    assert.equal(DOM.newTag('input', {type: 'checkbox', checked: true}).toString(), '<input type="checkbox" checked>');
    assert.equal(DOM.newTag('input', {type: 'checkbox', checked: false}).toString(), '<input type="checkbox">');
    assert.equal(
      DOM.newTag('input', {type: 'checkbox', checked: 'checked'}).toString(),
      '<input type="checkbox" checked="checked">'
    );

    assert.equal(DOM.newTag('area').toString(), '<area>');
    assert.equal(DOM.newTag('base').toString(), '<base>');
    assert.equal(DOM.newTag('br').toString(), '<br>');
    assert.equal(DOM.newTag('col').toString(), '<col>');
    assert.equal(DOM.newTag('embed').toString(), '<embed>');
    assert.equal(DOM.newTag('hr').toString(), '<hr>');
    assert.equal(DOM.newTag('img').toString(), '<img>');
    assert.equal(DOM.newTag('input').toString(), '<input>');
    assert.equal(DOM.newTag('keygen').toString(), '<keygen>');
    assert.equal(DOM.newTag('link').toString(), '<link>');
    assert.equal(DOM.newTag('menuitem').toString(), '<menuitem>');
    assert.equal(DOM.newTag('meta').toString(), '<meta>');
    assert.equal(DOM.newTag('param').toString(), '<param>');
    assert.equal(DOM.newTag('source').toString(), '<source>');
    assert.equal(DOM.newTag('track').toString(), '<track>');
    assert.equal(DOM.newTag('wbr').toString(), '<wbr>');

    assert.equal(DOM.newTag('base').toString({xml: true}), '<base></base>');
    assert.equal(DOM.newTag('link').toString({xml: true}), '<link></link>');

    assert.equal(
      DOM.newTag('div', {data: {'f-o-o': 'bar', baz: 'yada'}}).toString(),
      '<div data-f-o-o="bar" data-baz="yada"></div>'
    );
    assert.equal(
      DOM.newTag('div', {data: {foo: 'bar', baz: 'yada'}, class: 'test'}, 'Hello World!').toString(),
      '<div data-foo="bar" data-baz="yada" class="test">Hello World!</div>'
    );
    assert.equal(
      DOM.newTag('div', {data: 'test'}, 'Hello World!').toString({xml: true}),
      '<div data="test">Hello World!</div>'
    );
    assert.equal(
      DOM.newTag('div', {'data-one': 'One', 'data-two': 'Two'}, 'Hello World!').toString({xml: true}),
      '<div data-one="One" data-two="Two">Hello World!</div>'
    );
    assert.equal(
      DOM.newTag('div', {'data-one': 'One', data: {two: 'Two'}}, 'Hello World!').toString({xml: true}),
      '<div data-one="One" data-two="Two">Hello World!</div>'
    );

    assert.equal(DOM.newTag('input', {min: 0, max: 2.5}).toString(), '<input min="0" max="2.5">');
    assert.equal(
      DOM.newTag('p', {title: new SafeString('<"I ♥ Mojo">')}).toString(),
      '<p title="&lt;&quot;I ♥ Mojo&quot;&gt;"></p>'
    );
  });

  await t.test('Script tag', () => {
    const dom = new DOM(`<script charset="utf-8">alert('lalala');</script>`);
    assert.equal(dom.at('script').text(), `alert('lalala');`);
    assert.equal(dom.toString(), `<script charset="utf-8">alert('lalala');</script>`);
  });

  await t.test('Raw text elements', () => {
    for (const tag of ['iframe', 'noembed', 'noframes', 'xmp']) {
      const html = `<div>a<${tag}><p>&lt;b</p></${tag}>c</div>`;
      const dom = new DOM(html);
      assert.equal(dom.find('p').length, 0);
      assert.equal(dom.at(tag).text(), '<p>&lt;b</p>');
      assert.equal(dom.at('div').text({recursive: true}), 'a<p>&lt;b</p>c');
      assert.equal(dom.toString(), html);
      dom.at(tag).strip();
      assert.equal(dom.toString(), '<div>a&lt;p&gt;&amp;lt;b&lt;/p&gt;c</div>');
      assert.equal(new DOM(html, {xml: true}).at('p').text(), '<b');
    }
  });

  await t.test('Script tag with HTML comment containing nested script tags', () => {
    const dom = new DOM(`<script> console.log("<!--"); </script>`);
    assert.equal(dom.at('script').text(), ` console.log("<!--"); `);

    const dom2 = new DOM(`<script> console.log("<!-- <script> -->"); </script>`);
    assert.equal(dom2.at('script').text(), ` console.log("<!-- <script> -->"); `);

    const dom3 = new DOM(`<script> console.log("<!-- <script> </script>"); </script>`);
    assert.equal(dom3.at('script').text(), ` console.log("<!-- <script> </script>"); `);

    const dom4 = new DOM(`<script> console.log("<!-- <script> </script> -->"); </script>`);
    assert.equal(dom4.at('script').text(), ` console.log("<!-- <script> </script> -->"); `);
  });

  await t.test('Script tag with HTML comment containing stray characters', () => {
    const dom = new DOM('<script>/* <!-- <foo --> */</script>');
    assert.equal(dom.at('script').text(), '/* <!-- <foo --> */');

    const dom2 = new DOM('<script>/* <!-- a-b --> */</script>');
    assert.equal(dom2.at('script').text(), '/* <!-- a-b --> */');
  });

  await t.test('HTML5 (unquoted values)', () => {
    const dom = new DOM('<div id = test foo ="bar" class=tset bar=/baz/ value baz=//>works</div>');
    assert.equal(dom.at('#test').text(), 'works');
    assert.equal(dom.toString(), '<div id="test" foo="bar" class="tset" bar="/baz/" value baz="//">works</div>');
  });

  await t.test('HTML1 (single quotes, uppercase tags and whitespace in attributes)', () => {
    const dom = new DOM(`<DIV id = 'test' foo ='bar' class= "tset">works</DIV>`);
    assert.equal(dom.at('#test').text(), 'works');
    assert.equal(dom.toString(), '<div id="test" foo="bar" class="tset">works</div>');
  });

  await t.test('Looks remotely like HTML', () => {
    const dom = new DOM('<!DOCTYPE H "-/W/D HT 4/E">☃<title class=test>♥</title>☃');
    assert.equal(dom.at('title').text(), '♥');
    assert.equal(dom.toString(), '<!DOCTYPE H "-/W/D HT 4/E">☃<title class="test">♥</title>☃');
  });

  await t.test('Markup characters in attribute values', () => {
    const dom = new DOM(`<div id="<a>" \n test='='>Test<div id='><' /></div>`);
    assert.equal(dom.at('[id="<a>"]').text(), 'Test');
    assert.equal(dom.toString(), '<div id="&lt;a&gt;" test="=">Test<div id="&gt;&lt;"></div></div>');
  });

  await t.test('Empty attributes', () => {
    const dom = new DOM(`<div test="" test2='' />`);
    assert.equal(dom.at('div').attr.test, '');
    assert.equal(dom.at('div').attr.test2, '');
    assert.equal(dom.toString(), '<div test test2></div>');
  });

  await t.test('Multi-line attribute', () => {
    const dom = new DOM('<div class="line1\nline2" />');
    assert.equal(dom.at('.line1').tag, 'div');
    assert.equal(dom.toString(), '<div class="line1\nline2"></div>');
  });

  await t.test('Entities in attributese', () => {
    const dom = new DOM('<a href="/?foo&lt=bar"></a>');
    assert.equal(dom.at('a').attr.href, '/?foo&lt=bar');
    assert.equal(dom.toString(), '<a href="/?foo&amp;lt=bar"></a>');
  });

  await t.test('Whitespaces before closing bracket', () => {
    const dom = new DOM('<div >content</div>');
    assert.equal(dom.at('div').text(), 'content');
    assert.equal(dom.toString(), '<div>content</div>');
  });

  await t.test('Whitespaces before closing bracket', () => {
    const dom = new DOM(`
    <html>
      <head>
        <title>foo</title>
      <body>bar`);
    assert.equal(dom.at('html > head > title').text(), 'foo');
    assert.equal(dom.at('html > body').text(), 'bar');
  });

  await t.test('Auto-close tag', () => {
    const dom = new DOM('<p><div />');
    assert.equal(dom.toString(), '<p></p><div></div>');
  });

  await t.test('No auto-close in scope', () => {
    const dom = new DOM('<p><svg><div /></svg>');
    assert.equal(dom.toString(), '<p><svg><div></div></svg></p>');

    const dom2 = new DOM('<p><math><div /></math>');
    assert.equal(dom2.toString(), '<p><math><div></div></math></p>');
  });

  await t.test('Auto-close scope', () => {
    const dom = new DOM('<p><svg></p>');
    assert.equal(dom.toString(), '<p><svg></svg></p>');

    const dom2 = new DOM('<p><math>');
    assert.equal(dom2.toString(), '<p><math></math></p>');
  });

  await t.test('image', () => {
    const dom = new DOM('<image src="foo.png">test');
    assert.equal(dom.at('img').attr.src, 'foo.png');
    assert.equal(dom.toString(), '<img src="foo.png">test');
  });

  await t.test('title', () => {
    const dom = new DOM('<title> <p>test&lt;</title>');
    assert.equal(dom.at('title').text(), ' <p>test<');
    assert.equal(dom.toString(), '<title> &lt;p&gt;test&lt;</title>');

    const dom2 = new DOM('<title>&lt;/title&gt;&lt;img src=x onerror=alert(1)&gt;</title>');
    assert.equal(dom2.at('title').text(), '</title><img src=x onerror=alert(1)>');
    assert.equal(dom2.toString(), '<title>&lt;/title&gt;&lt;img src=x onerror=alert(1)&gt;</title>');
  });

  await t.test('textarea', () => {
    const dom = new DOM('<textarea id="a"> <p>test&lt;</textarea>');
    assert.equal(dom.at('textarea').text(), ' <p>test<');
    assert.equal(dom.toString(), '<textarea id="a"> &lt;p&gt;test&lt;</textarea>');

    const dom2 = new DOM('<textarea>&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;</textarea>');
    assert.equal(dom2.at('textarea').text(), '</textarea><script>alert(1)</script>');
    assert.equal(dom2.toString(), '<textarea>&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;</textarea>');
  });

  await t.test('Optional "li" tags', () => {
    const dom = new DOM(`
    <ul>
      <li>
        <ol>
          <li>F
          <li>G
        </ol>
      <li>A</li>
      <LI>B
      <li>C</li>
      <li>D
      <li>E
    </ul>`);

    assert.equal(dom.find('ul > li > ol > li')[0].text(), 'F\n          ');
    assert.equal(dom.find('ul > li > ol > li')[1].text(), 'G\n        ');
    assert.equal(dom.find('ul > li')[1].text(), 'A');
    assert.equal(dom.find('ul > li')[2].text(), 'B\n      ');
    assert.equal(dom.find('ul > li')[3].text(), 'C');
    assert.equal(dom.find('ul > li')[4].text(), 'D\n      ');
    assert.equal(dom.find('ul > li')[5].text(), 'E\n    ');
  });

  await t.test('Optional "p" tag', () => {
    const dom = new DOM(`
    <div>
      <p>A</p>
      <P>B
      <p>C</p>
      <p>D<div>X</div>
      <p>E<img src="foo.png">
      <p>F<br>G
      <p>H
    </div>`);

    assert.equal(dom.find('div > p')[0].text(), 'A');
    assert.equal(dom.find('div > p')[1].text(), 'B\n      ');
    assert.equal(dom.find('div > p')[2].text(), 'C');
    assert.equal(dom.find('div > p')[3].text(), 'D');
    assert.equal(dom.find('div > p')[4].text(), 'E\n      ');
    assert.equal(dom.find('div > p')[5].text(), 'FG\n      ');
    assert.equal(dom.find('div > p')[6].text(), 'H\n    ');
    assert.equal(dom.find('div > p > p').length, 0);
    assert.equal(dom.at('div > p > img').attr.src, 'foo.png');
    assert.equal(dom.at('div > div').text(), 'X');
  });

  await t.test('Optional "dt" and "dd" tags', () => {
    const dom = new DOM(`
    <dl>
      <dt>A</dt>
      <DD>B
      <dt>C</dt>
      <dd>D
      <dt>E
      <dd>F
    </dl>`);
    assert.equal(dom.find('dl > dt')[0].text(), 'A');
    assert.equal(dom.find('dl > dd')[0].text(), 'B\n      ');
    assert.equal(dom.find('dl > dt')[1].text(), 'C');
    assert.equal(dom.find('dl > dd')[1].text(), 'D\n      ');
    assert.equal(dom.find('dl > dt')[2].text(), 'E\n      ');
    assert.equal(dom.find('dl > dd')[2].text(), 'F\n    ');
  });

  await t.test('Optional "rp" and "rt" tags', () => {
    const dom = new DOM(`
    <ruby>
      <rp>A</rp>
      <RT>B
      <rp>C</rp>
      <rt>D
      <rp>E
      <rt>F
    </ruby>`);

    assert.equal(dom.find('ruby > rp')[0].text(), 'A');
    assert.equal(dom.find('ruby > rt')[0].text(), 'B\n      ');
    assert.equal(dom.find('ruby > rp')[1].text(), 'C');
    assert.equal(dom.find('ruby > rt')[1].text(), 'D\n      ');
    assert.equal(dom.find('ruby > rp')[2].text(), 'E\n      ');
    assert.equal(dom.find('ruby > rt')[2].text(), 'F\n    ');
  });

  await t.test('Optional "optgroup" and "option" tags', () => {
    const dom = new DOM(`
    <div>
      <optgroup>A
        <option id="foo">B
        <option>C</option>
        <option>D
      <OPTGROUP>E
        <option>F
      <optgroup>G
        <option>H
    </div>`);

    assert.equal(dom.find('div > optgroup')[0].text(), 'A\n        \n        ');
    assert.equal(dom.find('div > optgroup > #foo')[0].text(), 'B\n        ');
    assert.equal(dom.find('div > optgroup > option')[1].text(), 'C');
    assert.equal(dom.find('div > optgroup > option')[2].text(), 'D\n      ');
    assert.equal(dom.find('div > optgroup')[1].text(), 'E\n        ');
    assert.equal(dom.find('div > optgroup > option')[3].text(), 'F\n      ');
    assert.equal(dom.find('div > optgroup')[2].text(), 'G\n        ');
    assert.equal(dom.find('div > optgroup > option')[4].text(), 'H\n    ');
  });

  await t.test('Optional "colgroup" tag', () => {
    const dom = new DOM(`
    <table>
      <col id=morefail>
      <col id=fail>
      <colgroup>
        <col id=foo>
        <col class=foo>
      <colgroup>
        <col id=bar>
    </table>`);

    assert.equal(dom.find('table > col')[0].attr.id, 'morefail');
    assert.equal(dom.find('table > col')[1].attr.id, 'fail');
    assert.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    assert.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    assert.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');
  });

  await t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', () => {
    const dom = new DOM(`
    <table>
      <thead>
        <tr>
          <th>A</th>
          <th>D
      <tfoot>
        <tr>
          <td>C
      <tbody>
        <tr>
          <td>B
    </table>`);

    assert.equal(dom.at('table > thead > tr > th').text(), 'A');
    assert.equal(dom.find('table > thead > tr > th')[1].text(), 'D\n      ');
    assert.equal(dom.at('table > tbody > tr > td').text(), 'B\n    ');
    assert.equal(dom.at('table > tfoot > tr > td').text(), 'C\n      ');
  });

  await t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', () => {
    const dom = new DOM(`
    <table>
      <col id=morefail>
      <col id=fail>
      <colgroup>
        <col id=foo />
        <col class=foo>
      <colgroup>
        <col id=bar>
      </colgroup>
      <thead>
        <tr>
          <th>A</th>
          <th>D
      <tbody>
        <tr>
          <td>B
      <tbody>
        <tr>
          <td>E
    </table>`);

    assert.equal(dom.find('table > col')[0].attr.id, 'morefail');
    assert.equal(dom.find('table > col')[1].attr.id, 'fail');
    assert.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    assert.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    assert.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');
    assert.equal(dom.at('table > thead > tr > th').text(), 'A');
    assert.equal(dom.find('table > thead > tr > th')[1].text(), 'D\n      ');
    assert.equal(dom.at('table > tbody > tr > td').text(), 'B\n      ');
    assert.equal(
      dom
        .find('table > tbody > tr > td')
        .map(el => el.text())
        .join('\n'),
      'B\n      \nE\n    '
    );
  });

  await t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', () => {
    const dom = new DOM(`
    <table>
      <colgroup>
        <col id=foo />
        <col class=foo>
      <colgroup>
        <col id=bar>
      </colgroup>
      <tbody>
        <tr>
          <td>B
    </table>`);

    assert.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    assert.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    assert.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');
    assert.equal(dom.at('table > tbody > tr > td').text(), 'B\n    ');
  });

  await t.test('Optional "tr" and "td" tags', () => {
    const dom = new DOM(`
    <table>
      <tr>
        <td>A
        <td>B</td>
      <tr>
        <td>C
      </tr>
      <tr>
        <td>D
    </table>`);

    assert.equal(dom.find('table > tr > td')[0].text(), 'A\n        ');
    assert.equal(dom.find('table > tr > td')[1].text(), 'B');
    assert.equal(dom.find('table > tr > td')[2].text(), 'C\n      ');
    assert.equal(dom.find('table > tr > td')[3].text(), 'D\n    ');
  });

  await t.test('Real world table', () => {
    const dom = new DOM(`
    <html>
    <head>
      <title>Real World!</title>
    <body>
      <p>Just a test
      <table class=RealWorld>
        <thead>
          <tr>
            <th class=one>One
            <th class=two>Two
            <th class=three>Three
            <th class=four>Four
        <tbody>
          <tr>
            <td class=alpha>Alpha
            <td class=beta>Beta
            <td class=gamma><a href="#gamma">Gamma</a>
            <td class=delta>Delta
          <tr>
            <td class=alpha>Alpha Two
            <td class=beta>Beta Two
            <td class=gamma><a href="#gamma-two">Gamma Two</a>
            <td class=delta>Delta Two
      </table>`);

    assert.equal(dom.find('html > head > title')[0].text(), 'Real World!');
    assert.equal(dom.find('html > body > p')[0].text(), 'Just a test\n      ');
    assert.equal(dom.find('p')[0].text(), 'Just a test\n      ');
    assert.equal(dom.find('thead > tr > .three')[0].text(), 'Three\n            ');
    assert.equal(dom.find('thead > tr > .four')[0].text(), 'Four\n        ');
    assert.equal(dom.find('tbody > tr > .beta')[0].text(), 'Beta\n            ');
    assert.equal(dom.find('tbody > tr > .gamma')[0].text(), '\n            ');
    assert.equal(dom.find('tbody > tr > .gamma > a')[0].text(), 'Gamma');
    assert.equal(dom.find('tbody > tr > .alpha')[1].text(), 'Alpha Two\n            ');
    assert.equal(dom.find('tbody > tr > .gamma > a')[1].text(), 'Gamma Two');
  });

  await t.test('Real world list', () => {
    const dom = new DOM(`
    <html>
    <head>
      <title>Real World!</title>
    <body>
      <ul>
        <li>
          Test
          <br>
          123
          <p>
  
        <li>
          Test
          <br>
          321
          <p>
        <li>
          Test
          3
          2
          1
          <p>
      </ul>`);

    assert.equal(dom.find('html > head > title')[0].text(), 'Real World!');
    assert.equal(dom.find('body > ul > li')[0].text(), '\n          Test\n          \n          123\n          ');
    assert.equal(dom.find('body > ul > li > p')[0].text(), '\n  \n        ');
    assert.equal(dom.find('body > ul > li')[1].text(), '\n          Test\n          \n          321\n          ');
    assert.equal(dom.find('body > ul > li > p')[1].text(), '\n        ');
    assert.equal(
      dom.find('body > ul > li')[1].text({recursive: true}),
      '\n          Test\n          \n          321\n          \n        '
    );
    assert.equal(dom.find('body > ul > li > p')[1].text({recursive: true}), '\n        ');
    assert.equal(
      dom.find('body > ul > li')[2].text(),
      '\n          Test\n          3\n          2\n          1\n          '
    );
    assert.equal(dom.find('body > ul > li > p')[2].text(), '\n      ');
    assert.equal(
      dom.find('body > ul > li')[2].text({recursive: true}),
      '\n          Test\n          3\n          2\n          1\n          \n      '
    );
    assert.equal(dom.find('body > ul > li > p')[2].text({recursive: true}), '\n      ');
  });

  await t.test('Real world JavaScript and CSS', () => {
    const dom = new DOM(`
    <html>
      <head>
        <style test=works>#style { foo: style('<test>'); }</style>
        <script>
          if (a < b) {
            alert('<123>');
          }
        </script>
      <body>Foo!</body>`);

    assert.equal(dom.find('html > body')[0].text(), 'Foo!');
    assert.equal(dom.find('html > head > style')[0].text(), "#style { foo: style('<test>'); }");
    assert.equal(
      dom.find('html > head > script')[0].text(),
      "\n          if (a < b) {\n            alert('<123>');\n          }\n        "
    );
  });

  await t.test('More real world JavaScript', () => {
    const dom = new DOM(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Foo</title>
        <script src="/js/one.js"></script>
        <script src="/js/two.js"></script>
        <script src="/js/three.js"></script>
      </head>
      <body>Bar</body>
    </html>`);

    assert.equal(dom.at('title').text(), 'Foo');
    assert.equal(dom.find('html > head > script')[0].attr.src, '/js/one.js');
    assert.equal(dom.find('html > head > script')[1].attr.src, '/js/two.js');
    assert.equal(dom.find('html > head > script')[2].attr.src, '/js/three.js');
    assert.equal(dom.find('html > head > script')[2].text(), '');
    assert.equal(dom.at('html > body').text(), 'Bar');
  });

  await t.test('Even more real world JavaScript', () => {
    const dom = new DOM(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Foo</title>
        <script src="/js/one.js"></script>
        <script src="/js/two.js"></script>
        <script src="/js/three.js">
      </head>
      <body>Bar</body>
    </html>`);

    assert.equal(dom.at('title').text(), 'Foo');
    assert.equal(dom.find('html > head > script')[0].attr.src, '/js/one.js');
    assert.equal(dom.find('html > head > script')[1].attr.src, '/js/two.js');
    assert.equal(dom.find('html > head > script')[2].attr.src, '/js/three.js');
    assert.equal(dom.find('html > head > script')[2].text(), '\n      </head>\n      <body>Bar</body>\n    </html>');
  });

  await t.test('Broken "font" block and useless end tags', () => {
    const dom = new DOM(`
    <html>
      <head><title>Test</title></head>
      <body>
        <table>
          <tr><td><font>test</td></font></tr>
          </tr>
        </table>
      </body>
    </html>`);

    assert.equal(dom.at('html > head > title').text(), 'Test');
    assert.equal(dom.at('html body table tr td > font').text(), 'test');
  });

  await t.test('Different broken "font" block', () => {
    const dom = new DOM(`
    <html>
      <head><title>Test</title></head>
      <body>
        <font>
        <table>
          <tr>
            <td>test1<br></td></font>
            <td>test2<br>
        </table>
      </body>
    </html>`);

    assert.equal(dom.at('html > head > title').text(), 'Test');
    assert.equal(dom.find('html > body > font > table > tr > td')[0].text(), 'test1');
    assert.equal(dom.find('html > body > font > table > tr > td')[1].text(), 'test2\n        ');
  });

  await t.test('Broken "font" and "div" blocks', () => {
    const dom = new DOM(`
    <html>
      <head><title>Test</title></head>
      <body>
        <font>
        <div>test1<br>
          <div>test2<br></font>
        </div>
      </body>
    </html>`);

    assert.equal(dom.at('html head title').text(), 'Test');
    assert.equal(dom.at('html body font > div').text(), 'test1\n          \n      ');
    assert.equal(dom.at('html body font > div > div').text(), 'test2\n        ');
  });

  await t.test('Broken "div" blocks', () => {
    const dom = new DOM(`
    <html>
      <head><title>Test</title></head>
      <body>
        <div>
        <table>
          <tr><td><div>test</td></div></tr>
          </div>
        </table>
      </body>
    </html>`);

    assert.equal(dom.at('html head title').text(), 'Test');
    assert.equal(dom.at('html body div table tr td > div').text(), 'test');
  });

  await t.test('And another broken "font" block', () => {
    const dom = new DOM(`
    <html>
      <head><title>Test</title></head>
      <body>
        <table>
          <tr>
            <td><font><br>te<br>st<br>1</td></font>
            <td>x1<td><img>tes<br>t2</td>
            <td>x2<td><font>t<br>est3</font></td>
          </tr>
        </table>
      </body>
    </html>`);

    assert.equal(dom.at('html > head > title').text(), 'Test');
    assert.equal(dom.find('html body table tr > td > font')[0].text(), 'test1');
    assert.equal(dom.find('html body table tr > td')[1].text(), 'x1');
    assert.equal(dom.find('html body table tr > td')[2].text(), 'test2');
    assert.equal(dom.find('html body table tr > td')[3].text(), 'x2');
    assert.equal(dom.find('html body table tr > td')[5], undefined);
    assert.equal(dom.find('html body table tr > td').length, 5);
    assert.equal(dom.find('html body table tr > td > font')[1].text(), 'test3');
    assert.equal(dom.find('html body table tr > td > font')[2], undefined);
    assert.equal(dom.find('html body table tr > td > font').length, 2);

    assert.equal(
      dom.toString(),
      `
    <html>
      <head><title>Test</title></head>
      <body>
        <table>
          <tr>
            <td><font><br>te<br>st<br>1</font></td>
            <td>x1</td><td><img>tes<br>t2</td>
            <td>x2</td><td><font>t<br>est3</font></td>
          </tr>
        </table>
      </body>
    </html>`
    );
  });

  await t.test('A collection of wonderful screwups', () => {
    const dom = new DOM(`
    <!DOCTYPE html>
    <html lang="en">
      <head><title>Wonderful Screwups</title></head>
      <body id="screw-up">
        <div>
          <div class="ewww">
            <a href="/test" target='_blank'><img src="/test.png"></a>
            <a href='/real bad' screwup: http://localhost/bad' target='_blank'>
              <img src="/test2.png">
          </div>
          </mt:If>
        </div>
        <b>>la<>la<<>>la<</b>
      </body>
    </html>`);

    assert.equal(dom.at('#screw-up > b').text(), '>la<>la<<>>la<');
    assert.equal(dom.at('#screw-up .ewww > a > img').attr.src, '/test.png');
    assert.equal(dom.find('#screw-up .ewww > img')[0].attr.src, '/test2.png');
    assert.equal(dom.find('#screw-up .ewww > img')[1], undefined);
    assert.equal(dom.find('#screw-up .ewww > img').length, 1);
  });

  await t.test('Broken "br" tag', () => {
    const dom = new DOM('<br< abc abc abc abc abc abc abc abc<p>Test</p>');
    assert.equal(dom.at('p').text(), 'Test');
    assert.equal(dom.toString(), '&lt;br&lt; abc abc abc abc abc abc abc abc<p>Test</p>');
  });

  await t.test('Runaway "<"', () => {
    const dom = new DOM(`
    <table>
      <tr>
        <td>
          <div class="test" data-id="123" data-score="3">works</div>
          TEST 123<br />
          Test  12-34-5 test  >= 75% and < 85%  test<br />
          Test  12-34-5  -test foo >= 5% and < 30% test<br />
          Test  12-23-4 n/a >=13% and = 1% and < 5% test tset<br />
          Test  12-34-5  test >= 1% and < 1%   foo, bar, baz<br />
          Test foo, bar, baz  123-456-78  test < 1%  foo, bar, baz yada, foo, bar and baz, yada
        </td>
      </tr>
    </table>
    `);
    assert.equal(dom.at('.test').text(), 'works');

    const dom2 = new DOM(`
    <table>
      <tr>
        <td>
          <div class="test" data-id="123" data-score="3">too</div>
          TEST 123<br />
          Test  12-34-5 test  >= 75% and < 85%  test<br />
          Test  12-34-5  -test foo >= 5% and < 30% test<br />
          Test  12-23-4 n/a >=13% and = 1% and < 5% test tset<br />
          Test  12-34-5  test >= 1% and < 1%   foo, bar, baz<br />
          Test foo, bar, baz  123-456-78  test < a%  foo, bar, baz yada, foo, bar and baz, yada
        </td>
      </tr>
    </table>
    `);
    assert.equal(dom2.at('.test').text(), 'too');
  });

  await t.test('XML name characters', () => {
    const dom = new DOM('<Foo><1a>foo</1a></Foo>', {xml: true});
    assert.equal(dom.at('Foo').text(), '<1a>foo</1a>');
    assert.equal(dom.toString(), '<Foo>&lt;1a&gt;foo&lt;/1a&gt;</Foo>');

    const dom2 = new DOM('<Foo><.a>foo</.a></Foo>', {xml: true});
    assert.equal(dom2.at('Foo').text(), '<.a>foo</.a>');
    assert.equal(dom2.toString(), '<Foo>&lt;.a&gt;foo&lt;/.a&gt;</Foo>');

    const dom3 = new DOM('<Foo><-a>foo</-a></Foo>', {xml: true});
    assert.equal(dom3.at('Foo').text(), '<-a>foo</-a>');
    assert.equal(dom3.toString(), '<Foo>&lt;-a&gt;foo&lt;/-a&gt;</Foo>');

    const dom4 = new DOM('<Foo><a1>foo</a1></Foo>', {xml: true});
    assert.equal(dom4.at('Foo a1').text(), 'foo');
    assert.equal(dom4.toString(), '<Foo><a1>foo</a1></Foo>');

    const dom5 = new DOM('<Foo><.>foo</.></Foo>', {xml: true});
    assert.equal(dom5.at('Foo').text(), '<.>foo</.>');
    assert.equal(dom5.toString(), '<Foo>&lt;.&gt;foo&lt;/.&gt;</Foo>');

    const dom6 = new DOM('<Foo><a .b -c 1>foo</a></Foo>', {xml: true});
    assert.equal(dom6.at('Foo').text(), '<a .b -c 1>foo');
    assert.equal(dom6.toString(), '<Foo>&lt;a .b -c 1&gt;foo</Foo>');

    const dom7 = new DOM('<こんにちは こんにちは="こんにちは">foo</こんにちは>', {xml: true});
    assert.equal(dom7.at('こんにちは').text(), 'foo');
    assert.equal(dom7.at('こんにちは').attr['こんにちは'], 'こんにちは');
    assert.equal(dom7.toString(), '<こんにちは こんにちは="こんにちは">foo</こんにちは>');

    const dom8 = new DOM('<😄 😄="😄">foo</😄>', {xml: true});
    assert.equal(dom8.at('😄').text(), 'foo');
    assert.equal(dom8.at('😄').attr['😄'], '😄');
    assert.equal(dom8.toString(), '<😄 😄="😄">foo</😄>');
  });

  await t.test('Runaway "<"', () => {
    const dom = new DOM(`
      <!DOCTYPE html>
      <h1>Welcome to HTML</h1>
      <script>
          console.log('< /script> is safe');
          /* <div>XXX this is not a div element</div> */
      </script>
    `);
    assert.match(dom.at('script').text(), /console\.log.+< \/script>.+this is not a div element/s);

    const dom2 = new DOM(`
    <!DOCTYPE html>
    <h1>Welcome to HTML</h1>
    <script>
        console.log('this is a script element and should be executed');
    // </script asdf> <p>
        console.log('this is not a script');
        // <span data-wtf="</script>">:-)</span>
  `);
    assert.match(dom2.at('script').text(), /console\.log.+executed.+\/\//s);
    assert.match(dom2.at('p').text(), /console\.log.+this is not a script/s);
    assert.equal(dom2.at('span').text(), ':-)');

    const dom3 = new DOM(`
    <!DOCTYPE html>
    <h1>Welcome to HTML</h1>
    <div>
      <script> console.log('</scriptxyz is safe'); </script>
    </div>
  `);
    assert.match(dom3.at('script').text(), /console\.log.+scriptxyz is safe/s);
    assert.match(dom3.at('div').text(), /^\s+$/s);
  });

  await t.test('Very broken long attribute value', () => {
    const dom = new DOM(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <title>Test</title>
          <meta property="og:description" content="it's NOT it's easy I'm  there's mix I'll
            https://example.com/test test 'test test test test test test test test test test test'test
            test test test test test test test test test test testtest test test test test test test test test test tes
            "test" test test test test test test test test test test testtest test test test test test test test test t
            test test test test test test test test test test testtest test test test test test test test test test te
            test test test test test test test test test test testtest test test test test test test test test test te
            test test test test test test test test test test test'test test test test test test test test test test t'
            test test test test test test test test test test testtest test test test test test test test test test te
            test test test test test test test test test test testtest test test test test test test test test test tt
            test test test test test test test test test test test'test test test test test test test test test test st
            test test test test test test test test test test testtest test test test test test test test test test tt
            test test test test test test test test test test testtest test test test test test test test test test tt
            test test test test test test test test test test test.." />
        </head>
      </html>
    `);
    assert.equal(dom.at('html > head > title').text(), 'Test');
  });

  await t.test('Very broken long attribute value (alternative)', () => {
    const dom = new DOM(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <title>Test</title>
          <meta property="og:description" content="test test test test test test test test test test test test test
          test test test test test test test test test test test test test test test test testtest test test test test
          test test test test test test test test test test test test test test 'test test test testtest test test test
          test test test test test test test test test test test test test test test 'test test test testtest test test
          test test test test test test test test test test test test test test test test test test test testtest test
          test test test test test test test test test test "test test test test test test" test test test test
          testtest test test test test test test test test test test test test test 'test test test test test test test
          test testtest test test test test test test test test test test test test test test test test test test test
          test test testtest test test test test test test test test test test test test test test test test test test
          test test test testtest test test test test test test test test test" />
        </head>
      </html>
    `);
    assert.equal(dom.at('html > head > title').text(), 'Test');
  });

  await t.test('Descendant combinator chain with non-matching selector', () => {
    const dom = new DOM('<div> '.repeat(100) + '</div> '.repeat(100));
    assert.deepEqual(
      dom.find('#gobbledygook * * * *').map(el => el.toString()),
      []
    );
    assert.deepEqual(dom.at('#gobbledygook * * * *'), null);
    assert.deepEqual(
      dom.find('* * * * #gobbledygook').map(el => el.toString()),
      []
    );
    assert.deepEqual(dom.at('* * * * #gobbledygook'), null);

    const exists = new DOM('<div id="x"><a><b><c><d>ok</d></c></b></a></div>');
    assert.equal(exists.at('#x * * * *').text(), 'ok');
  });

  await t.test('Abrupt and bang-terminated comments', () => {
    const dom = new DOM('<!DOCTYPE html>\n<!--> <p>OK</p> <!-- -->');
    assert.equal(dom.at('p').text(), 'OK');

    const dom2 = new DOM('<!DOCTYPE html>\n<!---> <p>OK</p> <!-- -->');
    assert.equal(dom2.at('p').text(), 'OK');

    const dom3 = new DOM('<!DOCTYPE html>\n<!-- --!> <p>OK</p> <!-- -->');
    assert.equal(dom3.at('p').text(), 'OK');
  });

  await t.test('Comment is not terminated by "-- >"', () => {
    const dom = new DOM('<!-- a > -- > b <blink>c</blink> -->');
    assert.deepEqual(dom.at('blink'), null);
    assert.equal(dom.currentNode.childNodes[0].value, ' a > -- > b <blink>c</blink> ');
  });

  await t.test('"<" followed by space is not a tag opener', () => {
    const dom = new DOM('if a < script then="<!--"> </script> <p>FAIL</p>-->');
    assert.deepEqual(
      dom.find('script, p').map(el => el.toString()),
      []
    );

    const dom2 = new DOM('a < b');
    assert.equal(dom2.toString(), 'a &lt; b');
    assert.deepEqual(
      dom2.find('*').map(el => el.tag),
      []
    );

    const dom3 = new DOM('a < b <p>ok</p>');
    assert.deepEqual(
      dom3.find('*').map(el => el.tag),
      ['p']
    );
    assert.equal(dom3.at('p').text(), 'ok');
  });

  await t.test('Scoped selectors', () => {
    const dom = new DOM(`
<p>Zero</p>
<div>
  <p>One</p>
  <p>Two</p>
  <p><a href="#">Link</a></p>
</div>
<div>
  <p>Three</p>
  <p>Four</p>
  <i>Six</i>
</div>
<p>Five</p>
`);
    assert.equal(dom.at('div p').at(':scope').text(), 'One');
    assert.equal(dom.at('div').at(':scope p').text(), 'One');
    assert.equal(dom.at('div').at(':scope > p').text(), 'One');
    assert.equal(dom.at('div').at('> p').text(), 'One');
    assert.equal(dom.at('div p').at('+ p').text(), 'Two');
    assert.equal(dom.at('div p').at('~ p').text(), 'Two');
    assert.equal(dom.at('div p').at('~ p a').text(), 'Link');
    assert.equal(dom.at('div').at(':scope a').text(), 'Link');
    assert.equal(dom.at('div').at(':scope > a'), null);
    assert.equal(dom.at('div').at(':scope > p > a').text(), 'Link');
    assert.equal(dom.find('div')[1].at(':scope p').text(), 'Three');
    assert.equal(dom.find('div')[1].at(':scope > p').text(), 'Three');
    assert.equal(dom.find('div')[1].at('> p').text(), 'Three');
    assert.equal(dom.at('div p').at(':scope + p').text(), 'Two');
    assert.equal(dom.at('div').at(':scope > p:nth-child(2), p a').text(), 'Two');
    assert.equal(dom.at('div').at('p, :scope > p:nth-child(2)').text(), 'One');
    assert.equal(dom.at('div').at('p:not(:scope > *)').text(), 'Zero');
    assert.equal(dom.at('div p:nth-child(2)').at('*:is(:scope)').text(), 'Two');
    assert.equal(dom.at('div').at('div p, ~ p').text(), 'Five');
    assert.equal(dom.at('> p').text(), 'Zero');
    assert.equal(dom.at(':scope'), null);
    assert.equal(dom.at(':scope p').text(), 'Zero');
    assert.equal(dom.at(':scope div p').text(), 'One');
    assert.equal(dom.at(':scope p a').text(), 'Link');
    assert.equal(dom.at('> p').at('p ~ :scope'), null);
    assert.equal(dom.at('> p:last-child').at('p ~ :scope').text(), 'Five');
    assert.equal(dom.at('p:has(+ i)').text(), 'Four');
    assert.equal(dom.at('p:has(:scope ~ i)').text(), 'Three');
    assert.equal(dom.at('div:has(i) p').text(), 'Three');
    assert.equal(dom.at('div:has(> i) p').text(), 'Three');
    assert.equal(dom.find('div:not(:has(i)) > p').pop().text({recursive: true}), 'Link');
    assert.equal(dom.find('div:has(:not(p)) > p').pop().text({recursive: true}), 'Four');
    assert.equal(dom.at('div p').matches(':scope'), false);
  });

  await t.test('Namespace selectors', () => {
    const dom = new DOM(
      `
<tag xmlns:myns="coolns">
  <this>foo</this>
  <myns:this>bar</myns:this>
</tag>
`,
      {xml: true}
    );
    const ns = {cool: 'coolns'};
    assert.deepEqual(
      dom.find('cool|this', ns).map(el => el.text()),
      ['bar']
    );
    assert.deepEqual(
      dom.find('cool|*', ns).map(el => el.text()),
      ['bar']
    );
    assert.deepEqual(
      dom.find('|this', ns).map(el => el.text()),
      ['foo']
    );
    assert.deepEqual(
      dom.find('*|this', ns).map(el => el.text()),
      ['foo', 'bar']
    );
    assert.equal(dom.at('foo|*'), null);

    const dom2 = new DOM('<x:tag xmlns:x="ns" foo="bar" />', {xml: true});
    assert.equal(dom2.at('ns|tag', {ns: 'ns'}).attr.foo, 'bar');

    const dom3 = new DOM('<foo xmlns=""><bar /></foo>', {xml: true});
    assert.notEqual(dom3.at('|bar'), null);
  });

  await t.test('Nested namespace selectors', () => {
    const dom = new DOM(
      `
<foo xmlns="ns:foo">
  <tag val="1" />
  <bar xmlns="ns:bar">
    <tag val="2" />
    <baz />
    <yada hreflang="en-US">YADA</yada>
  </bar>
</foo>
`,
      {xml: true}
    );
    const ns = {foons: 'ns:foo', barns: 'ns:bar'};
    assert.notEqual(dom.at('foons|foo', ns), null);
    assert.notEqual(dom.at('foons|foo:not(barns|*)', ns), null);
    assert.notEqual(dom.at('foo:not(|foo)', ns), null);
    assert.notEqual(dom.at('foons|foo:root', ns), null);
    assert.notEqual(dom.at('foo:is(:root, foons|*)', ns), null);
    assert.equal(dom.at('foons|foo:not(:root)', ns), null);
    assert.equal(dom.at('foons|tag', ns).attr.val, '1');
    assert.equal(dom.at('foons|tag:empty', ns).attr.val, '1');
    assert.notEqual(dom.at('foo > foons|tag[val="1"]', ns), null);
    assert.notEqual(dom.at('foons|foo foons|tag[val="1"]', ns), null);
    assert.notEqual(dom.at('barns|bar', ns), null);
    assert.notEqual(dom.at('barns|bar:not(foons|*)', ns), null);
    assert.notEqual(dom.at('bar:not(|bar)', ns), null);
    assert.notEqual(dom.at('bar:is(barns|*)', ns), null);
    assert.equal(dom.at('barns|bar:root', ns), null);
    assert.notEqual(dom.at('bar:is(barns|*, :not(:root))', ns), null);
    assert.notEqual(dom.at('foons|foo barns|bar', ns), null);
    assert.equal(dom.at('barns|tag', ns).attr.val, '2');
    assert.notEqual(dom.at('barns|bar > barns|tag[val="2"]', ns), null);
    assert.notEqual(dom.at('foons|foo barns|bar barns|baz', ns), null);
    assert.notEqual(dom.at('foons|foo barns|bar barns|tag[val="2"] + barns|baz', ns), null);
    assert.notEqual(dom.at('foons|foo barns|bar barns|tag[val="2"] ~ barns|baz', ns), null);
    assert.equal(dom.at('foons|bar', ns), null);
    assert.equal(dom.at('foons|baz', ns), null);
    assert.equal(dom.at('baz').matches('barns|*', ns), true);
    assert.equal(dom.at('barns|bar [hreflang|=en]', ns).text(), 'YADA');
    assert.equal(dom.at('barns|bar [hreflang|=en-US]', ns).text(), 'YADA');
    assert.equal(dom.at('barns|bar [hreflang|=en-US-yada]', ns), null);
    assert.equal(dom.at('barns|bar [hreflang|=e]', ns), null);
  });

  await t.test('Recursive text extraction excludes "script" and "style"', () => {
    const dom = new DOM('<div>a<script>b</script><style>c</style><p>d</p></div>');
    assert.equal(dom.text({recursive: true}), 'ad');
    assert.equal(dom.at('script').text(), 'b');

    const dom2 = new DOM('<div>a<script>b</script><style>c</style></div>', {xml: true});
    assert.equal(dom2.text({recursive: true}), 'abc');
  });

  await t.test('CDATA, processing instructions and DOCTYPE end at the first ">" in HTML', () => {
    const dom = new DOM('<![CDATA[><img src=x onerror=alert(1)>]]>');
    assert.ok(dom.currentNode.childNodes[0] instanceof CDATANode);
    assert.equal(dom.currentNode.childNodes[0].value, '');
    assert.equal(dom.at('img').attr.onerror, 'alert(1)');
    assert.equal(dom.currentNode.childNodes[2].value, ']]>');
    dom.find('img').forEach(el => el.remove());
    assert.equal(dom.toString(), '<![CDATA[]]>]]&gt;');

    const dom2 = new DOM('<?><img src=x onerror=alert(1)>?>');
    assert.ok(dom2.currentNode.childNodes[0] instanceof PINode);
    assert.equal(dom2.at('img').attr.onerror, 'alert(1)');
    dom2.find('img').forEach(el => el.remove());
    assert.equal(dom2.toString(), '<??>?&gt;');

    const dom3 = new DOM('<!DOCTYPE html [><img src=x onerror=alert(1)>]>');
    assert.ok(dom3.currentNode.childNodes[0] instanceof DoctypeNode);
    assert.equal(dom3.at('img').attr.onerror, 'alert(1)');
    dom3.find('img').forEach(el => el.remove());
    assert.equal(dom3.toString(), '<!DOCTYPE html [>]&gt;');

    const dom4 = new DOM('<p><![CDATA[1 < 2]]><?php echo 1?></p>');
    assert.equal(dom4.toString(), '<p><![CDATA[1 < 2]]><?php echo 1?></p>');

    const dom5 = new DOM('<svg><script><![CDATA[ if (a > b) {} ]]></script></svg>');
    assert.ok(dom5.at('script').currentNode.childNodes[0] instanceof CDATANode);
    assert.equal(dom5.toString(), '<svg><script><![CDATA[ if (a > b) {} ]]></script></svg>');

    const dom6 = new DOM('<svg><foreignObject><![CDATA[><img src=x onerror=alert(1)>]]></foreignObject></svg>');
    assert.equal(dom6.at('foreignobject img').attr.onerror, 'alert(1)');

    const dom7 = new DOM('<root><![CDATA[><img src=x onerror=alert(1)>]]></root>', {xml: true});
    assert.equal(dom7.at('img'), null);
    assert.equal(dom7.at('root').text(), '><img src=x onerror=alert(1)>');
  });

  await t.test('"style" and "script" in foreign content', () => {
    const dom = new DOM('<svg><style><img src=x onerror=alert(1)></style></svg>');
    assert.equal(dom.at('svg > style > img').attr.onerror, 'alert(1)');
    dom.find('img').forEach(el => el.remove());
    assert.equal(dom.toString(), '<svg><style></style></svg>');

    const dom2 = new DOM('<math><script><img src=x onerror=alert(1)></script></math>');
    assert.equal(dom2.at('math > script > img').attr.onerror, 'alert(1)');

    const dom3 = new DOM('<svg><title><img src=x onerror=alert(1)></title></svg>');
    assert.equal(dom3.at('svg > title > img').attr.onerror, 'alert(1)');

    const dom4 = new DOM('<svg><foreignObject><style><b>test</b></style></foreignObject></svg>');
    assert.equal(dom4.at('b'), null);
    assert.equal(dom4.at('style').text(), '<b>test</b>');

    const dom5 = new DOM('<math><mi><style><b>test</b></style></mi></math>');
    assert.equal(dom5.at('b'), null);

    const dom6 = new DOM('<math><annotation-xml><style><b>test</b></style></annotation-xml></math>');
    assert.notEqual(dom6.at('b'), null);

    const dom7 = new DOM(
      '<math><annotation-xml encoding="text/html"><style><b>test</b></style></annotation-xml></math>'
    );
    assert.equal(dom7.at('b'), null);
  });

  await t.test('Raw text end tags', () => {
    const dom = new DOM('<style></style/><img src=x onerror=alert(1)></style>');
    assert.equal(dom.at('style').text(), '');
    assert.equal(dom.at('img').attr.onerror, 'alert(1)');
    dom.find('img').forEach(el => el.remove());
    assert.equal(dom.toString(), '<style></style>');

    const dom2 = new DOM('<script>1</script/><img src=x onerror=alert(1)></script>');
    assert.equal(dom2.at('script').text(), '1');
    assert.equal(dom2.at('img').attr.onerror, 'alert(1)');

    const dom3 = new DOM('<style>a</style foo="bar">b');
    assert.equal(dom3.at('style').text(), 'a');
    assert.equal(dom3.toString(), '<style>a</style>b');

    const dom4 = new DOM('<title>a</title/>b');
    assert.equal(dom4.at('title').text(), 'a');
    assert.equal(dom4.toString(), '<title>a</title>b');

    const dom5 = new DOM('<div><p>a</p/>b</div>');
    assert.equal(dom5.toString(), '<div><p>a</p>b</div>');
  });

  await t.test('Raw text moved out of "style" and "script"', () => {
    const dom = new DOM('<p><style><img src=x onerror=alert(1)></style></p>');
    dom.find(':not(p)').forEach(el => el.strip());
    assert.equal(dom.toString(), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');

    const dom2 = new DOM('<script><b>test</b></script>');
    dom2.at('script').wrapContent('<div></div>');
    assert.equal(dom2.toString(), '<script><div>&lt;b&gt;test&lt;/b&gt;</div></script>');

    const dom3 = new DOM('<p></p>');
    dom3.at('p').appendContent(DOM.newTag('div', new SafeString('<b>test</b>')));
    assert.equal(dom3.toString(), '<p><div><b>test</b></div></p>');
  });

  await t.test('Character references', () => {
    const dom = new DOM('<div><p>Alex</p></div>');
    dom.at('div').replace('&#x27;hi');
    assert.equal(dom.toString(), '&#39;hi');

    const dom2 = new DOM('<div><p>Alex</p></div>');
    dom2.at('div').replaceContent('&#x27;hi');
    assert.equal(dom2.toString(), '<div>&#39;hi</div>');

    const dom3 = new DOM('<p>&#65;&nbsp;&copy;&acE;&#x80;&#0;</p>');
    assert.equal(dom3.at('p').text(), 'A ©∾̳€�');
    assert.equal(dom3.toString(), '<p>A ©∾̳€�</p>');

    const dom4 = new DOM('<a href="/?f&lt=bar&amp;x=&#x27;&copy" title="&ltr&gt;">test</a>');
    assert.equal(dom4.at('a').attr.href, "/?f&lt=bar&x='©");
    assert.equal(dom4.at('a').attr.title, '&ltr>');

    const dom5 = new DOM('<title>&#x3C;/title&#x3E;&#x3c;img&#x3e;</title><textarea>&#60;/textarea&#62;</textarea>');
    assert.equal(dom5.at('title').text(), '</title><img>');
    assert.equal(dom5.at('textarea').text(), '</textarea>');
    assert.equal(dom5.toString(), '<title>&lt;/title&gt;&lt;img&gt;</title><textarea>&lt;/textarea&gt;</textarea>');

    const dom6 = new DOM('<foo bar="&#x27;">&nbsp;&#x41;</foo>', {xml: true});
    assert.equal(dom6.at('foo').attr.bar, "'");
    assert.equal(dom6.at('foo').text(), ' A');
  });

  await t.test('Deeply nested elements', () => {
    const dom = new DOM('<div>'.repeat(1000) + 'test');
    assert.equal(dom.find('div').length, 1000);
    assert.equal(dom.at('div').children().length, 1);
    assert.equal(dom.find('div > div').length, 999);
    assert.ok(dom.find('div:empty').length > 1, 'elements beyond the limit become siblings');
    assert.equal(dom.text(), '');
    assert.equal(dom.at('div').text({recursive: true}), 'test');

    const xml = new DOM('<a>'.repeat(600), {xml: true});
    assert.equal(xml.find('a').length, 600);
  });

  await t.test('Unclosed constructs', () => {
    assert.equal(new DOM('<!--'.repeat(3) + 'test').toString(), '&lt;!--&lt;!--&lt;!--test');
    assert.equal(new DOM('<!-- a --><!--<!-- b -->').toString(), '<!-- a --><!--<!-- b -->');
    assert.equal(new DOM('<![CDATA[x<![cdata[y').toString(), '&lt;![CDATA[x&lt;![cdata[y');
    assert.equal(new DOM('<?a<?b').toString(), '&lt;?a&lt;?b');
    assert.equal(new DOM('<title>a<title>b').at('title').text(), 'a');
    assert.equal(new DOM('<title>a</title><title>b').find('title').length, 2);

    const start = Date.now();
    new DOM('<!--<![CDATA[<?<title>'.repeat(20000));
    assert.ok(Date.now() - start < 2000, 'linear time');
  });

  await t.test('Many siblings', () => {
    const dom = new DOM('<div>' + '<p>x</p><b>y</b>'.repeat(5000) + '</div>');
    const start = Date.now();
    assert.equal(dom.find('p + b').length, 5000);
    assert.equal(dom.find('b + p').length, 4999);
    assert.equal(dom.find('p ~ p').length, 4999);
    assert.equal(dom.find('b ~ p').length, 4999);
    assert.equal(dom.find('p:nth-child(4n+1)').length, 2500);
    assert.equal(dom.find('p:nth-of-type(2n)').length, 2500);
    assert.equal(dom.find('b:nth-last-child(2)').length, 0);
    assert.equal(dom.find('p:nth-last-child(2)').length, 1);
    assert.equal(dom.find('p:only-of-type').length, 0);
    const ps = dom.find('p');
    assert.ok(ps[ps.length - 1].matches('b + p'));
    assert.equal(dom.at('p').matches('b + p'), false);
    assert.ok(dom.at('b').matches('p ~ b:nth-child(2)'));
    assert.ok(Date.now() - start < 2000, 'linear time');
  });

  await t.test('Markup that ends at the first ">" in HTML', async t => {
    await t.test('HTML', () => {
      const dom = new DOM('<!DOCTYPE html><p>a<?php echo 1>b<![CDATA[ c >d<!DOCTYPE a [ b>e</p>');
      assert.deepEqual(
        dom.at('p').currentNode.childNodes.map(node => node.nodeType),
        ['#text', '#pi', '#text', '#cdata', '#text', '#doctype', '#text']
      );
      assert.equal(dom.toString(), '<!DOCTYPE html><p>a<?php echo 1?>b<![CDATA[ c ]]>d<!DOCTYPE a [ b>e</p>');
      assert.equal(new DOM('<!DOCTYPE>a').currentNode.childNodes[0].nodeType, '#doctype');
    });

    await t.test('Foreign content', () => {
      const dom = new DOM('<svg><![CDATA[a>b]]></svg><![CDATA[a>b]]>');
      assert.equal(dom.at('svg').text(), 'a>b');
      assert.equal(dom.toString(), '<svg><![CDATA[a>b]]></svg><![CDATA[a]]>b]]&gt;');
    });
  });

  await t.test('DOCTYPE with internal subset in XML', () => {
    const dom = new DOM('<?xml version="1.0"?><!DOCTYPE a [ <!ENTITY b "[c]"> ]><a>d</a>', {xml: true});
    assert.equal(dom.at('a').text(), 'd');
    assert.equal(dom.currentNode.childNodes[1].name, 'a [ <!ENTITY b "[c]"> ]');

    const dom2 = new DOM('<?xml version="1.0"?><!DOCTYPE a []><a>d<b>]></b></a>', {xml: true});
    assert.equal(dom2.at('a > b').text(), ']>');
    assert.equal(dom2.currentNode.childNodes[1].name, 'a []');
  });

  await t.test('Tags in the attributes of incomplete tags', () => {
    const dom = new DOM('<a b=<a b=<a b=x 1<p c=<i d="e">f</p>');
    assert.equal(dom.toString(), '&lt;a b=&lt;a b=&lt;a b=x 1<p c="&lt;i" d="e">f</p>');
    const dom2 = new DOM('<a b="<p>c</p>" 1 <a b="<i>d</i>" 1');
    assert.equal(dom2.toString(), '&lt;a b=&quot;<p>c</p>&quot; 1 &lt;a b=&quot;<i>d</i>&quot; 1');
  });

  await t.test('Optional end tags do not cross SVG elements', () => {
    const dom = new DOM('<table><tr><td>a<svg><tr><b>c<tr>d<svg><b><tr>e');
    assert.equal(
      dom.toString(),
      '<table><tr><td>a<svg><tr><b>c</b></tr><tr>d<svg><b><tr>e</tr></b></svg></tr></svg></td></tr></table>'
    );
  });

  await t.test('Optional end tags in ruby', () => {
    const dom = new DOM('<ruby><rt>a<ruby>b<rt>c</ruby><rt>d</ruby>');
    assert.equal(dom.toString(), '<ruby><rt>a<ruby>b<rt>c</rt></ruby></rt><rt>d</rt></ruby>');
  });

  await t.test('Combinators in pseudo-classes', async t => {
    const dom = new DOM(`<main>
  <div id="a"><p id="b"><i id="c">C</i></p><p id="d">D</p><b id="e">E</b><p id="f">F</p></div>
  <div id="g"><div id="h"><p id="i"><b id="j">J</b><i id="k">K</i></p></div><i id="l">L</i></div>
</main>`);
    const ids = elements => elements.map(el => el.attr.id).join(' ');

    await t.test(':not() and :is()', () => {
      assert.equal(ids(dom.find('p:not(div div p)')), 'b d f');
      assert.equal(ids(dom.find('p:is(div > p)')), 'b d f i');
      assert.equal(ids(dom.find('p:not(p ~ p)')), 'b i');
      assert.equal(ids(dom.find('p:is(b ~ p)')), 'f');
      assert.equal(ids(dom.find('p:is(b + p)')), 'f');
      assert.equal(ids(dom.find('p:not(p + b ~ p)')), 'b d i');
      assert.equal(ids(dom.find('i:is(div p > i)')), 'c k');
    });

    await t.test(':not() and :is() can match ancestors outside of the element', () => {
      assert.equal(ids(dom.at('#a').find('p:not(main p)')), '');
      assert.equal(ids(dom.at('#a').find('p:is(main > * p)')), 'b d f');
    });

    await t.test(':has()', () => {
      assert.equal(ids(dom.find('div:has(i)')), 'a g h');
      assert.equal(ids(dom.find('div:has(> i)')), 'g');
      assert.equal(ids(dom.find('div:has(p b, > b)')), 'a g h');
      assert.equal(ids(dom.find('div:has(p > b + i)')), 'g h');
      assert.equal(ids(dom.find('p:has(~ b)')), 'b d');
      assert.equal(ids(dom.find('p:has(+ b)')), 'd');
      assert.equal(ids(dom.find('p:has(~ p ~ b)')), 'b');
      assert.equal(ids(dom.find('div:has(p:not(#a p))')), 'g h');
      assert.equal(ids(dom.find('div:has(u)')), '');
    });

    await t.test(':has() does not match the element itself', () => {
      assert.equal(ids(dom.find('p:has(* i)')), '');
      assert.equal(ids(dom.find('div:has(div p)')), 'g');
    });

    await t.test('Deeply nested elements', () => {
      const dom = new DOM('<b>'.repeat(300));
      assert.equal(dom.find('b:has(b b)').length, 298);
      assert.equal(dom.find('b:has(b u)').length, 0);
      assert.equal(dom.find('b:not(b b)').length, 1);
      assert.equal(dom.find('b b b').length, 298);
    });

    await t.test('Relatives', () => {
      assert.equal(ids(dom.at('#a').children('b ~ p')), 'f');
      assert.equal(ids(dom.at('#f').preceding('p + p')), 'd');
      assert.equal(ids(dom.at('#b').following('p ~ p')), 'd f');
      assert.equal(ids(dom.at('#j').ancestors('div div')), 'h');
    });
  });

  await t.test('Relative selectors only match descendants and siblings', async t => {
    const dom = new DOM(
      '<div id="a"><p id="b"><i id="c"></i></p><p id="d"></p></div><div id="e"><p id="f"><i id="g"></i></p></div>'
    );
    const ids = elements => elements.map(el => el.attr.id).join(' ');

    await t.test('Nested ":has"', () => {
      assert.equal(ids(dom.at('#a').find('p:has(> i)')), 'b');
      assert.equal(ids(dom.at('#a').find('> p:has(> i)')), 'b');
      assert.equal(ids(dom.at('#a').find('p:not(:has(> i))')), 'd');
      assert.equal(ids(dom.at('#e').find('p:has(:scope > i)')), 'f');
      assert.equal(ids(dom.at(':root').find('+ div:has(p:has(> i))')), 'e');
      assert.equal(ids(dom.find('div:has(p:has(> i))')), 'a e');
      assert.equal(ids(dom.find('div:has(p:has(+ p))')), 'a');
    });

    await t.test('Siblings', () => {
      assert.equal(ids(dom.at('#a').find('~ div i')), 'g');
      assert.equal(ids(dom.at('#b').find('+ p, > i')), 'c d');
      assert.equal(ids(dom.at('#d').find('+ p')), '');
      assert.equal(ids(dom.at('#a').find('> p:not(+ p)')), 'b d');
      assert.equal(ids(dom.find('> div, + div')), 'a e');
    });

    await t.test('Results for parents', () => {
      assert.equal(ids(dom.find('p:not(div:has(> #d) p)')), 'f');
      assert.equal(ids(dom.find('p:is(div:has(> #d) > p)')), 'b d');
      assert.equal(ids(dom.at('#a').children('#a > p, #e > p')), 'b d');
    });
  });

  await t.test('Class names separated by a lot of whitespace', () => {
    const dom = new DOM(`<p class=" a \n\t b${' '.repeat(100)}c ">x</p>`);
    for (const name of ['a', 'b', 'c']) assert.equal(dom.find(`.${name}`).length, 1);
    assert.equal(dom.find('.d').length, 0);
  });

  await t.test('Siblings used in different order', () => {
    const html = [1, 2, 3, 4, 5].map(n => `<b>${n}</b>-`).join('');
    const dom = new DOM(html);
    assert.equal(
      dom
        .find('b')
        .map(el => el.next() ?? 'x')
        .join(''),
      '<b>2</b><b>3</b><b>4</b><b>5</b>x'
    );
    assert.equal(
      dom
        .find('b')
        .map(el => el.previous() ?? 'x')
        .join(''),
      'x<b>1</b><b>2</b><b>3</b><b>4</b>'
    );
    assert.deepEqual(new DOM('<p></p>').next(), null);
    assert.deepEqual(new DOM('<p></p>').previous(), null);
    dom.find('b').forEach(el => el.strip());
    assert.equal(dom.toString(), '1-2-3-4-5-');
  });

  await t.test('Elements with multiple children', () => {
    const html = '<p>a<b>b</b>c<i>d</i></p>';

    const dom = new DOM(`<div>${html}</div>`);
    dom.at('p').strip();
    assert.equal(dom.toString(), '<div>a<b>b</b>c<i>d</i></div>');

    const dom4 = new DOM('<i>1</i><i>2</i><i>3</i>');
    dom4.find('i')[1].prepend('<b>4</b>5').append('6<b>7</b>');
    assert.equal(dom4.toString(), '<i>1</i><b>4</b>5<i>2</i>6<b>7</b><i>3</i>');
    assert.equal(dom4.find('b')[1].parent().toString(), dom4.toString());
    const el = dom4.at('i');
    el.strip();
    assert.deepEqual(el.parent(), null);
    assert.equal(el.toString(), '<i></i>');

    const dom2 = new DOM(html);
    dom2.at('p').replaceContent('<u>e</u>f');
    assert.equal(dom2.toString(), '<p><u>e</u>f</p>');

    assert.equal(new DOM(`<template>${html}<p>e</p></template>`).toString(), `<template>${html}<p>e</p></template>`);

    assert.equal(new DOM('<template><b>1</b><i>2</i></template>', {xml: true}).at('template > i').text(), '2');

    const dom3 = new DOM('<div>' + '<b>x</b>'.repeat(200000) + '</div>');
    assert.equal(dom3.text({recursive: true}).length, 200000);
    assert.equal(new DOM('a<b>b<i>c</i>d</b>e').text({recursive: true}), 'abcde');
  });
});
