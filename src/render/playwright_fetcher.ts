export async function fetchHtmlPlaywright(url: string, timeoutMs: number = 15000): Promise<string> {
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    // give some time for dynamic content to render
    await page.waitForTimeout(1000);
    const content = await page.content();
    await browser.close();
    return content;
  } catch {
    // If Playwright is not available or fails, return empty to allow fallback logic
    return '';
  }
}
