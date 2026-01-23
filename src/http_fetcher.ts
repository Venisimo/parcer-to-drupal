import axios from 'axios';
import * as iconv from 'iconv-lite';
import { fetchHtmlPlaywright } from './render/playwright_fetcher';
import { isCaptchaPage } from './utils/captcha_detector';

function detectCharsetFromHeaders(contentType?: string | null): string | null {
  if (!contentType) return null;
  const m = /charset=([^;]+)/i.exec(contentType);
  if (m && m[1]) return m[1].trim().toLowerCase();
  return null;
}

function detectCharsetFromMeta(sampleHtmlLatin1: string): string | null {
  // look for <meta charset="..."> or <meta http-equiv="Content-Type" content="text/html; charset=...">
  const m1 = /<meta[^>]+charset=["']?\s*([^"'\s>]+)/i.exec(sampleHtmlLatin1);
  if (m1 && m1[1]) return m1[1].trim().toLowerCase();
  const m2 = /<meta[^>]+content=["'][^"']*charset\s*=\s*([^"'\s>;]+)/i.exec(sampleHtmlLatin1);
  if (m2 && m2[1]) return m2[1].trim().toLowerCase();
  return null;
}

export function decodeHtmlFromBuffer(buf: Buffer, contentTypeHeader?: string | null): string {
  // 1) prefer header charset
  let charset = detectCharsetFromHeaders(contentTypeHeader);
  if (!charset) {
    // 2) inspect first KB decoded as latin1 to find meta charset
    const sample = buf.slice(0, 2048).toString('latin1');
    charset = detectCharsetFromMeta(sample);
  }

  // default to utf-8 if still unknown
  if (!charset) charset = 'utf-8';

  // iconv-lite supports many encodings like windows-1251, cp1251, koi8-r etc.
  try {
    return iconv.decode(buf, charset);
  } catch (e) {
    // fallback attempts
    try {
      return iconv.decode(buf, 'windows-1251');
    } catch {
      return buf.toString('utf-8');
    }
  }
}

// Fetch HTML with charset-aware decoding, UA rotation and browser fallback
export async function fetchHtml(url: string): Promise<string> {
  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:116.0) Gecko/20100101 Firefox/116.0',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
  ];

  for (let i = 0; i < userAgents.length; i++) {
    const ua = userAgents[i];
    try {
      const resp = await axios.get(url, {
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        timeout: 15000,
        responseType: 'arraybuffer' // get raw bytes
      });

      const buf = Buffer.from(resp.data);
      const contentTypeHeader = (resp.headers && resp.headers['content-type']) ? String(resp.headers['content-type']) : null;
      const html = decodeHtmlFromBuffer(buf, contentTypeHeader);

      if (isCaptchaPage(html)) {
        console.warn(`Captcha detected on ${url} with UA ${ua}; trying next UA`);
        continue;
      }

      if (resp.status === 200) return html;
      // for non-200 but body present, still return decoded body
      return html;
    } catch (err) {
      // try next UA
    }
  }

  // Fallback: try Playwright-based rendering if available (Playwright returns a string)
  try {
    const htmlFromPlaywright = await fetchHtmlPlaywright(url, 15000);
    if (htmlFromPlaywright && htmlFromPlaywright.trim()) {
      return htmlFromPlaywright;
    }
  } catch {
    // ignore and fall through to other fallback
  }

  // Fallback: fetch via a public rendering service to bypass bot protection (best-effort)
  try {
    const safeUrl = encodeURIComponent(url);
    const rjina = await axios.get(`https://r.jina.ai/http://${safeUrl}`, { timeout: 15000 });
    // jina returns UTF-8 string response
    return rjina.data as string;
  } catch {
    console.warn(`All fetch attempts failed for ${url}; returning empty HTML`);
    return '';
  }
}