import { chromium } from 'playwright';

export async function fetchWithBrowser(url: string, timeout = 30000): Promise<string> {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  // Открываем и ждём networkidle (или перенаправления), увеличиваем таймаут т.к. Cloudflare может подождать
  await page.goto(url, { waitUntil: 'networkidle', timeout: timeout });

  // Ждём, пока текст страницы перестанет содержать индикаторы проверки Cloudflare.
  // Это простой heuristic — можно настроить по реальным страницам.
  try {
    await page.waitForFunction(() => {
      const t = document.body ? document.body.innerText : '';
      return !/Checking your browser|cf-browser-verification|Cloudflare/i.test(t);
    }, { timeout });
  } catch {
    // Ничего, просто продолжим: возможно проверка уже пройдена или страница не содержит явного текста.
  }

  const html = await page.content();
  await browser.close();
  return html;
}