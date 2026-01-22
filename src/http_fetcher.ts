import axios from 'axios';
import { fetchHtmlPlaywright } from './render/playwright_fetcher';
import { isCaptchaPage } from './utils/captcha_detector';

// Fetch HTML with UA rotation and a safe fallback for blocked pages (403)
export async function fetchHtml(url: string): Promise<string> {
  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:116.0) Gecko/20100101 Firefox/116.0',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
  ];

  for (let i = 0; i < userAgents.length; i++) {
    try {
      const ua = userAgents[i];
      const resp = await axios.get(url, {
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        timeout: 15000
      });
      if (resp.status === 200 && typeof resp.data === 'string') {
        const html = resp.data;
        if (isCaptchaPage(html)) {
          console.warn(`Captcha detected on ${url} with UA ${ua}; trying next UA`);
          continue;
        }
        return html;
      } else {
        if (resp.status === 403) {
          // try next UA
          continue;
        }
        const body = resp.data as string;
        if (isCaptchaPage(body)) {
          console.warn(`Captcha detected on ${url} with UA ${ua} (non-200 body)`);
          continue;
        }
        return body;
      }
    } catch {
      // try next UA
    }
  }
  // Fallback: try Playwright-based rendering if available
  try {
    const htmlFromPlaywright = await fetchHtmlPlaywright(url, 15000);
    if (htmlFromPlaywright && htmlFromPlaywright.trim()) {
      return htmlFromPlaywright;
    }
  } catch {
    // ignore and fall through to error
  }
  // Fallback: fetch via a public rendering service to bypass bot protection (best-effort)
  try {
    const safeUrl = encodeURIComponent(url);
    const rjina = await axios.get(`https://r.jina.ai/http://${safeUrl}`, { timeout: 15000 });
    return rjina.data as string;
  } catch {
    // All attempts failed; return empty content gracefully so caller can decide how to proceed
    console.warn(`All fetch attempts failed for ${url}; returning empty HTML`);
    return '';
  }
}
