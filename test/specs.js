const ok = { 200: { description: 'OK' } };
const s = (extra) => ({ type: 'string', ...extra });
const op = (operationId, parameters, extra) => ({ operationId, summary: operationId, parameters, responses: ok, ...extra });
const q = (name, schema, extra) => ({ name, in: 'query', schema, ...extra });

const file = { type: 'string', format: 'binary' };
const form = {
  type: 'object',
  required: ['title', 'color'],
  properties: {
    title: s({ example: 'My cat' }),
    note: s(),
    lang: s({ default: 'en', example: 'fr' }),
    color: s({ enum: ['red', 'blue'], example: 'blue' }),
    tags: { type: 'array', items: s(), example: ['a', 'b'] },
    size: { type: 'integer', example: 0 },
    public: { type: 'boolean', example: true },
    photo: file,
  },
};

const oas30 = {
  openapi: '3.0.3',
  info: { title: 'Library', version: '1.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/books': {
      get: op('listBooks', [
        q('author', s(), { example: 'Natsume', description: 'A long description of the author parameter that would not fit into the field.' }),
        q('from', s({ format: 'date', example: '2026-01-31' })),
        q('min_pages', { type: 'integer', example: 0 }),
        q('code', s({ pattern: '^[A-Z]{3}$', example: 'ABC' })),
        q('limit', { type: 'integer', default: 10, example: 50 }),
        q('plain', s()),
        { name: 'X-Request-Tag', in: 'header', schema: s(), example: 'abc-123' },
      ]),
    },
    '/books/{id}': { get: op('getBook', [{ name: 'id', in: 'path', required: true, schema: s({ format: 'uuid' }), example: '48e3cece-37c6-4d92-b0d8-3620ef27d219' }]) },
    '/choices': {
      get: op('choices', [
        q('sort', s({ enum: ['asc', 'desc'], example: 'desc' })),
        q('kind', s({ enum: ['novel', 'comic'] }), { required: true, example: 'comic' }),
        q('only', s({ enum: ['one'] }), { required: true }),
        q('sold', { type: 'boolean' }, { example: false }),
        q('order', s({ enum: ['up', 'down'], default: 'down' }), { required: true }),
      ]),
    },
    '/lists': {
      get: op('lists', [
        q('ids', { type: 'array', items: { type: 'integer' } }, { example: [3, 5] }),
        q('langs', { type: 'array', items: s({ enum: ['ja', 'en'] }), example: ['en'] }),
        q('days', { type: 'array', items: s(), default: ['mon'], example: ['sun'] }),
        q('filter', { type: 'object', properties: { a: { type: 'integer', example: 7 } } }),
        { name: 'where', in: 'query', content: { 'application/json': { schema: { type: 'object' }, example: { x: 1 } } } },
      ]),
    },
    '/named': {
      get: op('named', [q('city', s(), { examples: { tokyo: { summary: 'Capital', value: 'Tokyo' }, osaka: { summary: 'West', value: 'Osaka' } } })]),
    },
    '/upload': { post: op('upload', [], { requestBody: { content: { 'multipart/form-data': { schema: form }, 'application/json': { schema: { type: 'object', properties: { title: s({ example: 'JSON cat' }) } } } } } }) },
    '/login': { post: op('login', [], { requestBody: { content: { 'application/x-www-form-urlencoded': { schema: { type: 'object', properties: { user: s(), pin: s() } }, example: { user: 'neko' } } } } }) },
    '/json': { post: op('json', [], { requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { title: s({ example: 'My cat' }) } } } } } }) },
  },
};

const oas31 = {
  openapi: '3.1.0',
  info: { title: 'Library', version: '1.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/search': {
      get: op('search', [
        q('q', { type: ['string', 'null'], examples: ['cats', 'dogs'] }),
        q('page', { anyOf: [{ type: 'integer', example: 2 }, { type: 'null' }] }),
        q('ids', { type: 'array', items: { type: 'integer' }, examples: [[1, 2]] }),
      ]),
    },
  },
};

const swagger2 = {
  swagger: '2.0',
  info: { title: 'Library', version: '1.0' },
  basePath: '/api',
  paths: {
    '/old': {
      get: op('old', [
        { name: 'author', in: 'query', type: 'string', 'x-example': 'Natsume' },
        { name: 'limit', in: 'query', type: 'integer', default: 10, 'x-example': 50 },
        { name: 'kind', in: 'query', type: 'string', enum: ['novel', 'comic'], required: true },
      ]),
      post: op('oldBody', [{ name: 'body', in: 'body', schema: { type: 'object', properties: { title: s({ example: 'My cat' }) } } }], { consumes: ['application/json'] }),
    },
  },
};

const demo = {
  openapi: '3.0.3',
  info: { title: 'Library', version: '1.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/books': {
      get: op('listBooks', [
        q('author', s(), { example: 'Natsume Soseki' }),
        q('published_after', s({ format: 'date' }), { example: '1905-01-01' }),
        q('genre', s({ enum: ['novel', 'poetry', 'comic'] }), { example: 'poetry' }),
        q('tags', { type: 'array', items: s() }, { example: ['cats', 'classic'] }),
        q('limit', { type: 'integer', default: 10 }, { example: 50 }),
      ], { summary: 'Find books' }),
    },
  },
};

module.exports = { oas30, oas31, swagger2, demo };
