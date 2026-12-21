import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = fileURLToPath(new URL('./app-store/raw', import.meta.url));
const ORIGIN = 'http://localhost:8081';

const session = {
  id: 'me',
  name: 'Alex Rivera',
  headline: 'Founder & Product Lead',
  email: 'alex@networkapp.io',
  provider: 'email',
  company: 'Studio North',
  location: 'San Francisco, CA',
  eventRadius: 30,
  interests: ['Founders', 'Product', 'AI / ML', 'Design'],
  expertise: ['Product', 'Founders'],
  experience: [
    {
      id: 'me-1',
      role: 'Founder & Product Lead',
      organization: 'Studio North',
      startYear: 2022,
      endYear: null,
      summary: 'Building the product and the gatherings around it.',
    },
    {
      id: 'me-2',
      role: 'Product Manager',
      organization: 'Northwind',
      startYear: 2018,
      endYear: 2022,
      summary: 'Shipped the design system the growth team still uses.',
    },
  ],
  networkingFor: ['Co-founder', 'Investors', 'Hiring'],
  interestsReady: true,
};

const shots = [
  { name: 'welcome', path: '/welcome', needle: 'Get started', signedIn: false },
  { name: 'people', path: '/discover', needle: 'Maya', signedIn: true },
  { name: 'profile', path: '/profile', needle: 'Experience', signedIn: true },
  { name: 'person', path: '/person/p1', needle: 'Ridgeline', signedIn: true },
  { name: 'relations', path: '/connections', needle: 'Import LinkedIn', signedIn: true },
  { name: 'events', path: '/events', needle: 'Sidebarr', signedIn: true },
];

async function shoot(page, shot, dir) {
  if (shot.signedIn) {
    await page.evaluateOnNewDocument((value) => {
      localStorage.setItem('network.session.v1', value);
    }, JSON.stringify(session));
  }
  await page.goto(ORIGIN + shot.path, { waitUntil: 'networkidle0', timeout: 45000 });
  try {
    await page.waitForFunction((needle) => document.body.innerText.includes(needle), { timeout: 12000 }, shot.needle);
  } catch {
    // Capture whatever rendered so a sparse screen is still visible.
  }
  await new Promise((r) => setTimeout(r, 800));
  const text = await page.evaluate(() => document.body.innerText.slice(0, 280).replaceAll('\n', ' | '));
  const file = `${dir}/${shot.name}.png`;
  await page.screenshot({ path: file, type: 'png' });
  console.log(shot.name, text);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars'],
});

await mkdir(`${OUT}/iphone`, { recursive: true });
await mkdir(`${OUT}/ipad`, { recursive: true });

const iphone = await browser.newPage();
await iphone.setViewport({ width: 402, height: 874, deviceScaleFactor: 3 });
for (const shot of shots) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 402, height: 874, deviceScaleFactor: 3 });
  await shoot(page, shot, `${OUT}/iphone`);
  await context.close();
}
await iphone.close();

for (const shot of shots) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1032, height: 1376, deviceScaleFactor: 2 });
  await shoot(page, shot, `${OUT}/ipad`);
  await context.close();
}

await browser.close();
