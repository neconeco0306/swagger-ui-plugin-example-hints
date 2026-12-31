# swagger-ui-plugin-example-hints

A [Swagger UI](https://github.com/swagger-api/swagger-ui) plugin that treats an `example` as an example. In "Try it out", Swagger UI fills every field with its example and sends it. With this plugin the field stays empty, shows the example as a placeholder, and sends nothing until you type.

**[Try the demo](https://neconeco0306.github.io/swagger-ui-plugin-example-hints/demo/)**

![The same operation without and with the plugin](https://raw.githubusercontent.com/neconeco0306/swagger-ui-plugin-example-hints/main/screenshot.png)

- `default` values are still filled in, and win over an example.
- "Use example" fills in one field with a click.
- Dropdowns start without a choice. Arrays and objects start empty.
- Works for query, path and header parameters, and for the fields of form bodies (`multipart/form-data` and `application/x-www-form-urlencoded`).
- Swagger UI 4 and 5, with Swagger 2.0, OpenAPI 3.0 and 3.1. One file, no dependencies.

This is the behavior asked for in [swagger-ui#5776](https://github.com/swagger-api/swagger-ui/issues/5776).

## Setup

### HTML page

```html
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script src="https://cdn.jsdelivr.net/gh/neconeco0306/swagger-ui-plugin-example-hints@1/index.js"></script>
<script>
  SwaggerUIBundle({
    url: '/openapi.json',
    dom_id: '#swagger-ui',
    plugins: [SwaggerUIExampleHints],
  });
</script>
```

### npm

```sh
npm install github:neconeco0306/swagger-ui-plugin-example-hints
```

```js
// swagger-ui-express
const exampleHints = require('swagger-ui-plugin-example-hints');
app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, { swaggerOptions: { plugins: [exampleHints] } }));
```

```jsx
// swagger-ui-react
import exampleHints from 'swagger-ui-plugin-example-hints';
const plugins = [exampleHints]; // outside of the component

<SwaggerUI url="/openapi.json" plugins={plugins} />
```

There are no options. To style the hint, use the class `.example-hint`.

## Which example is used

The selected entry of `examples`, then `example` (or `x-example` in Swagger 2.0), then the example of the schema. In OpenAPI 3.1 that includes the first entry of the schema's `examples`.

## Limits

- JSON, XML and other bodies that are edited as one text keep their generated sample.
- A required field without a `default` has to be filled in before "Execute" works, even if it has an example.
- A dropdown with a single value is still filled in if it is required.
- There is no button that fills in all examples at once.
- For form bodies, "Send empty value" starts unticked. In Swagger UI it starts ticked, which would send every field you left empty.
- The plugin wraps internal components of Swagger UI (`parameterRow`, `RequestBody`, `JsonSchemaForm`), so a future release may break it. It is tested with 5.36.0, 5.0.0 and 4.19.1.

## Development

`npm install && npx playwright install && npm test` runs real builds of Swagger UI 4 and 5, swagger-ui-express and swagger-ui-react in Chromium, Firefox and mobile WebKit, and checks the requests they send.

Most of the code was written with AI (Claude) and is checked by these tests. This is not an official Swagger project.

## License

[MIT](LICENSE)
