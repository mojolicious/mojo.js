import assert from 'node:assert/strict';
import test from 'node:test';
import Template, {tmpl} from '../src/template.ts';

test('Template', async t => {
  await t.test('Empty template', async () => {
    const template = new Template('');
    const fn = template.compile();
    assert.equal(await fn(), '');
    assert.equal(await Template.render(''), '');
  });

  await t.test('String', async () => {
    assert.equal(await Template.render('Just a <%= "test" %>'), 'Just a test');
    assert.equal(await Template.render('J\r\nust\' \\a \\<%= "test" %>\r\n'), "J\nust' \\a \\test\n");
    assert.equal(await Template.render('J\rust a test'), 'J\rust a test');
    assert.equal(await Template.render('Just a <%= await "test" %>'), 'Just a test');
  });

  await t.test('Expression', async () => {
    assert.equal(await Template.render('<%= 1 + 1 %>'), '2');
    assert.equal(await Template.render('<%== 1 + 1 %>'), '2');

    assert.equal(await Template.render('%= 1 + 1'), '2');
    assert.equal(await Template.render('%== 1 + 1'), '2');
    assert.equal(await Template.render('  %= 1 + 1'), '2');
    assert.equal(await Template.render('  %== 1 + 1'), '2');

    assert.equal(await Template.render('<%=\n 1 +\n 1 \n%>'), '2');
    assert.equal(await Template.render('<%==\n 1 +\n 1 \n%>'), '2');

    assert.equal(await Template.render('<%=\n 1 +\n 1 \n=%>\n'), '2');
    assert.equal(await Template.render('<%= 1 + 1 =%> + <%= 1 + 2 %> = 5\n'), '2 + 3 = 5\n');

    assert.equal(await Template.render('<%= "hello" +\n\n" wo" +\n\n    "rld"\n%>'), 'hello world');
    assert.equal(await Template.render('<html><%= "<html>" %></html>'), '<html>&lt;html&gt;</html>');

    assert.equal(
      await Template.render('<html><%= "<html>" %>\n%= "begin#&lt;"\n%== "begin#&lt;"\n</html>\n'),
      '<html>&lt;html&gt;\nbegin#&amp;lt;\nbegin#&lt;\n</html>\n'
    );
  });

  await t.test('Code', async () => {
    assert.equal(await Template.render('<% for (let i = 1; i <= 3; i++) { %><%= i %><% } %>'), '123');
    assert.equal(await Template.render('<% for\n (let i = 1;\n i <= 3; i++)\n { \n%><%= i %><% } %>'), '123');
  });

  await t.test('Comments', async () => {
    assert.equal(await Template.render('%#abc\n123\n%#\n'), '123\n');
    assert.equal(await Template.render('<%#\na\nb\nc\n\n%>123<%#\n\n\n%>'), '123');

    assert.equal(await Template.render('<html>\n%# <%= 23 %>test<%= 24 %>\n</html>\n'), '<html>\n</html>\n');
    assert.equal(
      await Template.render('<html><%# this is\na\ncomment %>this not\n%  if (true) {\n%= 23\n%  }\n</html>'),
      '<html>this not\n23\n</html>'
    );

    assert.equal(await Template.render('% if (true) {\nworks!\n% }   // tset'), 'works!\n');
    assert.equal(await Template.render('% if (true) { // test\nworks!\n% }   // tset\ngreat!\n'), 'works!\ngreat!\n');
  });

  await t.test('Tagged template literal', async () => {
    assert.equal(await Template.render(tmpl`<html><%= "<html>" %></html>`), '<html>&lt;html&gt;</html>');
    assert.equal(await new Template(tmpl`<html><%= "<html>" %></html>`).render(), '<html>&lt;html&gt;</html>');

    assert.equal(await tmpl`<html><%= "<html>" %></html>`.render(), '<html>&lt;html&gt;</html>');
    assert.equal(await tmpl`<html><%= test %></html>`.render({test: 'works'}), '<html>works</html>');
    const tag = 'p';
    assert.equal(await tmpl`<${tag}><%= test %></${tag}>`.render({test: 'works'}), '<p>works</p>');

    const fn = tmpl`<html><%= test %></html>`.compile();
    assert.equal(await fn({test: 'this'}), '<html>this</html>');
    assert.equal(await fn({test: 'works'}), '<html>works</html>');
    assert.equal(await fn({test: 'too'}), '<html>too</html>');
  });

  await t.test('Trim', async () => {
    assert.equal(await Template.render('<%= 1 + 1 %>\n'), '2\n');
    assert.equal(await Template.render(' <%= 1 + 1 =%> \n'), ' 2 \n');

    assert.equal(await Template.render('<%= 1 + 1 =%>\n'), '2');
    assert.equal(await Template.render('<%== 1 + 1 =%>\n'), '2');
    assert.equal(await Template.render('  <%= 1 + 1 =%>\n'), '2');
    assert.equal(await Template.render('  <%== 1 + 1 =%>\n'), '2');

    assert.equal(await Template.render('<% const foo = 1 + 1; %>\n<%= foo %>\n'), '\n2\n');
    assert.equal(await Template.render('<% const foo = 1 + 1; =%>\n<%= foo =%>\n'), '2');

    assert.equal(await Template.render('<% for (let i = 1; i <= 3; i++) { =%>\n<%= i %>\n<% } =%>\n'), '1\n2\n3\n');
    assert.equal(await Template.render('% for (let i = 1; i <= 3; i++) {\n%= i\n% }\n'), '1\n2\n3\n');
  });

  await t.test('Replace code', async () => {
    assert.equal(await Template.render('<%% 1 + 1 %>'), '<% 1 + 1 %>');
    assert.equal(await Template.render('%% const foo = 23;'), '% const foo = 23;');
  });

  await t.test('Replace expression', async () => {
    assert.equal(await Template.render('<%%= 1 + 1 %>'), '<%= 1 + 1 %>');
    assert.equal(await Template.render(' lalala <%%= 1 + 1 %> 1234 '), ' lalala <%= 1 + 1 %> 1234 ');
    assert.equal(await Template.render('lalala <%%= 1 +\n 1 %> 12\n34'), 'lalala <%= 1 +\n 1 %> 12\n34');

    assert.equal(await Template.render('  %%= 1 + 1'), '  %= 1 + 1');
    assert.equal(await Template.render('%%= 1 + 1'), '%= 1 + 1');
  });

  await t.test('Replace comment', async () => {
    assert.equal(await Template.render('<%%# 1 + 1 %>'), '<%# 1 + 1 %>');
    assert.equal(await Template.render('  %%# 1 + 1'), '  %# 1 + 1');
  });

  await t.test('Replace mixed', async () => {
    assert.equal(
      await Template.render("%% const num = <%= 20 + 3%>;\nThe number is <%%= <%= 'n' %>um %>."),
      '% const num = 23;\nThe number is <%= num %>.'
    );
  });

  await t.test('Exceptions', async t => {
    await t.test('Caught exception', async () => {
      assert.equal(
        await Template.render("% try { throw new Error('test') } catch (error) {\n%= error.message\n% }"),
        'test\n'
      );
    });

    await t.test('Control structures', async () => {
      const control = `
% if (23 > 22) {
foo
% } else {
bar
% }
% if (23 > 22) {
bar
% }
% else {
foo
% }
`;
      assert.equal(await Template.render(control), '\nfoo\nbar\n');
    });

    await t.test('Mixed tags', async () => {
      const control = `
<html foo="bar">
<%= num + 1 %> test <%== 2 + 2; %> lala <%# comment lalala %>
%# This is a comment!
% const i = 2;
%= i * 2;
</html>
`;
      assert.equal(await Template.render(control, {num: 2}), '\n<html foo="bar">\n3 test 4 lala \n4\n</html>\n');
    });

    await t.test('Consecutive expressions', async () => {
      assert.equal(await Template.render('<%== 1 + 1 %><%== 1 + 2 %>'), '23');
    });

    await t.test('Escaped multiline expression', async () => {
      assert.equal(await Template.render('<%==\n"hello " \n+"world"\n%>'), 'hello world');
    });

    await t.test('Empty statement', async () => {
      assert.equal(await Template.render('test\n\n123\n\n<% %>456\n789'), 'test\n\n123\n\n456\n789');
    });

    await t.test('Scoped variables', async () => {
      assert.equal(await Template.render('% const foo = "bar";\n<%= foo %>\n'), 'bar\n');
    });

    await t.test('Syntax error', async () => {
      const exception = `
test
%= await "test";
123
456
% if (true
%= 1 + 1
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:7/);
      assert.match(result.toString(), / {4}5| 456/);
      assert.match(result.toString(), / {4}6| % if \(true/);
      assert.match(result.toString(), / >> 7| %= 1 + 1/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), / {4}9| /);

      const exception2 = `
test
123
456
% if (true) {
%= 1 + 1
test
`;
      let result2;
      try {
        await Template.render(exception2);
      } catch (error) {
        result2 = error;
      }
      assert.match(result2.toString(), /template:8/);
    });

    await t.test('Exception in template', async () => {
      const exception = `
test
123
456
  %# This dies
% throw new Error('oops!');
%= 1 + 1
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:6/);
      assert.match(result.toString(), / {4}4| 456/);
      assert.match(result.toString(), / {4}5| {3}%# This dies/);
      assert.match(result.toString(), / >> 6| % throw new Error('oops!');/);
      assert.match(result.toString(), / {4}7| %= 1 + 1/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), /oops!/);
    });

    await t.test('Exception with multi-line expression', async () => {
      const exception = `
<%==
123 +
45
+ 6
%>
% throw new Error('oops!');
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:7/);
      assert.match(result.toString(), / {4}5| + 6/);
      assert.match(result.toString(), / {4}6| %>/);
      assert.match(result.toString(), / >> 7| % throw new Error('oops!');/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), / {4}9| /);
      assert.match(result.toString(), /oops!/);
    });

    await t.test('Exception with escaped multi-line expression', async () => {
      const exception = `
<%=
123 +
45
+ 6
%>
% throw new Error('oops!');
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:7/);
      assert.match(result.toString(), / {4}5| + 6/);
      assert.match(result.toString(), / {4}6| %>/);
      assert.match(result.toString(), / >> 7| % throw new Error('oops!');/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), / {4}9| /);
      assert.match(result.toString(), /oops!/);
    });

    await t.test('Exception with multi-line comment', async () => {
      const exception = `
<%#
123 +
45
+ 6
%>
% throw new Error('oops!');
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:7/);
      assert.match(result.toString(), / {4}5| + 6/);
      assert.match(result.toString(), / {4}6| %>/);
      assert.match(result.toString(), / >> 7| % throw new Error('oops!');/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), / {4}9| /);
      assert.match(result.toString(), /oops!/);
    });

    await t.test('Exception with multi-line code', async () => {
      const exception = `
<%

const foo = 'bar';

%>
% throw new Error('oops!');
test
`;
      let result;
      try {
        await Template.render(exception);
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:7/);
      assert.match(result.toString(), / {4}5| const foo = 'bar';/);
      assert.match(result.toString(), / {4}6| /);
      assert.match(result.toString(), / >> 7| % throw new Error('oops!');/);
      assert.match(result.toString(), / {4}8| test/);
      assert.match(result.toString(), / {4}9| /);
      assert.match(result.toString(), /oops!/);
    });

    await t.test('Exception in function', async () => {
      const exception = `
test
123
456
% dies();
%= 1 + 1
test
`;
      let result;
      try {
        await Template.render(exception, {
          dies: () => {
            throw new Error('dies!');
          }
        });
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), /template:5/);
      assert.match(result.toString(), / {4}3| 123/);
      assert.match(result.toString(), / {4}4| 456/);
      assert.match(result.toString(), / >> 5| % dies()/);
      assert.match(result.toString(), / {4}6| %= 1 + 1/);
      assert.match(result.toString(), / {4}7| test/);
      assert.match(result.toString(), /dies!/);
    });

    await t.test('Exception in first line', async () => {
      let result;
      try {
        await Template.render('% dies();', {
          dies: () => {
            throw new Error('dies!');
          }
        });
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), / >> 1| % dies()/);
      assert.match(result.toString(), /dies!/);
    });

    await t.test('Exception with different name', async () => {
      const template = new Template('<% throw new Error("works!"); %>', {name: 'src/template.tmpl'});
      const fn = template.compile();
      let result;
      try {
        await fn();
      } catch (error) {
        result = error;
      }
      assert.match(result.toString(), / >> 1| <% throw new Error("works!") %>/);
      assert.match(result.toString(), /src\/template\.tmpl/);
    });
  });

  await t.test('Custom escape function', async () => {
    const template = new Template('<%= "hi" %>', {
      escape: function (input) {
        return `+${input}`;
      }
    });
    const fn = template.compile();
    assert.equal(await fn(), '+hi');
  });

  await t.test('Blocks', async () => {
    assert.equal(await Template.render('<{foo}>Foo<{/foo}>foo:<%= await foo() %>'), 'foo:Foo');
    assert.equal(await Template.render('Test:<{foo}>Foo<{/foo}>foo:<%= await foo() %>'), 'Test:foo:Foo');
    assert.equal(await Template.render('<{foo}><%= 1 + 1 %><{/foo}><%= await foo() %><%= await foo() %>'), '22');

    assert.equal(
      await Template.render('<{foo(bar)}><%= bar %><{/foo}><%= await foo("a") %><%= await foo("b") %>'),
      'ab'
    );
    assert.equal(
      await Template.render('<{foo (bar)}><%= bar %><{/foo}><%= await foo("a") %><%= await foo("b") %>'),
      'ab'
    );
    assert.equal(
      await Template.render('<{foo(bar = "b")}><%= bar %><{/foo}><%= await foo("a") %><%= await foo() %>'),
      'ab'
    );
    assert.equal(await Template.render('<{foo(bar, baz)}><%= baz + bar %><{/foo}><%= await foo("x", "y") %>'), 'yx');

    assert.equal(await Template.render('<{foo()}>Foo<{/foo}>foo:<%= await foo() %>'), 'foo:Foo');
    assert.equal(await Template.render('<{foo}><div>Foo</div><{/foo}>foo:<%= await foo() %>'), 'foo:<div>Foo</div>');
    assert.equal(await Template.render('<{foo}><div>Foo</div><{/foo}>foo:<%== await foo() %>'), 'foo:<div>Foo</div>');
    assert.equal(await Template.render('  <{foo()}>Foo<{/foo}>foo:<%= await foo() =%>'), 'foo:Foo');
  });

  await t.test('Multi-line blocks', async () => {
    const block = `
<{foo}>
  Foo
  Bar
<{/foo}>
foo:<%= await foo() %>
`;
    assert.equal(await Template.render(block), '\nfoo:  Foo\n  Bar\n\n');

    const blocks = `
<{foo}>Foo<{/foo}>
<{bar}>Bar<{/bar}>
<%= await foo() =%>
<%= await bar() =%>
    `;
    assert.equal(await Template.render(blocks), '\nFooBar    ');

    const helloBlock = `
    <{hello(name)}>
      Hello <%= name %>.
    <{/hello}>
    <%= await hello('Baerbel') =%>
    <%= await hello('Wolfgang') =%>
    `;
    assert.equal(await Template.render(helloBlock), '\n      Hello Baerbel.\n      Hello Wolfgang.\n    ');
  });

  await t.test('Replace blocks', async () => {
    const block = `
<{{foo}}>
  Foo
<{{/foo}}>
foo:<%%= await foo() %>
`;
    assert.equal(await Template.render(block), '\n<{foo}>\n  Foo\n<{/foo}>\nfoo:<%= await foo() %>\n');

    assert.equal(
      await Template.render('<{{foo}}>Foo<{{/foo}}>foo:<%%= await foo() %>'),
      '<{foo}>Foo<{/foo}>foo:<%= await foo() %>'
    );
    assert.equal(
      await Template.render('<{{foo(bar)}}><%%= bar %><{{/foo}}><%%= await foo("a") %><%%= await foo("b") %>'),
      '<{foo(bar)}><%= bar %><{/foo}><%= await foo("a") %><%= await foo("b") %>'
    );
    assert.equal(
      await Template.render('<{{foo()}}>Foo<{{/foo}}>foo:<%%= await foo() %>'),
      '<{foo()}>Foo<{/foo}>foo:<%= await foo() %>'
    );
    assert.equal(
      await Template.render('<{{foo}}>Foo<{{/foo}}><{{bar}}>Bar<{{/bar}}>'),
      '<{foo}>Foo<{/foo}><{bar}>Bar<{/bar}>'
    );

    assert.equal(await Template.render('<{{foo()'), '<{{foo()');
    assert.equal(await Template.render('<{{foo()}>'), '<{{foo()}>');
    assert.equal(await Template.render('foo}}>'), 'foo}}>');
    assert.equal(await Template.render('foo}>'), 'foo}>');
    assert.equal(await Template.render('<{{...}}>'), '<{{...}}>');
  });
});
