"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchHtml = fetchHtml;
const axios_1 = __importDefault(require("axios"));
const playwright_fetcher_1 = require("./render/playwright_fetcher");
const captcha_detector_1 = require("./utils/captcha_detector");
// Fetch HTML with UA rotation and a safe fallback for blocked pages (403)
async function fetchHtml(url) {
    const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:116.0) Gecko/20100101 Firefox/116.0',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
    ];
    for (let i = 0; i < userAgents.length; i++) {
        try {
            const ua = userAgents[i];
            const resp = await axios_1.default.get(url, {
                headers: {
                    'User-Agent': ua,
                    'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
                },
                timeout: 15000
            });
            if (resp.status === 200 && typeof resp.data === 'string') {
                const html = resp.data;
                if ((0, captcha_detector_1.isCaptchaPage)(html)) {
                    console.warn(`Captcha detected on ${url} with UA ${ua}; trying next UA`);
                    continue;
                }
                return html;
            }
            else {
                if (resp.status === 403) {
                    // try next UA
                    continue;
                }
                const body = resp.data;
                if ((0, captcha_detector_1.isCaptchaPage)(body)) {
                    console.warn(`Captcha detected on ${url} with UA ${ua} (non-200 body)`);
                    continue;
                }
                return body;
            }
        }
        catch {
            // try next UA
        }
    }
    // Fallback: try Playwright-based rendering if available
    try {
        const htmlFromPlaywright = await (0, playwright_fetcher_1.fetchHtmlPlaywright)(url, 15000);
        if (htmlFromPlaywright && htmlFromPlaywright.trim()) {
            return htmlFromPlaywright;
        }
    }
    catch {
        // ignore and fall through to error
    }
    // Fallback: fetch via a public rendering service to bypass bot protection (best-effort)
    try {
        const safeUrl = encodeURIComponent(url);
        const rjina = await axios_1.default.get(`https://r.jina.ai/http://${safeUrl}`, { timeout: 15000 });
        return rjina.data;
    }
    catch {
        // All attempts failed; return empty content gracefully so caller can decide how to proceed
        console.warn(`All fetch attempts failed for ${url}; returning empty HTML`);
        return '';
    }
}
