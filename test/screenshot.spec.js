// Makes the picture in the README, and stock phone screenshots to compare with.
const { test, expect } = require('@playwright/test');

test('before and after', async ({ page }, info) => {
  const shots = [];
  await page.setViewportSize(info.project.name === 'iphone' ? { width: 320, height: 568 } : { width: 760, height: 900 });
  for (const off of ['&off=1', '']) {
    await page.goto('/page?v=5&spec=demo' + off);
    await page.getByRole('button', { name: /^Try it out/ }).click();
    await page.waitForTimeout(300);
    expect(await page.locator('.table-container').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    const png = await page.locator('.parameters-container').screenshot(info.project.name === 'iphone' ? { path: `shots/iphone-demo${off ? '-stock' : ''}.png` } : {});
    shots.push('data:image/png;base64,' + png.toString('base64'));
  }
  if (info.project.name !== 'chromium') return;
  await page.setViewportSize({ width: 1500, height: 700 });
  await page.setContent(`<style>body{margin:0;padding:24px;display:flex;gap:24px;background:#fff;font:600 20px sans-serif;color:#3b4151;width:max-content}
    p{margin:0 0 12px}img{display:block;border:1px solid #c5d5e4;border-radius:4px}</style>
    <div><p>Swagger UI</p><img src="${shots[0]}"></div><div><p>With this plugin</p><img src="${shots[1]}"></div>`);
  await page.locator('body').screenshot({ path: 'shots/readme.png' });
});
