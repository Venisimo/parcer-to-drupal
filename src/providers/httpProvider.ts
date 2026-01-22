import axios from 'axios';
import { fetchWithBrowser } from './browserProvider';

export async function fetchHtml(url: string): Promise<string> {
  try {
    const resp = await axios.get(url, { timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const body: string = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);

    // Простая проверка на Cloudflare / JS-check
    if (/Checking your browser|cf-browser-verification|Cloudflare/i.test(body)) {
      // fallback to Playwright to render JS and bypass challenge
      return await fetchWithBrowser(url);
    }

    return body;
  } catch (err) {
    // при ошибке (например, капча/403) пробуем через браузер
    return await fetchWithBrowser(url);
  }
}