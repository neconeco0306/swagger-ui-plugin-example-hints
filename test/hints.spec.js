const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const URLS = { 'Swagger UI 5': '/page?v=5', 'Swagger UI 5.0': '/page?v=50', 'Swagger UI 4': '/page?v=4' };

// Opens an operation with "Try it out" and returns helpers for it.
async function open(page, url, operation) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/api/**', (route) => route.fulfill({ json: {} }));
  await page.goto(url);
  const op = page.locator(`.opblock[id$="-${operation}"]`);
  await op.scrollIntoViewIfNeeded();
  const row = (name) => op.locator(`tr[data-param-name="${name}"], tr[data-property-name="${name}"]`);
  const o = {
    op, row, errors,
    input: (name) => row(name).locator('input[type=text], textarea').first(),
    select: (name) => row(name).locator('select').last(),
    use: (name) => row(name).getByRole('button', { name: /^Use example/ }),
    try: () => op.getByRole('button', { name: /^Try it out/ }).click(),
    async send() {
      await page.waitForTimeout(450); // text fields report their value after 350 ms
      const wait = page.waitForRequest('**/api/**');
      await op.getByRole('button', { name: 'Execute' }).click();
      const request = await wait;
      return { url: new URL(request.url()), headers: await request.allHeaders(), body: request.postData() };
    },
  };
  return o;
}

for (const [name, base] of Object.entries(URLS)) {
  test.describe(name, () => {
    test.skip(({ browserName }) => name.endsWith('5.0') && browserName !== 'chromium');

    test('without the plugin, examples are sent', async ({ page }) => {
      const o = await open(page, base + '&off=1', 'listBooks');
      await o.try();
      expect((await o.send()).url.search).toContain('author=Natsume');
    });

    test('examples are placeholders and are not sent', async ({ page }) => {
      const o = await open(page, base, 'listBooks');
      await expect(o.input('from')).toHaveAttribute('placeholder', 'e.g. 2026-01-31'); // also before "Try it out"
      await o.try();
      for (const [param, example] of [['author', 'Natsume'], ['from', '2026-01-31'], ['min_pages', '0'], ['X-Request-Tag', 'abc-123']]) {
        await expect(o.input(param)).toHaveValue('');
        await expect(o.input(param)).toHaveAttribute('placeholder', 'e.g. ' + example);
      }
      await expect(o.input('plain')).toHaveAttribute('placeholder', 'plain');
      await expect(o.use('plain')).toHaveCount(0);
      const sent = await o.send();
      expect(sent.url.search).toBe('?limit=10');
      expect(sent.headers['x-request-tag']).toBeUndefined();
      expect(o.errors).toEqual([]);
    });

    test('a default is filled in, even if there is an example', async ({ page }) => {
      const o = await open(page, base, 'listBooks');
      await o.try();
      await expect(o.input('limit')).toHaveValue('10');
    });

    test('one click fills in the example', async ({ page }) => {
      const o = await open(page, base, 'listBooks');
      await o.try();
      await expect(o.use('limit')).toHaveText('Use example: 50'); // the placeholder is hidden behind the default
      for (const p of ['author', 'min_pages', 'limit', 'X-Request-Tag']) await o.use(p).click();
      await expect(o.input('author')).toHaveValue('Natsume');
      await expect(o.use('author')).toHaveCount(0);
      const sent = await o.send();
      expect(sent.url.search).toBe('?author=Natsume&min_pages=0&limit=50');
      expect(sent.headers['x-request-tag']).toBe('abc-123');
    });

    test('an optional field with a pattern can be left empty or cleared', async ({ page }) => {
      const o = await open(page, base, 'listBooks');
      await o.try();
      await o.input('code').fill('XYZ');
      expect((await o.send()).url.searchParams.get('code')).toBe('XYZ');
      await o.input('code').fill('');
      expect((await o.send()).url.searchParams.has('code')).toBe(false);
    });

    test('a required path parameter has to be typed', async ({ page }) => {
      const o = await open(page, base, 'getBook');
      let sent = 0;
      page.on('request', (r) => { if (r.url().includes('/api/')) sent++; });
      await o.try();
      await o.op.getByRole('button', { name: 'Execute' }).click();
      await expect(o.input('id')).toHaveClass(/invalid/);
      expect(sent).toBe(0);
      await o.use('id').click();
      expect((await o.send()).url.pathname).toBe('/api/books/48e3cece-37c6-4d92-b0d8-3620ef27d219');
    });

    test('dropdowns start without a choice', async ({ page }) => {
      const o = await open(page, base, 'choices');
      await expect(o.row('sort')).toContainText('Example : desc');
      await o.try();
      for (const p of ['sort', 'kind', 'sold']) await expect(o.select(p)).toHaveValue('');
      await expect(o.select('only')).toHaveValue('one');
      await expect(o.select('order')).toHaveValue('down');
      await o.select('kind').selectOption('novel');
      await o.use('sold').click();
      await expect(o.use('sort')).toHaveText('Use example: desc');
      expect((await o.send()).url.search).toBe('?kind=novel&only=one&sold=false&order=down');
      await o.use('kind').click();
      await expect(o.select('kind')).toHaveValue('comic');
    });

    test('arrays and objects', async ({ page }) => {
      const o = await open(page, base, 'lists');
      await o.try();
      expect((await o.send()).url.search).toBe('?days=mon');
      await expect(o.use('ids')).toHaveText('Use example: [3,5]');
      await expect(o.input('where')).toHaveAttribute('placeholder', /^e\.g\. \{\s*"x": 1\s*\}$/);
      await expect(o.input('filter')).toHaveAttribute('placeholder', /"a": 7/);
      for (const p of ['ids', 'langs', 'where', 'filter']) await o.use(p).click();
      const params = (await o.send()).url.searchParams;
      expect(params.getAll('ids')).toEqual(['3', '5']);
      expect(params.getAll('langs')).toEqual(['en']);
      expect(JSON.parse(params.get('where'))).toEqual({ x: 1 });
      expect(params.get('a')).toBe('7');
      expect(o.errors).toEqual([]);
    });

    test('named examples', async ({ page }) => {
      const o = await open(page, base, 'named');
      await o.try();
      await expect(o.input('city')).toHaveValue('');
      await expect(o.input('city')).toHaveAttribute('placeholder', 'e.g. Tokyo');
      expect((await o.send()).url.search).toBe('');
      await o.use('city').click();
      await expect(o.input('city')).toHaveValue('Tokyo');
      await o.op.locator('.examples-select select').selectOption('osaka');
      await expect(o.input('city')).toHaveValue('Osaka');
      expect((await o.send()).url.search).toBe('?city=Osaka');
    });

    test('form body: only defaults and typed fields are sent', async ({ page }) => {
      const o = await open(page, base, 'upload');
      await o.try();
      await expect(o.input('title')).toHaveAttribute('placeholder', 'e.g. My cat');
      for (const p of ['title', 'note', 'size']) await expect(o.input(p)).toHaveValue('');
      await expect(o.input('lang')).toHaveValue('en');
      for (const p of ['color', 'public']) await expect(o.select(p)).toHaveValue('');
      await o.input('title').fill('Typed');
      await o.select('color').selectOption('red');
      await o.use('size').click();
      await o.use('tags').click();
      const { body } = await o.send();
      const names = [...body.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map((m) => m[1] + '=' + m[2]);
      expect(names).toEqual(['title=Typed', 'lang=en', 'color=red', 'tags=a,b', 'size=0']);
      expect(o.errors).toEqual([]);
    });

    test('form body: typed values stay after Cancel, Reset goes back to the defaults', async ({ page }) => {
      const o = await open(page, base, 'upload');
      await o.try();
      const reset = o.op.getByRole('button', { name: 'Reset' });
      await expect(o.input('lang')).toHaveValue('en');
      await expect(reset).toHaveCount(0);
      await o.input('title').fill('My cat');
      await expect(reset).toBeVisible();
      await o.op.getByRole('button', { name: 'Cancel' }).click();
      await o.try();
      await expect(o.input('title')).toHaveValue('My cat');
      await reset.click();
      await expect(o.input('title')).toHaveValue('');
      await expect(o.input('lang')).toHaveValue('en');
      await expect(reset).toHaveCount(0);
    });

    test('form body: switching to JSON and back', async ({ page }) => {
      const o = await open(page, base, 'upload');
      await o.try();
      const type = o.op.locator('.body-param-content-type select');
      await type.selectOption('application/json');
      await expect(o.op.locator('textarea.body-param__text')).toHaveValue(/JSON cat/);
      await type.selectOption('multipart/form-data');
      await expect(o.input('title')).toHaveValue('');
      await expect(o.input('lang')).toHaveValue('en');
    });

    test('form body: example of the whole body', async ({ page }) => {
      const o = await open(page, base, 'login');
      await o.try();
      await expect(o.input('user')).toHaveAttribute('placeholder', 'e.g. neko');
      await expect(o.use('pin')).toHaveCount(0);
      await o.input('pin').fill('1');
      expect((await o.send()).body).toBe('pin=1');
    });

    test('JSON bodies keep their sample', async ({ page }) => {
      const o = await open(page, base, 'json');
      await o.try();
      expect(JSON.parse((await o.send()).body)).toEqual({ title: 'My cat' });
    });

    test('Swagger 2.0', async ({ page }) => {
      const o = await open(page, base + '&spec=swagger2', 'old');
      await o.try();
      await expect(o.input('author')).toHaveAttribute('placeholder', 'e.g. Natsume');
      await expect(o.input('limit')).toHaveValue('10');
      await expect(o.select('kind')).toHaveValue('');
      await o.select('kind').selectOption('comic');
      expect((await o.send()).url.search).toBe('?limit=10&kind=comic');
      const b = await open(page, base + '&spec=swagger2', 'oldBody');
      await b.try();
      expect(JSON.parse((await b.send()).body)).toEqual({ title: 'My cat' });
      expect(o.errors).toEqual([]);
    });

    test('works on a phone, with the keyboard and with screen readers', async ({ page }, info) => {
      const o = await open(page, base, 'listBooks');
      await o.try();
      await o.op.screenshot({ path: `shots/${info.project.name}-${name.split(' ').pop()}-text.png` });
      const { violations } = await new AxeBuilder({ page }).include('.example-hint').analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
      const button = page.getByRole('button', { name: 'Use example Natsume for author' });
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(o.input('author')).toHaveValue('Natsume');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const id of ['choices', 'lists', 'upload', 'named']) {
        const other = page.locator(`.opblock[id$="-${id}"]`);
        await other.getByRole('button', { name: /^Try it out/ }).click();
        await other.screenshot({ path: `shots/${info.project.name}-${name.split(' ').pop()}-${id}.png` });
      }
    });
  });
}

test('OpenAPI 3.1', async ({ page }) => {
  const o = await open(page, '/page?v=5&spec=oas31', 'search');
  await o.try();
  await expect(o.input('q')).toHaveAttribute('placeholder', 'e.g. cats');
  await expect(o.input('page')).toHaveAttribute('placeholder', 'e.g. 2');
  await o.use('ids').click();
  await o.use('page').click();
  expect((await o.send()).url.search).toBe('?page=2&ids=1&ids=2');
  expect(o.errors).toEqual([]);
});

for (const url of ['/express/', '/react']) {
  test('works in ' + url, async ({ page }) => {
    const o = await open(page, url, 'listBooks');
    await o.try();
    await expect(o.input('author')).toHaveAttribute('placeholder', 'e.g. Natsume');
    await o.use('author').click();
    expect((await o.send()).url.search).toBe('?author=Natsume&limit=10');
    expect(o.errors).toEqual([]);
  });
}
