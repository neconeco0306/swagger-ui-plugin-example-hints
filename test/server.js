// Serves the plugin with real Swagger UI builds. API calls are answered by the tests themselves.
const path = require('node:path');
const express = require('express');
const esbuild = require('esbuild');
const swaggerUi = require('swagger-ui-express');
const plugin = require('..');
const specs = require('./specs');

const app = express();
for (const v of ['4', '5', '50']) app.use('/dist' + v, express.static(path.dirname(require.resolve(`swagger-ui-dist${v}/package.json`))));
app.get('/plugin.js', (req, res) => res.sendFile(path.join(__dirname, '../index.js')));
app.get('/spec/:name', (req, res) => res.json(specs[req.params.name]));

const html = (head, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>API</title>
<meta name="viewport" content="width=device-width, initial-scale=1">${head}</head><body><div id="ui"></div>${body}</body></html>`;

app.get('/page', (req, res) => {
  const { v, spec = 'oas30', off } = req.query;
  res.send(html(`<link rel="stylesheet" href="/dist${v}/swagger-ui.css">`, `
<script src="/dist${v}/swagger-ui-bundle.js"></script><script src="/plugin.js"></script>
<script>SwaggerUIBundle({ dom_id: '#ui', url: '/spec/${spec}', docExpansion: 'full', plugins: [${off ? '' : 'SwaggerUIExampleHints'}] })</script>`));
});

app.use('/express', swaggerUi.serve, swaggerUi.setup(specs.oas30, { swaggerOptions: { docExpansion: 'full', plugins: [plugin] } }));

app.get('/react.js', async (req, res) => {
  const out = await esbuild.build({
    stdin: {
      resolveDir: __dirname,
      contents: `
        import { createElement } from 'react';
        import { createRoot } from 'react-dom/client';
        import SwaggerUI from 'swagger-ui-react';
        import exampleHints from '../index.js';
        createRoot(document.getElementById('ui')).render(
          createElement(SwaggerUI, { url: '/spec/oas30', docExpansion: 'full', plugins: [exampleHints] }));`,
    },
    bundle: true, write: false, format: 'iife', define: { global: 'window', 'process.env.NODE_ENV': '"production"' },
  });
  res.type('js').send(out.outputFiles[0].text);
});
app.get('/react', (req, res) => res.send(html('<link rel="stylesheet" href="/dist5/swagger-ui.css">', '<script src="/react.js"></script>')));

app.listen(4173);
