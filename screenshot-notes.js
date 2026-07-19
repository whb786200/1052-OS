const { chromium } = require('D:/DevTools/npm-global/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto('http://localhost:10052/notes', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);

  // Get page title and visible text
  const title = await page.title();
  console.log('Page title:', title);

  // Get main content structure
  const headings = await page.$$eval('h1, h2, h3', els => els.map(e => e.tagName + ': ' + e.textContent));
  console.log('Headings:', headings);

  // Get all visible text
  const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 3000));
  console.log('--- BODY TEXT ---');
  console.log(bodyText);

  await browser.close();
})();
