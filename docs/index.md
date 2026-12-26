---
layout: home

hero:
  name: mojo.js
  text: Real-time web framework for Node.js
  tagline: Meticulously designed for hypermedia-driven backend web services using all the latest JavaScript features.
  image:
    src: /logo.png
    alt: mojo.js
  actions:
    - theme: brand
      text: Get Started
      link: /Introduction
    - theme: alt
      text: API Reference
      link: /api/
    - theme: alt
      text: GitHub
      link: https://github.com/mojolicious/mojo.js

features:
  - title: Real-time web framework
    details: RESTful routes, WebSockets, plugins, commands, templates, content negotiation, sessions, validation, a testing framework, cluster mode and much more, right out of the box.
    link: /Introduction
  - title: From prototype to application
    details: Start with a single file, and grow it easily into a well-structured Model-View-Controller web application.
    link: /Growing
  - title: Web development toolkit
    details: High performance HTTP and WebSocket user-agent, and an HTML/XML parser with CSS selectors, for all kinds of applications.
    link: /User-Agent
  - title: Made for the backend
    details: No frontend framework. Written in TypeScript, with very clean class and async/await based APIs.
    link: /api/
  - title: Built to last
    details: Very few dependencies, to avoid supply chain attacks and allow for "Perl-grade" long term support and backwards compatibility.
    link: /FAQ
  - title: Decades of experience
    details: Fresh code based upon decades of experience developing Mojolicious and Catalyst, free and open source.
    link: /Contributing
---

## Getting Started

All you need is Node.js 22.19.0 (or newer).

```console
$ npm install @mojojs/core
```

These four lines are a whole web application.

```js
import mojo from '@mojojs/core';

const app = mojo();

app.get('/', ctx => ctx.render({text: 'I ♥ Mojo!'}));

app.start();
```

Use the built-in command system to start your web server.

```console
$ node index.mjs server
[77264] Web application available at http://127.0.0.1:3000/
```
