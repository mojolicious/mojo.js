import DOM, {CDATANode, CommentNode, DoctypeNode, ElementNode, FragmentNode, PINode, TextNode} from '../src/dom.ts';
import {SafeString} from '@mojojs/util';
import t from 'tap';

t.test('DOM', t => {
  t.test('HTML fragment', t => {
    const dom = new DOM('<p class="foo">Mojo</p><!-- Test -->', {fragment: true});

    t.ok(dom.currentNode instanceof FragmentNode);
    t.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    t.equal(dom.currentNode.childNodes[0].tagName, 'p');
    t.equal(dom.currentNode.childNodes[0].attributes.class, 'foo');
    t.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    t.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'Mojo');
    t.ok(dom.currentNode.childNodes[1] instanceof CommentNode);
    t.equal(dom.currentNode.childNodes[1].value, ' Test ');
    t.same(dom.currentNode.childNodes[2], undefined);

    t.equal(dom.toString(), '<p class="foo">Mojo</p><!-- Test -->');
    t.equal(new DOM(dom.currentNode.clone()).toString(), '<p class="foo">Mojo</p><!-- Test -->');

    t.end();
  });

  t.test('HTML fragment (<template>)', t => {
    const dom = new DOM('<p>Mojo</p><template><div>Hello</div></template>');

    t.ok(dom.currentNode instanceof FragmentNode);
    t.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    t.equal(dom.currentNode.childNodes[0].tagName, 'p');
    t.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    t.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'Mojo');
    t.ok(dom.currentNode.childNodes[1] instanceof ElementNode);
    t.ok(dom.currentNode.childNodes[1].content instanceof FragmentNode);
    t.ok(dom.currentNode.childNodes[1].content.childNodes[0] instanceof ElementNode);
    t.equal(dom.currentNode.childNodes[1].content.childNodes[0].tagName, 'div');
    t.ok(dom.currentNode.childNodes[1].content.childNodes[0].childNodes[0] instanceof TextNode);
    t.equal(dom.currentNode.childNodes[1].content.childNodes[0].childNodes[0].value, 'Hello');
    t.same(dom.currentNode.childNodes[2], undefined);

    t.equal(dom.toString(), '<p>Mojo</p><template><div>Hello</div></template>');
    t.equal(new DOM(dom.currentNode.clone()).toString(), '<p>Mojo</p><template><div>Hello</div></template>');

    t.end();
  });

  t.test('XML document', t => {
    const dom = new DOM('<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>', {xml: true});

    t.ok(dom.currentNode instanceof FragmentNode);
    t.ok(dom.currentNode.childNodes[0] instanceof ElementNode);
    t.equal(dom.currentNode.childNodes[0].tagName, 'link');
    t.ok(dom.currentNode.childNodes[0].childNodes[0] instanceof TextNode);
    t.equal(dom.currentNode.childNodes[0].childNodes[0].value, 'http://mojolicious.org');
    t.ok(dom.currentNode.childNodes[0].childNodes[1] instanceof PINode);
    t.equal(dom.currentNode.childNodes[0].childNodes[1].value, 'just a test');
    t.ok(dom.currentNode.childNodes[0].childNodes[2] instanceof CDATANode);
    t.equal(dom.currentNode.childNodes[0].childNodes[2].value, 'another test');
    t.same(dom.currentNode.childNodes[0].childNodes[3], undefined);
    t.same(dom.currentNode.childNodes[1], undefined);

    t.equal(dom.toString(), '<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>');
    t.equal(
      new DOM(dom.currentNode.clone(), {xml: true}).toString(),
      '<link>http://mojolicious.org<?just a test?><![CDATA[another test]]></link>'
    );
    t.equal(dom.toString({xml: false}), '<link>');

    t.end();
  });

  t.test('Entities', t => {
    const dom = new DOM('<p class="&lt;foo&gt;">&lt;Mojo&gt;</p>');
    t.equal(dom.currentNode.childNodes[0].attributes.class, '<foo>');
    t.equal(dom.currentNode.childNodes[0].childNodes[0].value, '<Mojo>');
    t.equal(dom.toString(), '<p class="&lt;foo&gt;">&lt;Mojo&gt;</p>');

    const dom2 = new DOM('<link class="&lt;foo&gt;">&lt;Mojo&gt;</link>', {xml: true});
    t.equal(dom2.currentNode.childNodes[0].attributes.class, '<foo>');
    t.equal(dom2.currentNode.childNodes[0].childNodes[0].value, '<Mojo>');
    t.equal(dom2.toString(), '<link class="&lt;foo&gt;">&lt;Mojo&gt;</link>');

    t.end();
  });

  t.test('Tag', t => {
    const dom = new DOM('<p class="foo">Foo</p><div>Bar</div>');
    t.equal(dom.tag, '');
    t.same(dom.matches('*'), false);
    t.equal(dom.at('p').tag, 'p');
    t.same(dom.at('p').matches('div'), false);
    t.same(dom.at('p').matches('p'), true);
    t.same(dom.at('p').matches('*'), true);
    t.equal(dom.at('div').tag, 'div');
    t.equal(dom.at('.foo').tag, 'p');
    t.same(
      dom.find('*').map(el => el.tag),
      ['p', 'div']
    );
    dom.at('.foo').tag = 'div';
    t.equal(dom.at('.foo').tag, 'div');
    t.equal(dom.toString(), '<div class="foo">Foo</div><div>Bar</div>');

    t.end();
  });

  t.test('Attribute', t => {
    const dom = new DOM('<p class="foo">Foo</p><div id="bar">Bar</div>');
    t.same(dom.attr.class, null);
    t.same(Object.keys(dom.attr), []);
    t.equal(dom.at('p').attr.class, 'foo');
    t.equal(dom.at('p').attr['class'], 'foo');
    t.same(dom.at('p').attr.id, null);
    t.same(Object.keys(dom.at('p').attr), ['class']);
    t.equal(dom.at('[id]').attr.id, 'bar');
    t.same(dom.at('[id]').attr.class, null);
    t.same(Object.keys(dom.at('[id]').attr), ['id']);

    const dom2 = new DOM('<p class="foo">Foo</p>');
    dom2.at('p').attr.class += 'bar';
    dom2.at('p').attr.id = 'baz';
    t.equal(dom2.toString(), '<p class="foobar" id="baz">Foo</p>');
    delete dom2.at('p').attr.class;
    t.equal(dom2.toString(), '<p id="baz">Foo</p>');

    t.end();
  });

  t.test('Text', t => {
    const dom = new DOM('<p>Hello Mojo<b>!</b></p>');
    t.equal(dom.text(), '');
    t.equal(dom.text({recursive: true}), 'Hello Mojo!');
    t.equal(dom.at('p').text(), 'Hello Mojo');
    t.equal(dom.at('p').text({recursive: true}), 'Hello Mojo!');
    t.end();
  });

  t.test('Combinators', t => {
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
    t.equal(dom.at('#container #foo').text(), 'Foo');
    t.same(dom.at('#container > #foo'), null);
    t.equal(dom.at('#buttons > #foo').text(), 'Foo');

    t.equal(dom.at('#buttons ~ div').text(), 'Baz');
    t.equal(dom.find('#buttons ~ div')[0].text(), 'Baz');
    t.equal(dom.find('#buttons ~ div')[1].text(), 'Yada');
    t.same(dom.find('#buttons ~ div')[2], null);
    t.equal(dom.find('#buttons + div')[0].text(), 'Baz');
    t.same(dom.find('#buttons + div')[1], null);

    t.same(dom.at('#baz').matches('#buttons + div'), true);
    t.same(dom.at('#yada').matches('#buttons + div'), false);
    t.same(dom.at('#buttons').matches('#buttons + div'), false);
    t.same(dom.at('#yada').matches('#buttons ~ div'), true);
    t.same(dom.at('#baz').matches('#buttons ~ div'), true);
    t.same(dom.at('#logo').matches('#buttons ~ div'), false);
    t.same(dom.matches('#buttons + div'), false);

    t.end();
  });

  t.test('Whitespace as descendant combinator', t => {
    const dom = new DOM('<ul> <li>Ax1</li> </ul>');
    t.equal(dom.at('ul li').text(), 'Ax1');
    t.equal(dom.at('ul\tli').text(), 'Ax1');
    t.equal(dom.at('ul \tli').text(), 'Ax1');
    t.equal(dom.at('ul\t li').text(), 'Ax1');
    t.equal(dom.at('ul\t\tli').text(), 'Ax1');
    t.equal(dom.at('ul\nli').text(), 'Ax1');
    t.equal(dom.at('ul\rli').text(), 'Ax1');
    t.equal(dom.at('ul\fli').text(), 'Ax1');

    const multi = new DOM('<ul><li>A</li><li>B</li></ul>');
    t.same(
      multi.find('ul\tli').map(el => el.text()),
      ['A', 'B']
    );

    const child = new DOM('<ul><li>Ax1</li></ul>');
    t.equal(child.at('ul\t>\tli').text(), 'Ax1');
    t.equal(child.at('ul\n>\nli').text(), 'Ax1');

    t.end();
  });

  t.test('HTML to XML', t => {
    const dom = new DOM('<p data-test data-two="data-two">Hello<br>Mojo!</p>');
    t.equal(dom.at('p').text(), 'HelloMojo!');
    t.equal(dom.toString({xml: true}), '<p data-test="data-test" data-two="data-two">Hello<br />Mojo!</p>');
    t.equal(dom.toString(), '<p data-test data-two="data-two">Hello<br>Mojo!</p>');
    t.end();
  });

  t.test('Select based on parent', t => {
    const dom = new DOM(
      `
      <body>
        <div>test1</div>
        <div><div>test2</div></div>
      </body>`
    );
    t.equal(dom.find('body > div')[0].text(), 'test1');
    t.equal(dom.find('body > div')[1].text(), '');
    t.equal(dom.find('body > div')[2], undefined);
    t.equal(dom.find('body > div > div')[0].text(), 'test2');
    t.equal(dom.find('body > div > div')[1], undefined);
    t.end();
  });

  t.test('Class and ID', t => {
    const dom = new DOM('<div id="id" class="class">a</div>');
    t.equal(dom.at('div#id.class').text(), 'a');
    t.end();
  });

  t.test('A bit of everything (basic navigation)', t => {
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
    t.equal(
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
    t.equal(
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
    t.same(simple.root().tag, '');
    t.same(dom.root().tag, '');
    t.equal(simple.root().children()[0].tag, 'foo');
    t.equal(simple.tag, 'simple');
    t.equal(simple.attr.class, 'working');
    t.equal(simple.text(), 'easy');
    t.equal(simple.parent().tag, 'foo');
    t.equal(simple.parent().attr.bar, 'ba<z');
    t.equal(simple.parent().children()[1].tag, 'test');
    t.equal(simple.toString(), '<simple class="working">easy</simple>');
    simple.parent().attr.bar = 'baz';
    t.equal(simple.parent().attr.bar, 'baz');

    t.equal(dom.at('test#test').tag, 'test');
    t.equal(dom.at('[class$="ing"]').tag, 'simple');
    t.equal(dom.at('[class="working"]').tag, 'simple');
    t.equal(dom.at('[class$=ing]').tag, 'simple');
    t.equal(dom.at('[class=working][class]').tag, 'simple');
    t.equal(dom.at('foo > simple').next().tag, 'test');
    t.equal(dom.at('foo > simple').next().next().tag, 'a');
    t.same(
      dom
        .at('foo > simple')
        .following()
        .map(el => el.tag),
      ['test', 'a']
    );
    t.equal(dom.at('foo > test').previous().tag, 'simple');
    t.same(
      dom
        .at('foo > test')
        .preceding()
        .map(el => el.tag),
      ['simple']
    );

    t.end();
  });

  t.test('Remove elements', t => {
    const dom = new DOM('<div>foo<p>lalala</p><br><i>bar</i></div>');
    dom.remove();
    dom.strip();
    t.equal(dom.toString(), '<div>foo<p>lalala</p><br><i>bar</i></div>');
    dom.at('p').remove();
    t.equal(dom.toString(), '<div>foo<br><i>bar</i></div>');
    dom.at('i').strip();
    t.equal(dom.toString(), '<div>foo<br>bar</div>');
    t.end();
  });

  t.test('Adding nodes', t => {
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
    t.equal(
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
    t.equal(
      dom.toString(),
      `
      <ul>
        24<div>A-1</div>25<li>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C</li>
      </ul>
      <div>D</div>`
    );
    t.equal(dom.at('div').text(), 'A-1');
    t.equal(dom.at('iv'), null);

    dom.prependContent('a').prependContent('lal').prependContent('la');
    t.equal(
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
    t.equal(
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
    t.equal(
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
    t.equal(dom.at('li').text(), 'A4A3A');
    t.equal(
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
    t.equal(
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
    t.equal(
      dom.toString(),
      `lalala
      <ul>
        24<div>A-1<p>A2</p></div><div>D</div>works25<li>A4A3<p>A2</p>A</li>22<p>A1</p>23
        <p>B</p>
        <li>C<p>C2</p>C3 C4C5</li>
      </ul>
      <div>D</div>workslalala`
    );

    t.end();
  });

  t.test('Replace elements', t => {
    const dom = new DOM('<div>foo<p>lalala</p>bar</div>');
    dom.at('p').replace('<foo>bar</foo>');
    t.equal(dom.toString(), '<div>foo<foo>bar</foo>bar</div>');
    dom.at('foo').replace(new DOM('text'));
    t.equal(dom.toString(), '<div>footextbar</div>');

    const dom2 = new DOM('<div>foo</div><div>bar</div>');
    dom2.find('div').forEach(el => el.replace('<p>test</p>'));
    t.equal(dom2.toString(), '<p>test</p><p>test</p>');

    const dom3 = new DOM('<div>foo<p>lalala</p>bar</div>');
    t.equal(dom3.at('div').content(), 'foo<p>lalala</p>bar');
    dom3.at('p').replace('♥');
    t.equal(dom3.toString(), '<div>foo♥bar</div>');
    t.equal(dom3.at('div').content(), 'foo♥bar');

    const dom4 = new DOM('<div>foo<p>lalala</p>bar</div>');
    dom4.at('p').replace('');
    t.equal(dom4.toString(), '<div>foobar</div>');

    const dom5 = new DOM('A<div>B<p>C<b>D<i><u>E</u></i>F</b>G</p><div>H</div></div>I');
    dom5.find(':not(div):not(i):not(u)').forEach(el => el.strip());
    t.equal(dom5.toString(), 'A<div>BCD<i><u>E</u></i>FG<div>H</div></div>I');

    const dom6 = new DOM('<div><div>A</div><div>B</div>C</div>');
    t.equal(dom6.at('div').at('div').text(), 'A');
    dom6
      .at('div')
      .find('div')
      .forEach(el => el.strip());
    t.equal(dom6.toString(), '<div>ABC</div>');

    const dom7 = new DOM('<div><b>♥</b></div>');
    dom7.at('div').replaceContent('<i>☃</i>');
    t.equal(dom7.toString(), '<div><i>☃</i></div>');

    t.end();
  });

  t.test('Pseudo-classes', t => {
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

    t.equal(dom.find(':root')[0].tag, 'form');
    t.equal(dom.find('*:root')[0].tag, 'form');
    t.equal(dom.find('form:root')[0].tag, 'form');
    t.same(dom.find(':root')[1], null);

    t.equal(dom.find(':checked')[0].attr.name, 'groovy');
    t.equal(dom.find('option:checked')[0].attr.value, 'e');
    t.equal(dom.find(':checked')[1].text(), 'E');
    t.equal(dom.find('*:checked')[1].text(), 'E');
    t.equal(dom.find(':checked')[2].text(), 'H');
    t.equal(dom.find(':checked')[3].attr.name, 'I');
    t.same(dom.find(':checked')[4], null);
    t.equal(dom.find('option[selected]')[0].attr.value, 'e');
    t.equal(dom.find('option[selected]')[1].text(), 'H');
    t.same(dom.find('option[selected]')[2], null);
    t.equal(dom.find(':checked[value="e"]')[0].text(), 'E');
    t.equal(dom.find('*:checked[value="e"]')[0].text(), 'E');
    t.equal(dom.find('option:checked[value="e"]')[0].text(), 'E');
    t.equal(dom.at('optgroup option:checked[value="e"]').text(), 'E');
    t.equal(dom.at('select option:checked[value="e"]').text(), 'E');
    t.equal(dom.at('select :checked[value="e"]').text(), 'E');
    t.equal(dom.at('optgroup > :checked[value="e"]').text(), 'E');
    t.equal(dom.at('select *:checked[value="e"]').text(), 'E');
    t.equal(dom.at('optgroup > *:checked[value="e"]').text(), 'E');
    t.same(dom.find(':checked[value="e"]')[1], null);

    t.equal(dom.find(':empty')[0].attr.name, 'user');
    t.equal(dom.find('input:empty')[0].attr.name, 'user');
    t.equal(dom.at(':empty[type^="ch"]').attr.name, 'groovy');
    t.equal(dom.at('p').attr.id, 'content');
    t.equal(dom.at('p:empty').attr.id, 'no_content');

    t.end();
  });

  t.test('More pseudo-classes', t => {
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

    t.same(
      dom.find('li:nth-child(even)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-child(   Even )').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-child(odd)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-child(  ODD  )').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-last-child(odd)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-last-child(even)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );

    t.equal(dom.find(':nth-child(odd)')[0].tag, 'ul');
    t.equal(dom.find(':nth-child(odd)')[1].text(), 'A');
    t.equal(dom.find(':nth-child(1)')[0].tag, 'ul');
    t.equal(dom.find(':nth-child(1)')[1].text(), 'A');
    t.equal(dom.find(':nth-child(  1  )')[1].text(), 'A');
    t.equal(dom.find(':nth-child(+1)')[1].text(), 'A');
    t.equal(dom.find(':nth-last-child(odd)')[0].tag, 'ul');
    t.equal(dom.find(':nth-last-child(odd)')[4].text(), 'H');
    t.equal(dom.find(':nth-last-child(1)')[0].tag, 'ul');
    t.equal(dom.find(':nth-last-child(1)')[1].text(), 'H');

    t.same(
      dom.find('li:nth-child(2n+1)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-child(2n + 1)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-last-child(2n+1)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-child(even)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-last-child( even )').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-child(2n+2)').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-child( 2N + 2 )').map(el => el.text()),
      ['B', 'D', 'F', 'H']
    );
    t.same(
      dom.find('li:nth-last-child(2n+2)').map(el => el.text()),
      ['A', 'C', 'E', 'G']
    );
    t.same(
      dom.find('li:nth-child(4n+1)').map(el => el.text()),
      ['A', 'E']
    );
    t.same(
      dom.find('li:nth-last-child(4n+1)').map(el => el.text()),
      ['D', 'H']
    );
    t.same(
      dom.find('li:nth-child(4n+4)').map(el => el.text()),
      ['D', 'H']
    );
    t.same(
      dom.find('li:nth-last-child(4n+4)').map(el => el.text()),
      ['A', 'E']
    );
    t.same(
      dom.find('li:nth-child(4n)').map(el => el.text()),
      ['D', 'H']
    );
    t.same(
      dom.find('li:nth-child( 4n )').map(el => el.text()),
      ['D', 'H']
    );
    t.same(
      dom.find('li:nth-last-child(4n)').map(el => el.text()),
      ['A', 'E']
    );
    t.same(
      dom.find('li:nth-child(5n-2)').map(el => el.text()),
      ['C', 'H']
    );
    t.same(
      dom.find('li:nth-child( 5n - 2 )').map(el => el.text()),
      ['C', 'H']
    );
    t.same(
      dom.find('li:nth-last-child(5n-2)').map(el => el.text()),
      ['A', 'F']
    );
    t.same(
      dom.find('li:nth-child(-n+3)').map(el => el.text()),
      ['A', 'B', 'C']
    );
    t.same(
      dom.find('li:nth-child( -n + 3 )').map(el => el.text()),
      ['A', 'B', 'C']
    );
    t.same(
      dom.find('li:nth-last-child(-n+3)').map(el => el.text()),
      ['F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(-1n+3)').map(el => el.text()),
      ['A', 'B', 'C']
    );
    t.same(
      dom.find('li:nth-last-child(-1n+3)').map(el => el.text()),
      ['F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(3n)').map(el => el.text()),
      ['C', 'F']
    );
    t.same(
      dom.find('li:nth-last-child(3n)').map(el => el.text()),
      ['C', 'F']
    );
    t.same(
      dom.find('li:nth-child(3)').map(el => el.text()),
      ['C']
    );
    t.same(
      dom.find('li:nth-last-child(+3)').map(el => el.text()),
      ['F']
    );
    t.same(
      dom.find('li:nth-child(1n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(1n-0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(n)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(n)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(n+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(N+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );
    t.same(
      dom.find('li:nth-child(N+0)').map(el => el.text()),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    );

    t.equal(dom.find('li:nth-child(0n+0)').length, 0);
    t.equal(dom.find('li:nth-child(0)').length, 0);
    t.equal(dom.find('li:nth-child()').length, 0);
    t.equal(dom.find('li:nth-child(whatever)').length, 0);

    t.end();
  });

  t.test('Even more pseudo-classes', t => {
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

    t.same(
      dom.find('li:nth-last-child(-n+2)').map(el => el.text()),
      ['H', 'I']
    );
    t.same(
      dom.find('ul :nth-child(odd)').map(el => el.text()),
      ['A', 'C', 'E', 'G', 'I']
    );
    t.same(
      dom.find('li:first-child').map(el => el.text()),
      ['A']
    );
    t.same(
      dom.find('p:first-of-type').map(el => el.text()),
      ['B']
    );
    t.same(
      dom.find('p:last-of-type').map(el => el.text()),
      ['G']
    );
    t.same(
      dom.find('li:last-child').map(el => el.text()),
      ['I']
    );
    t.same(
      dom.find('li:nth-of-type(odd)').map(el => el.text()),
      ['A', 'E', 'H']
    );
    t.same(
      dom.find('ul li:not(:first-child, :last-child)').map(el => el.text()),
      ['C', 'E', 'F', 'H']
    );
    t.same(
      dom.find('ul li:is(:first-child, :last-child)').map(el => el.text()),
      ['A', 'I']
    );
    t.same(
      dom.find('li:nth-last-of-type( odd )').map(el => el.text()),
      ['C', 'F', 'I']
    );
    t.same(
      dom.find('p:nth-of-type(odd)').map(el => el.text()),
      ['B', 'G']
    );
    t.same(
      dom.find('p:nth-last-of-type(odd)').map(el => el.text()),
      ['B', 'G']
    );
    t.same(
      dom.find('ul :nth-child(1)').map(el => el.text()),
      ['A']
    );
    t.same(
      dom.find('ul :first-child').map(el => el.text()),
      ['A']
    );
    t.same(
      dom.find('p:nth-of-type(1)').map(el => el.text()),
      ['B']
    );
    t.same(
      dom.find('p:first-of-type').map(el => el.text()),
      ['B']
    );
    t.same(
      dom.find('li:nth-of-type(1)').map(el => el.text()),
      ['A']
    );
    t.same(
      dom.find('li:first-of-type').map(el => el.text()),
      ['A']
    );
    t.same(
      dom.find('ul :nth-last-child(-n+1)').map(el => el.text()),
      ['I']
    );
    t.same(
      dom.find('ul :last-child').map(el => el.text()),
      ['I']
    );
    t.same(
      dom.find('p:nth-last-of-type(-n+1)').map(el => el.text()),
      ['G']
    );
    t.same(
      dom.find('li:nth-last-of-type(-n+1)').map(el => el.text()),
      ['I']
    );
    t.same(
      dom.find('li:last-of-type').map(el => el.text()),
      ['I']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(li)').map(el => el.text()),
      ['B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(:first-child)').map(el => el.text()),
      ['B', 'C']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(.♥)').map(el => el.text()),
      ['A', 'B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not([class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(li[class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not([class$="♥"][class^="test"])').map(el => el.text()),
      ['A', 'B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(*[class$="♥"])').map(el => el.text()),
      ['A', 'B']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(:nth-child(-n+2))').map(el => el.text()),
      ['C']
    );
    t.same(
      dom.find('ul :nth-child(-n+3):not(:nth-child(1)):not(:nth-child(2))').map(el => el.text()),
      ['C']
    );
    t.same(
      dom.find(':only-child').map(el => el.text()),
      ['J']
    );
    t.same(
      dom.find('div :only-of-type').map(el => el.text()),
      ['J', 'K']
    );
    t.same(
      dom.find('div:only-child').map(el => el.text()),
      ['J']
    );
    t.same(
      dom.find('div div:only-of-type').map(el => el.text()),
      ['J', 'K']
    );
    t.same(
      dom.find('div :nth-child(-n+2)').map(el => el.text()),
      ['J', 'Mojo!', 'K']
    );

    t.end();
  });

  t.test('RSS', t => {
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

    t.same(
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
    t.equal(dom.find('rss')[0].attr.version, '2.0');

    t.same(
      dom
        .at('title')
        .ancestors()
        .map(el => el.tag),
      ['channel', 'rss']
    );
    t.same(
      dom
        .at('title')
        .ancestors('channel')
        .map(el => el.tag),
      ['channel']
    );
    t.same(
      dom
        .at('item')
        .preceding('generator, link')
        .map(el => el.tag),
      ['link', 'generator']
    );
    t.same(
      dom
        .at('title')
        .following('generator, link')
        .map(el => el.tag),
      ['link', 'generator']
    );
    t.same(
      dom
        .at('channel')
        .children('description, link')
        .map(el => el.tag),
      ['link', 'description']
    );

    t.equal(dom.at('extension').attr['foo:id'], 'works');
    t.match(dom.at('[foo\\:id]').text(), /\[awesome\]\]/);
    t.match(dom.at('[foo\\:id="works"]').text(), /\[awesome\]\]/);
    t.equal(dom.find('description')[1].text(), '\n              <p>trololololo>\n            ');
    t.equal(dom.at('pubDate').text(), 'Mon, 12 Jul 2010 20:42:00');
    t.match(dom.at('[foo\\:id*="ork"]').text(), /\[awesome\]\]/);
    t.match(dom.at('[foo\\:id*="orks"]').text(), /\[awesome\]\]/);
    t.match(dom.at('[foo\\:id*="work"]').text(), /\[awesome\]\]/);
    t.match(dom.at('[foo\\:id*="or"]').text(), /\[awesome\]\]/);
    t.equal(dom.toString(), rss);
    t.end();
  });

  t.test('Links', t => {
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

    t.equal(
      dom
        .find(':any-link')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );
    t.equal(
      dom
        .find(':link')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );
    t.equal(
      dom
        .find(':visited')
        .map(el => el.tag)
        .join(','),
      'a,link,area'
    );

    t.equal(dom.at('a:link').text(), 'B');
    t.equal(dom.at('a:any-link').text(), 'B');
    t.equal(dom.at('a:visited').text(), 'B');
    t.equal(dom.at('link:any-link').attr.rel, 'D');
    t.equal(dom.at('link:link').attr.rel, 'D');
    t.equal(dom.at('link:visited').attr.rel, 'D');
    t.equal(dom.at('area:link').attr.alt, 'F');
    t.equal(dom.at('area:any-link').attr.alt, 'F');
    t.equal(dom.at('area:visited').attr.alt, 'F');

    t.end();
  });

  t.test('Unusual order', t => {
    const dom = new DOM('<a href="http://example.com" id="foo" class="bar">Ok!</a>');
    t.equal(dom.at('a:not([href$=foo])[href^=h]').text(), 'Ok!');
    t.same(dom.at('a:not([href$=example.com])[href^=h]'), null);
    t.equal(dom.at('a[href^=h]#foo.bar').text(), 'Ok!');
    t.same(dom.at('a[href^=h]#foo.baz'), null);
    t.equal(dom.at('a[href^=h]#foo:not(b)').text(), 'Ok!');
    t.same(dom.at('a[href^=h]#foo:not(a)'), null);
    t.equal(dom.at('[href^=h].bar:not(b)[href$=m]#foo').text(), 'Ok!');
    t.same(dom.at('[href^=h].bar:not(b)[href$=m]#bar'), null);
    t.equal(dom.at(':not(b)#foo#foo').text(), 'Ok!');
    t.same(dom.at(':not(b)#foo#bar'), null);
    t.equal(dom.at('*:not([href^=h]#foo#bar)').text(), 'Ok!');
    t.same(dom.at('*:not([href^=h]#foo#foo)'), null);

    t.same(dom.at(':is(b)#foo#foo'), null);
    t.equal(dom.at(':is(#foo):not(b).bar').text(), 'Ok!');
    t.same(dom.at(':is(#foo):is(b).bar'), null);
    t.same(dom.at('*:is([href^=h]#foo#bar)'), null);
    t.equal(dom.at('*:is([href^=h]#foo#foo)').text(), 'Ok!');
    t.end();
  });

  t.test('Text matching', t => {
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

    t.equal(dom.at(':text(ero)').text(), 'Zero');
    t.equal(dom.at(':text(Zero)').text(), 'Zero');
    t.equal(dom.at('p:text(Zero)').text(), 'Zero');
    t.same(dom.at('div:text(Zero)'), null);
    t.equal(dom.at('p:text(w)').text(), 'One<Two>');
    t.equal(dom.at(':text(<Two>)').text(), 'One<Two>');
    t.equal(dom.at(':text(Sev)').text(), 'Seven');
    t.equal(dom.at(':text(/^Seven$/)').text(), 'Seven');
    t.equal(dom.at('p a:text(even)').text(), 'Seven');
    t.equal(dom.at(':text(v) :text(e)').text(), 'Seven');
    t.equal(dom.at(':text(eight)').text({recursive: true}), 'Five SixSevenEight');
    t.equal(dom.at(':text(/Ei.ht/)').text({recursive: true}), 'Five SixSevenEight');
    t.equal(dom.at(':text(/ei.ht/i)').text({recursive: true}), 'Five SixSevenEight');
    t.equal(dom.at(':text(/zero/i)').text(), 'Zero');
    t.equal(dom.at(':text(/z\\w+/i)').text(), 'Zero');
    t.same(dom.at(':text(v) :text(x)'), null);
    t.same(dom.at('div:text(x)'), null);
    t.same(dom.at(':text(three)'), null);
    t.same(dom.at(':text(/three/)'), null);
    t.same(dom.at(':text(/zero/)'), null);

    t.end();
  });

  t.test('Wrap elements', t => {
    const dom = new DOM('<a>Test</a>', {xml: true});

    t.equal(`${dom}`, '<a>Test</a>');
    dom.at('a').wrap('<b></b>');
    t.equal(dom.toString(), '<b><a>Test</a></b>');
    dom.at('a').wrap('C<c><d>D</d><e>E</e></c>F');
    t.equal(dom.toString(), '<b>C<c><d>D<a>Test</a></d><e>E</e></c>F</b>');

    dom.at('b').wrap(DOM.newTag('i'));
    t.equal(dom.toString(), '<i><b>C<c><d>D<a>Test</a></d><e>E</e></c>F</b></i>');

    t.end();
  });

  t.test('Wrap content', t => {
    const dom = new DOM('<a>Test</a>', {xml: true});

    t.equal(`${dom}`, '<a>Test</a>');
    dom.wrapContent('<b></b>');
    t.equal(dom.toString(), '<b><a>Test</a></b>');
    dom.at('a').wrapContent('1<e c="d"></e>');
    t.equal(dom.toString(), '<b><a>1<e c="d">Test</e></a></b>');
    dom.at('a').wrapContent('C<c><d>D</d><e>E</e></c>F');
    t.equal(dom.toString(), '<b><a>C<c><d>1<e c="d">Test</e>D</d><e>E</e></c>F</a></b>');

    dom.at('b').wrapContent(DOM.newTag('i'));
    t.equal(dom.toString(), '<b><i><a>C<c><d>1<e c="d">Test</e>D</d><e>E</e></c>F</a></i></b>');

    t.end();
  });

  t.test('Unicode and escaped selectors', t => {
    const dom = new DOM('<html><div id="☃x">Snowman</div><div class="x ♥">Heart</div></html>');

    t.equal(dom.at('#\\n\\002603x').text(), 'Snowman');
    t.equal(dom.at('#\\2603 x').text(), 'Snowman');
    t.equal(dom.at('#\\n\\2603 x').text(), 'Snowman');
    t.equal(dom.at('[id="\\n\\2603 x"]').text(), 'Snowman');
    t.equal(dom.at('[id="\\n\\002603x"]').text(), 'Snowman');
    t.equal(dom.at('[id="\\2603 x"]').text(), 'Snowman');
    t.equal(dom.at('html #\\n\\002603x').text(), 'Snowman');
    t.equal(dom.at('html #\\2603 x').text(), 'Snowman');
    t.equal(dom.at('html #\\n\\2603 x').text(), 'Snowman');
    t.equal(dom.at('html [id="\\n\\2603 x"]').text(), 'Snowman');
    t.equal(dom.at('html [id="\\n\\002603x"]').text(), 'Snowman');
    t.equal(dom.at('html [id="\\2603 x"]').text(), 'Snowman');
    t.equal(dom.at('#☃x').text(), 'Snowman');
    t.equal(dom.at('div#☃x').text(), 'Snowman');
    t.equal(dom.at('html div#☃x').text(), 'Snowman');
    t.equal(dom.at('[id^="☃"]').text(), 'Snowman');
    t.equal(dom.at('div[id^="☃"]').text(), 'Snowman');
    t.equal(dom.at('html div[id^="☃"]').text(), 'Snowman');
    t.equal(dom.at('html > div[id^="☃"]').text(), 'Snowman');
    t.equal(dom.at('[id^=☃]').text(), 'Snowman');
    t.equal(dom.at('div[id^=☃]').text(), 'Snowman');
    t.equal(dom.at('html div[id^=☃]').text(), 'Snowman');
    t.equal(dom.at('html > div[id^=☃]').text(), 'Snowman');
    t.equal(dom.at('.\\n\\002665').text(), 'Heart');
    t.equal(dom.at('.\\2665').text(), 'Heart');
    t.equal(dom.at('html .\\n\\002665').text(), 'Heart');
    t.equal(dom.at('html .\\2665').text(), 'Heart');
    t.equal(dom.at('html [class$="\\n\\002665"]').text(), 'Heart');
    t.equal(dom.at('html [class$="\\2665"]').text(), 'Heart');
    t.equal(dom.at('[class$="\\n\\002665"]').text(), 'Heart');
    t.equal(dom.at('[class$="\\2665"]').text(), 'Heart');
    t.equal(dom.at('.x').text(), 'Heart');
    t.equal(dom.at('html .x').text(), 'Heart');
    t.equal(dom.at('.♥').text(), 'Heart');
    t.equal(dom.at('html .♥').text(), 'Heart');
    t.equal(dom.at('div.♥').text(), 'Heart');
    t.equal(dom.at('html div.♥').text(), 'Heart');
    t.equal(dom.at('[class$="♥"]').text(), 'Heart');
    t.equal(dom.at('div[class$="♥"]').text(), 'Heart');
    t.equal(dom.at('html div[class$="♥"]').text(), 'Heart');
    t.equal(dom.at('html > div[class$="♥"]').text(), 'Heart');
    t.equal(dom.at('[class$=♥]').text(), 'Heart');
    t.equal(dom.at('div[class$=♥]').text(), 'Heart');
    t.equal(dom.at('html div[class$=♥]').text(), 'Heart');
    t.equal(dom.at('html > div[class$=♥]').text(), 'Heart');
    t.equal(dom.at('[class~="♥"]').text(), 'Heart');
    t.equal(dom.at('div[class~="♥"]').text(), 'Heart');
    t.equal(dom.at('html div[class~="♥"]').text(), 'Heart');
    t.equal(dom.at('html > div[class~="♥"]').text(), 'Heart');
    t.equal(dom.at('[class~=♥]').text(), 'Heart');
    t.equal(dom.at('div[class~=♥]').text(), 'Heart');
    t.equal(dom.at('html div[class~=♥]').text(), 'Heart');
    t.equal(dom.at('html > div[class~=♥]').text(), 'Heart');
    t.equal(dom.at('[class~="x"]').text(), 'Heart');
    t.equal(dom.at('div[class~="x"]').text(), 'Heart');
    t.equal(dom.at('html div[class~="x"]').text(), 'Heart');
    t.equal(dom.at('html > div[class~="x"]').text(), 'Heart');
    t.equal(dom.at('[class~=x]').text(), 'Heart');
    t.equal(dom.at('div[class~=x]').text(), 'Heart');
    t.equal(dom.at('html div[class~=x]').text(), 'Heart');
    t.equal(dom.at('html > div[class~=x]').text(), 'Heart');

    t.end();
  });

  t.test('Generate selector', t => {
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

    t.same(dom.selector(), null);
    t.equal(dom.at('#a').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(1)');
    t.equal(dom.at(dom.at('#a').selector()).text(), 'A');
    t.equal(dom.at('#b').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(2)');
    t.equal(dom.at(dom.at('#b').selector()).text(), 'B');
    t.equal(dom.at('#c').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(3)');
    t.equal(dom.at(dom.at('#c').selector()).text(), 'C');
    t.equal(dom.at('#d').selector(), 'html:nth-child(1) > body:nth-child(2) > p:nth-child(4)');
    t.equal(dom.at(dom.at('#d').selector()).text(), 'D');
    t.equal(dom.at('title').selector(), 'html:nth-child(1) > head:nth-child(1) > title:nth-child(1)');
    t.equal(dom.at(dom.at('title').selector()).text(), 'Test');
    t.equal(dom.at('html').selector(), 'html:nth-child(1)');

    t.end();
  });

  t.test('Form values', t => {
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

    t.same(dom.at('p').val(), null);
    t.equal(dom.at('input').val(), 'A');
    t.equal(dom.at('input:checked').val(), 'B');
    t.equal(dom.at('input:checked[type=radio]').val(), 'C');
    t.same(dom.at('select').val(), ['I', 'J']);
    t.equal(dom.at('select option').val(), 'F');
    t.equal(dom.at('select optgroup option:not([selected])').val(), 'H');
    t.equal(dom.find('select')[1].at('option').val(), 'N');
    t.same(dom.find('select')[1].val(), null);
    t.same(dom.find('select')[2].val(), null);
    t.equal(dom.find('select')[2].at('option').val(), 'Q');
    t.equal(dom.at('select[disabled]').val(), 'Y');
    t.equal(dom.find('select')[4].val(), 'D');
    t.equal(dom.find('select')[4].at('option').val(), 'R');
    t.equal(dom.at('textarea').val(), 'M');
    t.equal(dom.at('button').val(), 'O');
    t.equal(dom.at('form').find('input')[8].val(), 'P');
    t.equal(dom.at('input[name=q]').val(), 'on');
    t.equal(dom.at('input[name=r]').val(), 'on');
    t.same(dom.at('input[name=s]').val(), null);
    t.equal(dom.at('input[name=t]').val(), '');
    t.same(dom.at('input[name=u]').val(), null);

    t.end();
  });

  t.test('Namespaces', t => {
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

    t.same(dom.namespace(), null);
    t.equal(dom.at('book comment').namespace(), 'uri:default-ns');
    t.equal(dom.at('book comment').text(), 'rocks!');
    t.equal(dom.at('book nons section').namespace(), '');
    t.equal(dom.at('book nons section').text(), 'Nothing');
    t.equal(dom.at('book meta number').namespace(), 'uri:isbn-ns');
    t.equal(dom.at('book meta number').text(), '978-0596000271');
    t.equal(dom.children('book')[0].attr.xmlns, 'uri:default-ns');
    t.same(dom.children('k:book')[0], null);
    t.same(dom.children('ook')[0], null);
    t.same(dom.at('k:book'), null);
    t.same(dom.at('ook'), null);
    t.same(dom.at('[bk]'), null);
    t.same(dom.at('[k]'), null);
    t.equal(dom.at('number').ancestors('meta')[0].attr.xmlns, 'uri:meta-ns');
    t.same(dom.at('nons').matches('book > nons'), true);
    t.same(dom.at('title').matches('book > nons > section'), false);

    t.end();
  });

  t.test('Yadis', t => {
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

    t.equal(dom.at('XRDS').namespace(), 'xri://$xrds');
    t.equal(dom.at('XRD').namespace(), 'xri://$xrd*($v*2.0)');
    const service = dom.find('XRDS XRD Service');
    t.equal(service[0].at('Type').text(), 'http://o.r.g/sso/2.0');
    t.equal(service[0].namespace(), 'xri://$xrd*($v*2.0)');
    t.equal(service[1].at('Type').text(), 'http://o.r.g/sso/1.0');
    t.equal(service[1].namespace(), 'xri://$xrd*($v*2.0)');
    t.same(service[2], null);
    t.equal(service.length, 2);

    t.end();
  });

  t.test('Yadis (roundtrip with namespace)', t => {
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

    t.equal(dom.at('XRDS').namespace(), 'xri://$xrds');
    t.equal(dom.at('XRD').namespace(), 'xri://$xrd*($v*2.0)');
    const service = dom.find('XRDS XRD Service');
    t.equal(service[0].at('Type').text(), 'http://o.r.g/sso/3.0');
    t.equal(service[0].namespace(), 'xri://$xrd*($v*2.0)');
    t.equal(service[1].at('Type').text(), 'http://o.r.g/sso/4.0');
    t.equal(service[1].namespace(), 'xri://$xrds');
    t.equal(service[2].at('Type').text(), 'http://o.r.g/sso/2.0');
    t.equal(service[2].namespace(), 'xri://$xrd*($v*2.0)');
    t.equal(service[3].at('Type').text(), 'http://o.r.g/sso/1.0');
    t.equal(service[3].namespace(), 'xri://$xrd*($v*2.0)');
    t.same(service[4], null);
    t.equal(service.length, 4);
    t.equal(dom.at('[Test="23"]').text(), 'http://o.r.g/sso/1.0');
    t.equal(dom.at('[test="23"]').text(), 'http://o.r.g/sso/2.0');
    t.equal(dom.toString(), yadis);

    t.end();
  });

  t.test('Create tags', t => {
    t.equal(DOM.newTag('p', {}, 'Test').toString(), '<p>Test</p>');
    t.equal(DOM.newTag('p', 'Test').toString(), '<p>Test</p>');
    t.equal(DOM.newTag('p', new SafeString(DOM.newTag('i', 'Tes&t').toString())).toString(), '<p><i>Tes&amp;t</i></p>');
    t.equal(DOM.newTag('div').toString(), '<div></div>');
    t.equal(DOM.newTag('div', {id: 'foo', class: 'bar baz'}).toString(), '<div id="foo" class="bar baz"></div>');
    t.equal(
      DOM.newTag('div', {id: 'f&oo'}, new SafeString(DOM.newTag('i', {}, 'I ♥ Mojo&!').toString())).toString(),
      '<div id="f&amp;oo"><i>I ♥ Mojo&amp;!</i></div>'
    );

    t.equal(DOM.newTag('input', {type: 'checkbox', checked: ''}).toString(), '<input type="checkbox" checked>');
    t.equal(DOM.newTag('input', {type: 'checkbox', checked: true}).toString(), '<input type="checkbox" checked>');
    t.equal(DOM.newTag('input', {type: 'checkbox', checked: false}).toString(), '<input type="checkbox">');
    t.equal(
      DOM.newTag('input', {type: 'checkbox', checked: 'checked'}).toString(),
      '<input type="checkbox" checked="checked">'
    );

    t.equal(DOM.newTag('area').toString(), '<area>');
    t.equal(DOM.newTag('base').toString(), '<base>');
    t.equal(DOM.newTag('br').toString(), '<br>');
    t.equal(DOM.newTag('col').toString(), '<col>');
    t.equal(DOM.newTag('embed').toString(), '<embed>');
    t.equal(DOM.newTag('hr').toString(), '<hr>');
    t.equal(DOM.newTag('img').toString(), '<img>');
    t.equal(DOM.newTag('input').toString(), '<input>');
    t.equal(DOM.newTag('keygen').toString(), '<keygen>');
    t.equal(DOM.newTag('link').toString(), '<link>');
    t.equal(DOM.newTag('menuitem').toString(), '<menuitem>');
    t.equal(DOM.newTag('meta').toString(), '<meta>');
    t.equal(DOM.newTag('param').toString(), '<param>');
    t.equal(DOM.newTag('source').toString(), '<source>');
    t.equal(DOM.newTag('track').toString(), '<track>');
    t.equal(DOM.newTag('wbr').toString(), '<wbr>');

    t.equal(DOM.newTag('base').toString({xml: true}), '<base></base>');
    t.equal(DOM.newTag('link').toString({xml: true}), '<link></link>');

    t.equal(
      DOM.newTag('div', {data: {'f-o-o': 'bar', baz: 'yada'}}).toString(),
      '<div data-f-o-o="bar" data-baz="yada"></div>'
    );
    t.equal(
      DOM.newTag('div', {data: {foo: 'bar', baz: 'yada'}, class: 'test'}, 'Hello World!').toString(),
      '<div data-foo="bar" data-baz="yada" class="test">Hello World!</div>'
    );
    t.equal(
      DOM.newTag('div', {data: 'test'}, 'Hello World!').toString({xml: true}),
      '<div data="test">Hello World!</div>'
    );
    t.equal(
      DOM.newTag('div', {'data-one': 'One', 'data-two': 'Two'}, 'Hello World!').toString({xml: true}),
      '<div data-one="One" data-two="Two">Hello World!</div>'
    );
    t.equal(
      DOM.newTag('div', {'data-one': 'One', data: {two: 'Two'}}, 'Hello World!').toString({xml: true}),
      '<div data-one="One" data-two="Two">Hello World!</div>'
    );

    t.end();
  });

  t.test('Script tag', t => {
    const dom = new DOM(`<script charset="utf-8">alert('lalala');</script>`);
    t.equal(dom.at('script').text(), `alert('lalala');`);
    t.equal(dom.toString(), `<script charset="utf-8">alert('lalala');</script>`);

    t.end();
  });

  t.test('Script tag with HTML comment containing nested script tags', t => {
    const dom = new DOM(`<script> console.log("<!--"); </script>`);
    t.equal(dom.at('script').text(), ` console.log("<!--"); `);

    const dom2 = new DOM(`<script> console.log("<!-- <script> -->"); </script>`);
    t.equal(dom2.at('script').text(), ` console.log("<!-- <script> -->"); `);

    const dom3 = new DOM(`<script> console.log("<!-- <script> </script>"); </script>`);
    t.equal(dom3.at('script').text(), ` console.log("<!-- <script> </script>"); `);

    const dom4 = new DOM(`<script> console.log("<!-- <script> </script> -->"); </script>`);
    t.equal(dom4.at('script').text(), ` console.log("<!-- <script> </script> -->"); `);

    t.end();
  });

  t.test('Script tag with HTML comment containing stray characters', t => {
    const dom = new DOM('<script>/* <!-- <foo --> */</script>');
    t.equal(dom.at('script').text(), '/* <!-- <foo --> */');

    const dom2 = new DOM('<script>/* <!-- a-b --> */</script>');
    t.equal(dom2.at('script').text(), '/* <!-- a-b --> */');

    t.end();
  });

  t.test('HTML5 (unquoted values)', t => {
    const dom = new DOM('<div id = test foo ="bar" class=tset bar=/baz/ value baz=//>works</div>');
    t.equal(dom.at('#test').text(), 'works');
    t.equal(dom.toString(), '<div id="test" foo="bar" class="tset" bar="/baz/" value baz="//">works</div>');

    t.end();
  });

  t.test('HTML1 (single quotes, uppercase tags and whitespace in attributes)', t => {
    const dom = new DOM(`<DIV id = 'test' foo ='bar' class= "tset">works</DIV>`);
    t.equal(dom.at('#test').text(), 'works');
    t.equal(dom.toString(), '<div id="test" foo="bar" class="tset">works</div>');

    t.end();
  });

  t.test('Looks remotely like HTML', t => {
    const dom = new DOM('<!DOCTYPE H "-/W/D HT 4/E">☃<title class=test>♥</title>☃');
    t.equal(dom.at('title').text(), '♥');
    t.equal(dom.toString(), '<!DOCTYPE H "-/W/D HT 4/E">☃<title class="test">♥</title>☃');

    t.end();
  });

  t.test('Markup characters in attribute values', t => {
    const dom = new DOM(`<div id="<a>" \n test='='>Test<div id='><' /></div>`);
    t.equal(dom.at('[id="<a>"]').text(), 'Test');
    t.equal(dom.toString(), '<div id="&lt;a&gt;" test="=">Test<div id="&gt;&lt;"></div></div>');

    t.end();
  });

  t.test('Empty attributes', t => {
    const dom = new DOM(`<div test="" test2='' />`);
    t.equal(dom.at('div').attr.test, '');
    t.equal(dom.at('div').attr.test2, '');
    t.equal(dom.toString(), '<div test test2></div>');

    t.end();
  });

  t.test('Multi-line attribute', t => {
    const dom = new DOM('<div class="line1\nline2" />');
    t.equal(dom.at('.line1').tag, 'div');
    t.equal(dom.toString(), '<div class="line1\nline2"></div>');

    t.end();
  });

  t.test('Entities in attributese', t => {
    const dom = new DOM('<a href="/?foo&lt=bar"></a>');
    t.equal(dom.at('a').attr.href, '/?foo&lt=bar');
    t.equal(dom.toString(), '<a href="/?foo&amp;lt=bar"></a>');

    t.end();
  });

  t.test('Whitespaces before closing bracket', t => {
    const dom = new DOM('<div >content</div>');
    t.equal(dom.at('div').text(), 'content');
    t.equal(dom.toString(), '<div>content</div>');

    t.end();
  });

  t.test('Whitespaces before closing bracket', t => {
    const dom = new DOM(`
    <html>
      <head>
        <title>foo</title>
      <body>bar`);
    t.equal(dom.at('html > head > title').text(), 'foo');
    t.equal(dom.at('html > body').text(), 'bar');

    t.end();
  });

  t.test('Auto-close tag', t => {
    const dom = new DOM('<p><div />');
    t.equal(dom.toString(), '<p></p><div></div>');

    t.end();
  });

  t.test('No auto-close in scope', t => {
    const dom = new DOM('<p><svg><div /></svg>');
    t.equal(dom.toString(), '<p><svg><div></div></svg></p>');

    const dom2 = new DOM('<p><math><div /></math>');
    t.equal(dom2.toString(), '<p><math><div></div></math></p>');

    t.end();
  });

  t.test('Auto-close scope', t => {
    const dom = new DOM('<p><svg></p>');
    t.equal(dom.toString(), '<p><svg></svg></p>');

    const dom2 = new DOM('<p><math>');
    t.equal(dom2.toString(), '<p><math></math></p>');

    t.end();
  });

  t.test('image', t => {
    const dom = new DOM('<image src="foo.png">test');
    t.equal(dom.at('img').attr.src, 'foo.png');
    t.equal(dom.toString(), '<img src="foo.png">test');

    t.end();
  });

  t.test('title', t => {
    const dom = new DOM('<title> <p>test&lt;</title>');
    t.equal(dom.at('title').text(), ' <p>test<');
    t.equal(dom.toString(), '<title> &lt;p&gt;test&lt;</title>');

    const dom2 = new DOM('<title>&lt;/title&gt;&lt;img src=x onerror=alert(1)&gt;</title>');
    t.equal(dom2.at('title').text(), '</title><img src=x onerror=alert(1)>');
    t.equal(dom2.toString(), '<title>&lt;/title&gt;&lt;img src=x onerror=alert(1)&gt;</title>');

    t.end();
  });

  t.test('textarea', t => {
    const dom = new DOM('<textarea id="a"> <p>test&lt;</textarea>');
    t.equal(dom.at('textarea').text(), ' <p>test<');
    t.equal(dom.toString(), '<textarea id="a"> &lt;p&gt;test&lt;</textarea>');

    const dom2 = new DOM('<textarea>&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;</textarea>');
    t.equal(dom2.at('textarea').text(), '</textarea><script>alert(1)</script>');
    t.equal(dom2.toString(), '<textarea>&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;</textarea>');

    t.end();
  });

  t.test('Optional "li" tags', t => {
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

    t.equal(dom.find('ul > li > ol > li')[0].text(), 'F\n          ');
    t.equal(dom.find('ul > li > ol > li')[1].text(), 'G\n        ');
    t.equal(dom.find('ul > li')[1].text(), 'A');
    t.equal(dom.find('ul > li')[2].text(), 'B\n      ');
    t.equal(dom.find('ul > li')[3].text(), 'C');
    t.equal(dom.find('ul > li')[4].text(), 'D\n      ');
    t.equal(dom.find('ul > li')[5].text(), 'E\n    ');

    t.end();
  });

  t.test('Optional "p" tag', t => {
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

    t.equal(dom.find('div > p')[0].text(), 'A');
    t.equal(dom.find('div > p')[1].text(), 'B\n      ');
    t.equal(dom.find('div > p')[2].text(), 'C');
    t.equal(dom.find('div > p')[3].text(), 'D');
    t.equal(dom.find('div > p')[4].text(), 'E\n      ');
    t.equal(dom.find('div > p')[5].text(), 'FG\n      ');
    t.equal(dom.find('div > p')[6].text(), 'H\n    ');
    t.equal(dom.find('div > p > p').length, 0);
    t.equal(dom.at('div > p > img').attr.src, 'foo.png');
    t.equal(dom.at('div > div').text(), 'X');

    t.end();
  });

  t.test('Optional "dt" and "dd" tags', t => {
    const dom = new DOM(`
    <dl>
      <dt>A</dt>
      <DD>B
      <dt>C</dt>
      <dd>D
      <dt>E
      <dd>F
    </dl>`);
    t.equal(dom.find('dl > dt')[0].text(), 'A');
    t.equal(dom.find('dl > dd')[0].text(), 'B\n      ');
    t.equal(dom.find('dl > dt')[1].text(), 'C');
    t.equal(dom.find('dl > dd')[1].text(), 'D\n      ');
    t.equal(dom.find('dl > dt')[2].text(), 'E\n      ');
    t.equal(dom.find('dl > dd')[2].text(), 'F\n    ');

    t.end();
  });

  t.test('Optional "rp" and "rt" tags', t => {
    const dom = new DOM(`
    <ruby>
      <rp>A</rp>
      <RT>B
      <rp>C</rp>
      <rt>D
      <rp>E
      <rt>F
    </ruby>`);

    t.equal(dom.find('ruby > rp')[0].text(), 'A');
    t.equal(dom.find('ruby > rt')[0].text(), 'B\n      ');
    t.equal(dom.find('ruby > rp')[1].text(), 'C');
    t.equal(dom.find('ruby > rt')[1].text(), 'D\n      ');
    t.equal(dom.find('ruby > rp')[2].text(), 'E\n      ');
    t.equal(dom.find('ruby > rt')[2].text(), 'F\n    ');

    t.end();
  });

  t.test('Optional "optgroup" and "option" tags', t => {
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

    t.equal(dom.find('div > optgroup')[0].text(), 'A\n        \n        ');
    t.equal(dom.find('div > optgroup > #foo')[0].text(), 'B\n        ');
    t.equal(dom.find('div > optgroup > option')[1].text(), 'C');
    t.equal(dom.find('div > optgroup > option')[2].text(), 'D\n      ');
    t.equal(dom.find('div > optgroup')[1].text(), 'E\n        ');
    t.equal(dom.find('div > optgroup > option')[3].text(), 'F\n      ');
    t.equal(dom.find('div > optgroup')[2].text(), 'G\n        ');
    t.equal(dom.find('div > optgroup > option')[4].text(), 'H\n    ');

    t.end();
  });

  t.test('Optional "colgroup" tag', t => {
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

    t.equal(dom.find('table > col')[0].attr.id, 'morefail');
    t.equal(dom.find('table > col')[1].attr.id, 'fail');
    t.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    t.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    t.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');

    t.end();
  });

  t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', t => {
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

    t.equal(dom.at('table > thead > tr > th').text(), 'A');
    t.equal(dom.find('table > thead > tr > th')[1].text(), 'D\n      ');
    t.equal(dom.at('table > tbody > tr > td').text(), 'B\n    ');
    t.equal(dom.at('table > tfoot > tr > td').text(), 'C\n      ');

    t.end();
  });

  t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', t => {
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

    t.equal(dom.find('table > col')[0].attr.id, 'morefail');
    t.equal(dom.find('table > col')[1].attr.id, 'fail');
    t.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    t.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    t.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');
    t.equal(dom.at('table > thead > tr > th').text(), 'A');
    t.equal(dom.find('table > thead > tr > th')[1].text(), 'D\n      ');
    t.equal(dom.at('table > tbody > tr > td').text(), 'B\n      ');
    t.equal(
      dom
        .find('table > tbody > tr > td')
        .map(el => el.text())
        .join('\n'),
      'B\n      \nE\n    '
    );

    t.end();
  });

  t.test('Optional "thead", "tbody", "tfoot", "tr", "th" and "td" tags', t => {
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

    t.equal(dom.find('table > colgroup > col')[0].attr.id, 'foo');
    t.equal(dom.find('table > colgroup > col')[1].attr.class, 'foo');
    t.equal(dom.find('table > colgroup > col')[2].attr.id, 'bar');
    t.equal(dom.at('table > tbody > tr > td').text(), 'B\n    ');

    t.end();
  });

  t.test('Optional "tr" and "td" tags', t => {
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

    t.equal(dom.find('table > tr > td')[0].text(), 'A\n        ');
    t.equal(dom.find('table > tr > td')[1].text(), 'B');
    t.equal(dom.find('table > tr > td')[2].text(), 'C\n      ');
    t.equal(dom.find('table > tr > td')[3].text(), 'D\n    ');

    t.end();
  });

  t.test('Real world table', t => {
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

    t.equal(dom.find('html > head > title')[0].text(), 'Real World!');
    t.equal(dom.find('html > body > p')[0].text(), 'Just a test\n      ');
    t.equal(dom.find('p')[0].text(), 'Just a test\n      ');
    t.equal(dom.find('thead > tr > .three')[0].text(), 'Three\n            ');
    t.equal(dom.find('thead > tr > .four')[0].text(), 'Four\n        ');
    t.equal(dom.find('tbody > tr > .beta')[0].text(), 'Beta\n            ');
    t.equal(dom.find('tbody > tr > .gamma')[0].text(), '\n            ');
    t.equal(dom.find('tbody > tr > .gamma > a')[0].text(), 'Gamma');
    t.equal(dom.find('tbody > tr > .alpha')[1].text(), 'Alpha Two\n            ');
    t.equal(dom.find('tbody > tr > .gamma > a')[1].text(), 'Gamma Two');

    t.end();
  });

  t.test('Real world list', t => {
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

    t.equal(dom.find('html > head > title')[0].text(), 'Real World!');
    t.equal(dom.find('body > ul > li')[0].text(), '\n          Test\n          \n          123\n          ');
    t.equal(dom.find('body > ul > li > p')[0].text(), '\n  \n        ');
    t.equal(dom.find('body > ul > li')[1].text(), '\n          Test\n          \n          321\n          ');
    t.equal(dom.find('body > ul > li > p')[1].text(), '\n        ');
    t.equal(
      dom.find('body > ul > li')[1].text({recursive: true}),
      '\n          Test\n          \n          321\n          \n        '
    );
    t.equal(dom.find('body > ul > li > p')[1].text({recursive: true}), '\n        ');
    t.equal(
      dom.find('body > ul > li')[2].text(),
      '\n          Test\n          3\n          2\n          1\n          '
    );
    t.equal(dom.find('body > ul > li > p')[2].text(), '\n      ');
    t.equal(
      dom.find('body > ul > li')[2].text({recursive: true}),
      '\n          Test\n          3\n          2\n          1\n          \n      '
    );
    t.equal(dom.find('body > ul > li > p')[2].text({recursive: true}), '\n      ');

    t.end();
  });

  t.test('Real world JavaScript and CSS', t => {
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

    t.equal(dom.find('html > body')[0].text(), 'Foo!');
    t.equal(dom.find('html > head > style')[0].text(), "#style { foo: style('<test>'); }");
    t.equal(
      dom.find('html > head > script')[0].text(),
      "\n          if (a < b) {\n            alert('<123>');\n          }\n        "
    );

    t.end();
  });

  t.test('More real world JavaScript', t => {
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

    t.equal(dom.at('title').text(), 'Foo');
    t.equal(dom.find('html > head > script')[0].attr.src, '/js/one.js');
    t.equal(dom.find('html > head > script')[1].attr.src, '/js/two.js');
    t.equal(dom.find('html > head > script')[2].attr.src, '/js/three.js');
    t.equal(dom.find('html > head > script')[2].text(), '');
    t.equal(dom.at('html > body').text(), 'Bar');

    t.end();
  });

  t.test('Even more real world JavaScript', t => {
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

    t.equal(dom.at('title').text(), 'Foo');
    t.equal(dom.find('html > head > script')[0].attr.src, '/js/one.js');
    t.equal(dom.find('html > head > script')[1].attr.src, '/js/two.js');
    t.equal(dom.find('html > head > script')[2].attr.src, '/js/three.js');
    t.equal(dom.find('html > head > script')[2].text(), '\n      </head>\n      <body>Bar</body>\n    </html>');

    t.end();
  });

  t.test('Broken "font" block and useless end tags', t => {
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

    t.equal(dom.at('html > head > title').text(), 'Test');
    t.equal(dom.at('html body table tr td > font').text(), 'test');

    t.end();
  });

  t.test('Different broken "font" block', t => {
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

    t.equal(dom.at('html > head > title').text(), 'Test');
    t.equal(dom.find('html > body > font > table > tr > td')[0].text(), 'test1');
    t.equal(dom.find('html > body > font > table > tr > td')[1].text(), 'test2\n        ');

    t.end();
  });

  t.test('Broken "font" and "div" blocks', t => {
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

    t.equal(dom.at('html head title').text(), 'Test');
    t.equal(dom.at('html body font > div').text(), 'test1\n          \n      ');
    t.equal(dom.at('html body font > div > div').text(), 'test2\n        ');

    t.end();
  });

  t.test('Broken "div" blocks', t => {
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

    t.equal(dom.at('html head title').text(), 'Test');
    t.equal(dom.at('html body div table tr td > div').text(), 'test');

    t.end();
  });

  t.test('And another broken "font" block', t => {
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

    t.equal(dom.at('html > head > title').text(), 'Test');
    t.equal(dom.find('html body table tr > td > font')[0].text(), 'test1');
    t.equal(dom.find('html body table tr > td')[1].text(), 'x1');
    t.equal(dom.find('html body table tr > td')[2].text(), 'test2');
    t.equal(dom.find('html body table tr > td')[3].text(), 'x2');
    t.equal(dom.find('html body table tr > td')[5], undefined);
    t.equal(dom.find('html body table tr > td').length, 5);
    t.equal(dom.find('html body table tr > td > font')[1].text(), 'test3');
    t.equal(dom.find('html body table tr > td > font')[2], undefined);
    t.equal(dom.find('html body table tr > td > font').length, 2);

    t.equal(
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

    t.end();
  });

  t.test('A collection of wonderful screwups', t => {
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

    t.equal(dom.at('#screw-up > b').text(), '>la<>la<<>>la<');
    t.equal(dom.at('#screw-up .ewww > a > img').attr.src, '/test.png');
    t.equal(dom.find('#screw-up .ewww > img')[0].attr.src, '/test2.png');
    t.equal(dom.find('#screw-up .ewww > img')[1], undefined);
    t.equal(dom.find('#screw-up .ewww > img').length, 1);

    t.end();
  });

  t.test('Broken "br" tag', t => {
    const dom = new DOM('<br< abc abc abc abc abc abc abc abc<p>Test</p>');
    t.equal(dom.at('p').text(), 'Test');
    t.equal(dom.toString(), '&lt;br&lt; abc abc abc abc abc abc abc abc<p>Test</p>');

    t.end();
  });

  t.test('Runaway "<"', t => {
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
    t.equal(dom.at('.test').text(), 'works');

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
    t.equal(dom2.at('.test').text(), 'too');

    t.end();
  });

  t.test('XML name characters', t => {
    const dom = new DOM('<Foo><1a>foo</1a></Foo>', {xml: true});
    t.equal(dom.at('Foo').text(), '<1a>foo</1a>');
    t.equal(dom.toString(), '<Foo>&lt;1a&gt;foo&lt;/1a&gt;</Foo>');

    const dom2 = new DOM('<Foo><.a>foo</.a></Foo>', {xml: true});
    t.equal(dom2.at('Foo').text(), '<.a>foo</.a>');
    t.equal(dom2.toString(), '<Foo>&lt;.a&gt;foo&lt;/.a&gt;</Foo>');

    const dom3 = new DOM('<Foo><-a>foo</-a></Foo>', {xml: true});
    t.equal(dom3.at('Foo').text(), '<-a>foo</-a>');
    t.equal(dom3.toString(), '<Foo>&lt;-a&gt;foo&lt;/-a&gt;</Foo>');

    const dom4 = new DOM('<Foo><a1>foo</a1></Foo>', {xml: true});
    t.equal(dom4.at('Foo a1').text(), 'foo');
    t.equal(dom4.toString(), '<Foo><a1>foo</a1></Foo>');

    const dom5 = new DOM('<Foo><.>foo</.></Foo>', {xml: true});
    t.equal(dom5.at('Foo').text(), '<.>foo</.>');
    t.equal(dom5.toString(), '<Foo>&lt;.&gt;foo&lt;/.&gt;</Foo>');

    const dom6 = new DOM('<Foo><a .b -c 1>foo</a></Foo>', {xml: true});
    t.equal(dom6.at('Foo').text(), '<a .b -c 1>foo');
    t.equal(dom6.toString(), '<Foo>&lt;a .b -c 1&gt;foo</Foo>');

    const dom7 = new DOM('<こんにちは こんにちは="こんにちは">foo</こんにちは>', {xml: true});
    t.equal(dom7.at('こんにちは').text(), 'foo');
    t.equal(dom7.at('こんにちは').attr['こんにちは'], 'こんにちは');
    t.equal(dom7.toString(), '<こんにちは こんにちは="こんにちは">foo</こんにちは>');

    const dom8 = new DOM('<😄 😄="😄">foo</😄>', {xml: true});
    t.equal(dom8.at('😄').text(), 'foo');
    t.equal(dom8.at('😄').attr['😄'], '😄');
    t.equal(dom8.toString(), '<😄 😄="😄">foo</😄>');

    t.end();
  });

  t.test('Runaway "<"', t => {
    const dom = new DOM(`
      <!DOCTYPE html>
      <h1>Welcome to HTML</h1>
      <script>
          console.log('< /script> is safe');
          /* <div>XXX this is not a div element</div> */
      </script>
    `);
    t.match(dom.at('script').text(), /console\.log.+< \/script>.+this is not a div element/s);

    const dom2 = new DOM(`
    <!DOCTYPE html>
    <h1>Welcome to HTML</h1>
    <script>
        console.log('this is a script element and should be executed');
    // </script asdf> <p>
        console.log('this is not a script');
        // <span data-wtf="</script>">:-)</span>
  `);
    t.match(dom2.at('script').text(), /console\.log.+executed.+\/\//s);
    t.match(dom2.at('p').text(), /console\.log.+this is not a script/s);
    t.equal(dom2.at('span').text(), ':-)');

    const dom3 = new DOM(`
    <!DOCTYPE html>
    <h1>Welcome to HTML</h1>
    <div>
      <script> console.log('</scriptxyz is safe'); </script>
    </div>
  `);
    t.match(dom3.at('script').text(), /console\.log.+scriptxyz is safe/s);
    t.match(dom3.at('div').text(), /^\s+$/s);

    t.end();
  });

  t.test('Very broken long attribute value', t => {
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
    t.equal(dom.at('html > head > title').text(), 'Test');

    t.end();
  });

  t.test('Very broken long attribute value (alternative)', t => {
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
    t.equal(dom.at('html > head > title').text(), 'Test');

    t.end();
  });

  t.test('Descendant combinator chain with non-matching selector', t => {
    const dom = new DOM('<div> '.repeat(100) + '</div> '.repeat(100));
    t.same(
      dom.find('#gobbledygook * * * *').map(el => el.toString()),
      []
    );
    t.same(dom.at('#gobbledygook * * * *'), null);
    t.same(
      dom.find('* * * * #gobbledygook').map(el => el.toString()),
      []
    );
    t.same(dom.at('* * * * #gobbledygook'), null);

    const exists = new DOM('<div id="x"><a><b><c><d>ok</d></c></b></a></div>');
    t.equal(exists.at('#x * * * *').text(), 'ok');

    t.end();
  });

  t.test('Abrupt and bang-terminated comments', t => {
    const dom = new DOM('<!DOCTYPE html>\n<!--> <p>OK</p> <!-- -->');
    t.equal(dom.at('p').text(), 'OK');

    const dom2 = new DOM('<!DOCTYPE html>\n<!---> <p>OK</p> <!-- -->');
    t.equal(dom2.at('p').text(), 'OK');

    const dom3 = new DOM('<!DOCTYPE html>\n<!-- --!> <p>OK</p> <!-- -->');
    t.equal(dom3.at('p').text(), 'OK');

    t.end();
  });

  t.test('Comment is not terminated by "-- >"', t => {
    const dom = new DOM('<!-- a > -- > b <blink>c</blink> -->');
    t.same(dom.at('blink'), null);
    t.equal(dom.currentNode.childNodes[0].value, ' a > -- > b <blink>c</blink> ');

    t.end();
  });

  t.test('"<" followed by space is not a tag opener', t => {
    const dom = new DOM('if a < script then="<!--"> </script> <p>FAIL</p>-->');
    t.same(
      dom.find('script, p').map(el => el.toString()),
      []
    );

    const dom2 = new DOM('a < b');
    t.equal(dom2.toString(), 'a &lt; b');
    t.same(
      dom2.find('*').map(el => el.tag),
      []
    );

    const dom3 = new DOM('a < b <p>ok</p>');
    t.same(
      dom3.find('*').map(el => el.tag),
      ['p']
    );
    t.equal(dom3.at('p').text(), 'ok');

    t.end();
  });

  t.test('Scoped selectors', t => {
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
    t.equal(dom.at('div p').at(':scope').text(), 'One');
    t.equal(dom.at('div').at(':scope p').text(), 'One');
    t.equal(dom.at('div').at(':scope > p').text(), 'One');
    t.equal(dom.at('div').at('> p').text(), 'One');
    t.equal(dom.at('div p').at('+ p').text(), 'Two');
    t.equal(dom.at('div p').at('~ p').text(), 'Two');
    t.equal(dom.at('div p').at('~ p a').text(), 'Link');
    t.equal(dom.at('div').at(':scope a').text(), 'Link');
    t.equal(dom.at('div').at(':scope > a'), null);
    t.equal(dom.at('div').at(':scope > p > a').text(), 'Link');
    t.equal(dom.find('div')[1].at(':scope p').text(), 'Three');
    t.equal(dom.find('div')[1].at(':scope > p').text(), 'Three');
    t.equal(dom.find('div')[1].at('> p').text(), 'Three');
    t.equal(dom.at('div p').at(':scope + p').text(), 'Two');
    t.equal(dom.at('div').at(':scope > p:nth-child(2), p a').text(), 'Two');
    t.equal(dom.at('div').at('p, :scope > p:nth-child(2)').text(), 'One');
    t.equal(dom.at('div').at('p:not(:scope > *)').text(), 'Zero');
    t.equal(dom.at('div p:nth-child(2)').at('*:is(:scope)').text(), 'Two');
    t.equal(dom.at('div').at('div p, ~ p').text(), 'Five');
    t.equal(dom.at('> p').text(), 'Zero');
    t.equal(dom.at(':scope'), null);
    t.equal(dom.at(':scope p').text(), 'Zero');
    t.equal(dom.at(':scope div p').text(), 'One');
    t.equal(dom.at(':scope p a').text(), 'Link');
    t.equal(dom.at('> p').at('p ~ :scope'), null);
    t.equal(dom.at('> p:last-child').at('p ~ :scope').text(), 'Five');
    t.equal(dom.at('p:has(+ i)').text(), 'Four');
    t.equal(dom.at('p:has(:scope ~ i)').text(), 'Three');
    t.equal(dom.at('div:has(i) p').text(), 'Three');
    t.equal(dom.at('div:has(> i) p').text(), 'Three');
    t.equal(dom.find('div:not(:has(i)) > p').pop().text({recursive: true}), 'Link');
    t.equal(dom.find('div:has(:not(p)) > p').pop().text({recursive: true}), 'Four');
    t.equal(dom.at('div p').matches(':scope'), false);
    t.end();
  });

  t.test('Namespace selectors', t => {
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
    t.same(
      dom.find('cool|this', ns).map(el => el.text()),
      ['bar']
    );
    t.same(
      dom.find('cool|*', ns).map(el => el.text()),
      ['bar']
    );
    t.same(
      dom.find('|this', ns).map(el => el.text()),
      ['foo']
    );
    t.same(
      dom.find('*|this', ns).map(el => el.text()),
      ['foo', 'bar']
    );
    t.equal(dom.at('foo|*'), null);

    const dom2 = new DOM('<x:tag xmlns:x="ns" foo="bar" />', {xml: true});
    t.equal(dom2.at('ns|tag', {ns: 'ns'}).attr.foo, 'bar');

    const dom3 = new DOM('<foo xmlns=""><bar /></foo>', {xml: true});
    t.not(dom3.at('|bar'), null);

    t.end();
  });

  t.test('Nested namespace selectors', t => {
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
    t.not(dom.at('foons|foo', ns), null);
    t.not(dom.at('foons|foo:not(barns|*)', ns), null);
    t.not(dom.at('foo:not(|foo)', ns), null);
    t.not(dom.at('foons|foo:root', ns), null);
    t.not(dom.at('foo:is(:root, foons|*)', ns), null);
    t.equal(dom.at('foons|foo:not(:root)', ns), null);
    t.equal(dom.at('foons|tag', ns).attr.val, '1');
    t.equal(dom.at('foons|tag:empty', ns).attr.val, '1');
    t.not(dom.at('foo > foons|tag[val="1"]', ns), null);
    t.not(dom.at('foons|foo foons|tag[val="1"]', ns), null);
    t.not(dom.at('barns|bar', ns), null);
    t.not(dom.at('barns|bar:not(foons|*)', ns), null);
    t.not(dom.at('bar:not(|bar)', ns), null);
    t.not(dom.at('bar:is(barns|*)', ns), null);
    t.equal(dom.at('barns|bar:root', ns), null);
    t.not(dom.at('bar:is(barns|*, :not(:root))', ns), null);
    t.not(dom.at('foons|foo barns|bar', ns), null);
    t.equal(dom.at('barns|tag', ns).attr.val, '2');
    t.not(dom.at('barns|bar > barns|tag[val="2"]', ns), null);
    t.not(dom.at('foons|foo barns|bar barns|baz', ns), null);
    t.not(dom.at('foons|foo barns|bar barns|tag[val="2"] + barns|baz', ns), null);
    t.not(dom.at('foons|foo barns|bar barns|tag[val="2"] ~ barns|baz', ns), null);
    t.equal(dom.at('foons|bar', ns), null);
    t.equal(dom.at('foons|baz', ns), null);
    t.equal(dom.at('baz').matches('barns|*', ns), true);
    t.equal(dom.at('barns|bar [hreflang|=en]', ns).text(), 'YADA');
    t.equal(dom.at('barns|bar [hreflang|=en-US]', ns).text(), 'YADA');
    t.equal(dom.at('barns|bar [hreflang|=en-US-yada]', ns), null);
    t.equal(dom.at('barns|bar [hreflang|=e]', ns), null);
    t.end();
  });

  t.test('Recursive text extraction excludes "script" and "style"', t => {
    const dom = new DOM('<div>a<script>b</script><style>c</style><p>d</p></div>');
    t.equal(dom.text({recursive: true}), 'ad');
    t.equal(dom.at('script').text(), 'b');

    const dom2 = new DOM('<div>a<script>b</script><style>c</style></div>', {xml: true});
    t.equal(dom2.text({recursive: true}), 'abc');

    t.end();
  });

  t.test('CDATA, processing instructions and DOCTYPE end at the first ">" in HTML', t => {
    const dom = new DOM('<![CDATA[><img src=x onerror=alert(1)>]]>');
    t.ok(dom.currentNode.childNodes[0] instanceof CDATANode);
    t.equal(dom.currentNode.childNodes[0].value, '');
    t.equal(dom.at('img').attr.onerror, 'alert(1)');
    t.equal(dom.currentNode.childNodes[2].value, ']]>');
    dom.find('img').forEach(el => el.remove());
    t.equal(dom.toString(), '<![CDATA[]]>]]&gt;');

    const dom2 = new DOM('<?><img src=x onerror=alert(1)>?>');
    t.ok(dom2.currentNode.childNodes[0] instanceof PINode);
    t.equal(dom2.at('img').attr.onerror, 'alert(1)');
    dom2.find('img').forEach(el => el.remove());
    t.equal(dom2.toString(), '<??>?&gt;');

    const dom3 = new DOM('<!DOCTYPE html [><img src=x onerror=alert(1)>]>');
    t.ok(dom3.currentNode.childNodes[0] instanceof DoctypeNode);
    t.equal(dom3.at('img').attr.onerror, 'alert(1)');
    dom3.find('img').forEach(el => el.remove());
    t.equal(dom3.toString(), '<!DOCTYPE html [>]&gt;');

    const dom4 = new DOM('<p><![CDATA[1 < 2]]><?php echo 1?></p>');
    t.equal(dom4.toString(), '<p><![CDATA[1 < 2]]><?php echo 1?></p>');

    const dom5 = new DOM('<svg><script><![CDATA[ if (a > b) {} ]]></script></svg>');
    t.ok(dom5.at('script').currentNode.childNodes[0] instanceof CDATANode);
    t.equal(dom5.toString(), '<svg><script><![CDATA[ if (a > b) {} ]]></script></svg>');

    const dom6 = new DOM('<svg><foreignObject><![CDATA[><img src=x onerror=alert(1)>]]></foreignObject></svg>');
    t.equal(dom6.at('foreignobject img').attr.onerror, 'alert(1)');

    const dom7 = new DOM('<root><![CDATA[><img src=x onerror=alert(1)>]]></root>', {xml: true});
    t.equal(dom7.at('img'), null);
    t.equal(dom7.at('root').text(), '><img src=x onerror=alert(1)>');

    t.end();
  });

  t.test('"style" and "script" in foreign content', t => {
    const dom = new DOM('<svg><style><img src=x onerror=alert(1)></style></svg>');
    t.equal(dom.at('svg > style > img').attr.onerror, 'alert(1)');
    dom.find('img').forEach(el => el.remove());
    t.equal(dom.toString(), '<svg><style></style></svg>');

    const dom2 = new DOM('<math><script><img src=x onerror=alert(1)></script></math>');
    t.equal(dom2.at('math > script > img').attr.onerror, 'alert(1)');

    const dom3 = new DOM('<svg><title><img src=x onerror=alert(1)></title></svg>');
    t.equal(dom3.at('svg > title > img').attr.onerror, 'alert(1)');

    const dom4 = new DOM('<svg><foreignObject><style><b>test</b></style></foreignObject></svg>');
    t.equal(dom4.at('b'), null);
    t.equal(dom4.at('style').text(), '<b>test</b>');

    const dom5 = new DOM('<math><mi><style><b>test</b></style></mi></math>');
    t.equal(dom5.at('b'), null);

    const dom6 = new DOM('<math><annotation-xml><style><b>test</b></style></annotation-xml></math>');
    t.not(dom6.at('b'), null);

    const dom7 = new DOM(
      '<math><annotation-xml encoding="text/html"><style><b>test</b></style></annotation-xml></math>'
    );
    t.equal(dom7.at('b'), null);

    t.end();
  });

  t.test('Raw text end tags', t => {
    const dom = new DOM('<style></style/><img src=x onerror=alert(1)></style>');
    t.equal(dom.at('style').text(), '');
    t.equal(dom.at('img').attr.onerror, 'alert(1)');
    dom.find('img').forEach(el => el.remove());
    t.equal(dom.toString(), '<style></style>');

    const dom2 = new DOM('<script>1</script/><img src=x onerror=alert(1)></script>');
    t.equal(dom2.at('script').text(), '1');
    t.equal(dom2.at('img').attr.onerror, 'alert(1)');

    const dom3 = new DOM('<style>a</style foo="bar">b');
    t.equal(dom3.at('style').text(), 'a');
    t.equal(dom3.toString(), '<style>a</style>b');

    const dom4 = new DOM('<title>a</title/>b');
    t.equal(dom4.at('title').text(), 'a');
    t.equal(dom4.toString(), '<title>a</title>b');

    const dom5 = new DOM('<div><p>a</p/>b</div>');
    t.equal(dom5.toString(), '<div><p>a</p>b</div>');

    t.end();
  });

  t.test('Raw text moved out of "style" and "script"', t => {
    const dom = new DOM('<p><style><img src=x onerror=alert(1)></style></p>');
    dom.find(':not(p)').forEach(el => el.strip());
    t.equal(dom.toString(), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');

    const dom2 = new DOM('<script><b>test</b></script>');
    dom2.at('script').wrapContent('<div></div>');
    t.equal(dom2.toString(), '<script><div>&lt;b&gt;test&lt;/b&gt;</div></script>');

    const dom3 = new DOM('<p></p>');
    dom3.at('p').appendContent(DOM.newTag('div', new SafeString('<b>test</b>')));
    t.equal(dom3.toString(), '<p><div><b>test</b></div></p>');

    t.end();
  });

  t.test('Character references', t => {
    const dom = new DOM('<div><p>Alex</p></div>');
    dom.at('div').replace('&#x27;hi');
    t.equal(dom.toString(), '&#39;hi');

    const dom2 = new DOM('<div><p>Alex</p></div>');
    dom2.at('div').replaceContent('&#x27;hi');
    t.equal(dom2.toString(), '<div>&#39;hi</div>');

    const dom3 = new DOM('<p>&#65;&nbsp;&copy;&acE;&#x80;&#0;</p>');
    t.equal(dom3.at('p').text(), 'A ©∾̳€�');
    t.equal(dom3.toString(), '<p>A ©∾̳€�</p>');

    const dom4 = new DOM('<a href="/?f&lt=bar&amp;x=&#x27;&copy" title="&ltr&gt;">test</a>');
    t.equal(dom4.at('a').attr.href, "/?f&lt=bar&x='©");
    t.equal(dom4.at('a').attr.title, '&ltr>');

    const dom5 = new DOM('<title>&#x3C;/title&#x3E;&#x3c;img&#x3e;</title><textarea>&#60;/textarea&#62;</textarea>');
    t.equal(dom5.at('title').text(), '</title><img>');
    t.equal(dom5.at('textarea').text(), '</textarea>');
    t.equal(dom5.toString(), '<title>&lt;/title&gt;&lt;img&gt;</title><textarea>&lt;/textarea&gt;</textarea>');

    const dom6 = new DOM('<foo bar="&#x27;">&nbsp;&#x41;</foo>', {xml: true});
    t.equal(dom6.at('foo').attr.bar, "'");
    t.equal(dom6.at('foo').text(), ' A');

    t.end();
  });

  t.test('Deeply nested elements', t => {
    const dom = new DOM('<div>'.repeat(1000) + 'test');
    t.equal(dom.find('div').length, 1000);
    t.equal(dom.at('div').children().length, 1);
    t.equal(dom.find('div > div').length, 999);
    t.ok(dom.find('div:empty').length > 1, 'elements beyond the limit become siblings');
    t.equal(dom.text(), '');
    t.equal(dom.at('div').text({recursive: true}), 'test');

    const xml = new DOM('<a>'.repeat(600), {xml: true});
    t.equal(xml.find('a').length, 600);

    t.end();
  });

  t.test('Unclosed constructs', t => {
    t.equal(new DOM('<!--'.repeat(3) + 'test').toString(), '&lt;!--&lt;!--&lt;!--test');
    t.equal(new DOM('<!-- a --><!--<!-- b -->').toString(), '<!-- a --><!--<!-- b -->');
    t.equal(new DOM('<![CDATA[x<![cdata[y').toString(), '&lt;![CDATA[x&lt;![cdata[y');
    t.equal(new DOM('<?a<?b').toString(), '&lt;?a&lt;?b');
    t.equal(new DOM('<title>a<title>b').at('title').text(), 'a');
    t.equal(new DOM('<title>a</title><title>b').find('title').length, 2);

    const start = Date.now();
    new DOM('<!--<![CDATA[<?<title>'.repeat(20000));
    t.ok(Date.now() - start < 2000, 'linear time');

    t.end();
  });

  t.test('Many siblings', t => {
    const dom = new DOM('<div>' + '<p>x</p><b>y</b>'.repeat(5000) + '</div>');
    const start = Date.now();
    t.equal(dom.find('p + b').length, 5000);
    t.equal(dom.find('b + p').length, 4999);
    t.equal(dom.find('p ~ p').length, 4999);
    t.equal(dom.find('b ~ p').length, 4999);
    t.equal(dom.find('p:nth-child(4n+1)').length, 2500);
    t.equal(dom.find('p:nth-of-type(2n)').length, 2500);
    t.equal(dom.find('b:nth-last-child(2)').length, 0);
    t.equal(dom.find('p:nth-last-child(2)').length, 1);
    t.equal(dom.find('p:only-of-type').length, 0);
    const ps = dom.find('p');
    t.ok(ps[ps.length - 1].matches('b + p'));
    t.notOk(dom.at('p').matches('b + p'));
    t.ok(dom.at('b').matches('p ~ b:nth-child(2)'));
    t.ok(Date.now() - start < 2000, 'linear time');
    t.end();
  });

  t.test('Markup that ends at the first ">" in HTML', t => {
    t.test('HTML', t => {
      const dom = new DOM('<!DOCTYPE html><p>a<?php echo 1>b<![CDATA[ c >d<!DOCTYPE a [ b>e</p>');
      t.same(
        dom.at('p').currentNode.childNodes.map(node => node.nodeType),
        ['#text', '#pi', '#text', '#cdata', '#text', '#doctype', '#text']
      );
      t.equal(dom.toString(), '<!DOCTYPE html><p>a<?php echo 1?>b<![CDATA[ c ]]>d<!DOCTYPE a [ b>e</p>');
      t.equal(new DOM('<!DOCTYPE>a').currentNode.childNodes[0].nodeType, '#doctype');
      t.end();
    });

    t.test('Foreign content', t => {
      const dom = new DOM('<svg><![CDATA[a>b]]></svg><![CDATA[a>b]]>');
      t.equal(dom.at('svg').text(), 'a>b');
      t.equal(dom.toString(), '<svg><![CDATA[a>b]]></svg><![CDATA[a]]>b]]&gt;');
      t.end();
    });

    t.end();
  });

  t.test('DOCTYPE with internal subset in XML', t => {
    const dom = new DOM('<?xml version="1.0"?><!DOCTYPE a [ <!ENTITY b "[c]"> ]><a>d</a>', {xml: true});
    t.equal(dom.at('a').text(), 'd');
    t.equal(dom.currentNode.childNodes[1].name, 'a [ <!ENTITY b "[c]"> ]');

    const dom2 = new DOM('<?xml version="1.0"?><!DOCTYPE a []><a>d<b>]></b></a>', {xml: true});
    t.equal(dom2.at('a > b').text(), ']>');
    t.equal(dom2.currentNode.childNodes[1].name, 'a []');
    t.end();
  });

  t.test('Tags in the attributes of incomplete tags', t => {
    const dom = new DOM('<a b=<a b=<a b=x 1<p c=<i d="e">f</p>');
    t.equal(dom.toString(), '&lt;a b=&lt;a b=&lt;a b=x 1<p c="&lt;i" d="e">f</p>');
    const dom2 = new DOM('<a b="<p>c</p>" 1 <a b="<i>d</i>" 1');
    t.equal(dom2.toString(), '&lt;a b=&quot;<p>c</p>&quot; 1 &lt;a b=&quot;<i>d</i>&quot; 1');
    t.end();
  });

  t.test('Optional end tags do not cross SVG elements', t => {
    const dom = new DOM('<table><tr><td>a<svg><tr><b>c<tr>d<svg><b><tr>e');
    t.equal(
      dom.toString(),
      '<table><tr><td>a<svg><tr><b>c</b></tr><tr>d<svg><b><tr>e</tr></b></svg></tr></svg></td></tr></table>'
    );
    t.end();
  });

  t.test('Optional end tags in ruby', t => {
    const dom = new DOM('<ruby><rt>a<ruby>b<rt>c</ruby><rt>d</ruby>');
    t.equal(dom.toString(), '<ruby><rt>a<ruby>b<rt>c</rt></ruby></rt><rt>d</rt></ruby>');
    t.end();
  });

  t.test('Combinators in pseudo-classes', t => {
    const dom = new DOM(`<main>
  <div id="a"><p id="b"><i id="c">C</i></p><p id="d">D</p><b id="e">E</b><p id="f">F</p></div>
  <div id="g"><div id="h"><p id="i"><b id="j">J</b><i id="k">K</i></p></div><i id="l">L</i></div>
</main>`);
    const ids = elements => elements.map(el => el.attr.id).join(' ');

    t.test(':not() and :is()', t => {
      t.equal(ids(dom.find('p:not(div div p)')), 'b d f');
      t.equal(ids(dom.find('p:is(div > p)')), 'b d f i');
      t.equal(ids(dom.find('p:not(p ~ p)')), 'b i');
      t.equal(ids(dom.find('p:is(b ~ p)')), 'f');
      t.equal(ids(dom.find('p:is(b + p)')), 'f');
      t.equal(ids(dom.find('p:not(p + b ~ p)')), 'b d i');
      t.equal(ids(dom.find('i:is(div p > i)')), 'c k');
      t.end();
    });

    t.test(':not() and :is() can match ancestors outside of the element', t => {
      t.equal(ids(dom.at('#a').find('p:not(main p)')), '');
      t.equal(ids(dom.at('#a').find('p:is(main > * p)')), 'b d f');
      t.end();
    });

    t.test(':has()', t => {
      t.equal(ids(dom.find('div:has(i)')), 'a g h');
      t.equal(ids(dom.find('div:has(> i)')), 'g');
      t.equal(ids(dom.find('div:has(p b, > b)')), 'a g h');
      t.equal(ids(dom.find('div:has(p > b + i)')), 'g h');
      t.equal(ids(dom.find('p:has(~ b)')), 'b d');
      t.equal(ids(dom.find('p:has(+ b)')), 'd');
      t.equal(ids(dom.find('p:has(~ p ~ b)')), 'b');
      t.equal(ids(dom.find('div:has(p:not(#a p))')), 'g h');
      t.equal(ids(dom.find('div:has(u)')), '');
      t.end();
    });

    t.test(':has() does not match the element itself', t => {
      t.equal(ids(dom.find('p:has(* i)')), '');
      t.equal(ids(dom.find('div:has(div p)')), 'g');
      t.end();
    });

    t.test('Deeply nested elements', t => {
      const dom = new DOM('<b>'.repeat(300));
      t.equal(dom.find('b:has(b b)').length, 298);
      t.equal(dom.find('b:has(b u)').length, 0);
      t.equal(dom.find('b:not(b b)').length, 1);
      t.equal(dom.find('b b b').length, 298);
      t.end();
    });

    t.test('Relatives', t => {
      t.equal(ids(dom.at('#a').children('b ~ p')), 'f');
      t.equal(ids(dom.at('#f').preceding('p + p')), 'd');
      t.equal(ids(dom.at('#b').following('p ~ p')), 'd f');
      t.equal(ids(dom.at('#j').ancestors('div div')), 'h');
      t.end();
    });

    t.end();
  });

  t.test('Relative selectors only match descendants and siblings', t => {
    const dom = new DOM(
      '<div id="a"><p id="b"><i id="c"></i></p><p id="d"></p></div><div id="e"><p id="f"><i id="g"></i></p></div>'
    );
    const ids = elements => elements.map(el => el.attr.id).join(' ');

    t.test('Nested ":has"', t => {
      t.equal(ids(dom.at('#a').find('p:has(> i)')), 'b');
      t.equal(ids(dom.at('#a').find('> p:has(> i)')), 'b');
      t.equal(ids(dom.at('#a').find('p:not(:has(> i))')), 'd');
      t.equal(ids(dom.at('#e').find('p:has(:scope > i)')), 'f');
      t.equal(ids(dom.at(':root').find('+ div:has(p:has(> i))')), 'e');
      t.equal(ids(dom.find('div:has(p:has(> i))')), 'a e');
      t.equal(ids(dom.find('div:has(p:has(+ p))')), 'a');
      t.end();
    });

    t.test('Siblings', t => {
      t.equal(ids(dom.at('#a').find('~ div i')), 'g');
      t.equal(ids(dom.at('#b').find('+ p, > i')), 'c d');
      t.equal(ids(dom.at('#d').find('+ p')), '');
      t.equal(ids(dom.at('#a').find('> p:not(+ p)')), 'b d');
      t.equal(ids(dom.find('> div, + div')), 'a e');
      t.end();
    });

    t.test('Results for parents', t => {
      t.equal(ids(dom.find('p:not(div:has(> #d) p)')), 'f');
      t.equal(ids(dom.find('p:is(div:has(> #d) > p)')), 'b d');
      t.equal(ids(dom.at('#a').children('#a > p, #e > p')), 'b d');
      t.end();
    });

    t.end();
  });

  t.test('Class names separated by a lot of whitespace', t => {
    const dom = new DOM(`<p class=" a \n\t b${' '.repeat(100)}c ">x</p>`);
    for (const name of ['a', 'b', 'c']) t.equal(dom.find(`.${name}`).length, 1);
    t.equal(dom.find('.d').length, 0);
    t.end();
  });

  t.test('Siblings used in different order', t => {
    const html = [1, 2, 3, 4, 5].map(n => `<b>${n}</b>-`).join('');
    const dom = new DOM(html);
    t.equal(
      dom
        .find('b')
        .map(el => el.next() ?? 'x')
        .join(''),
      '<b>2</b><b>3</b><b>4</b><b>5</b>x'
    );
    t.equal(
      dom
        .find('b')
        .map(el => el.previous() ?? 'x')
        .join(''),
      'x<b>1</b><b>2</b><b>3</b><b>4</b>'
    );
    t.same(new DOM('<p></p>').next(), null);
    t.same(new DOM('<p></p>').previous(), null);
    dom.find('b').forEach(el => el.strip());
    t.equal(dom.toString(), '1-2-3-4-5-');
    t.end();
  });

  t.test('Elements with multiple children', t => {
    const html = '<p>a<b>b</b>c<i>d</i></p>';

    const dom = new DOM(`<div>${html}</div>`);
    dom.at('p').strip();
    t.equal(dom.toString(), '<div>a<b>b</b>c<i>d</i></div>');

    const dom2 = new DOM(html);
    dom2.at('p').replaceContent('<u>e</u>f');
    t.equal(dom2.toString(), '<p><u>e</u>f</p>');

    t.equal(new DOM(`<template>${html}<p>e</p></template>`).toString(), `<template>${html}<p>e</p></template>`);

    t.equal(new DOM('<template><b>1</b><i>2</i></template>', {xml: true}).at('template > i').text(), '2');

    const dom3 = new DOM('<div>' + '<b>x</b>'.repeat(200000) + '</div>');
    t.equal(dom3.text({recursive: true}).length, 200000);
    t.equal(new DOM('a<b>b<i>c</i>d</b>e').text({recursive: true}), 'abcde');
    t.end();
  });

  t.end();
});
