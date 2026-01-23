"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeHtmlFromBuffer = decodeHtmlFromBuffer;
exports.fetchHtml = fetchHtml;
const axios_1 = __importDefault(require("axios"));
const iconv = __importStar(require("iconv-lite"));
const playwright_fetcher_1 = require("./render/playwright_fetcher");
const captcha_detector_1 = require("./utils/captcha_detector");
function detectCharsetFromHeaders(contentType) {
    if (!contentType)
        return null;
    const m = /charset=([^;]+)/i.exec(contentType);
    if (m && m[1])
        return m[1].trim().toLowerCase();
    return null;
}
function detectCharsetFromMeta(sampleHtmlLatin1) {
    // look for <meta charset="..."> or <meta http-equiv="Content-Type" content="text/html; charset=...">
    const m1 = /<meta[^>]+charset=["']?\s*([^"'\s>]+)/i.exec(sampleHtmlLatin1);
    if (m1 && m1[1])
        return m1[1].trim().toLowerCase();
    const m2 = /<meta[^>]+content=["'][^"']*charset\s*=\s*([^"'\s>;]+)/i.exec(sampleHtmlLatin1);
    if (m2 && m2[1])
        return m2[1].trim().toLowerCase();
    return null;
}
function decodeHtmlFromBuffer(buf, contentTypeHeader) {
    // 1) prefer header charset
    let charset = detectCharsetFromHeaders(contentTypeHeader);
    if (!charset) {
        // 2) inspect first KB decoded as latin1 to find meta charset
        const sample = buf.slice(0, 2048).toString('latin1');
        charset = detectCharsetFromMeta(sample);
    }
    // default to utf-8 if still unknown
    if (!charset)
        charset = 'utf-8';
    // iconv-lite supports many encodings like windows-1251, cp1251, koi8-r etc.
    try {
        return iconv.decode(buf, charset);
    }
    catch (e) {
        // fallback attempts
        try {
            return iconv.decode(buf, 'windows-1251');
        }
        catch {
            return buf.toString('utf-8');
        }
    }
}
// Fetch HTML with charset-aware decoding, UA rotation and browser fallback
async function fetchHtml(url) {
    const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:116.0) Gecko/20100101 Firefox/116.0',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
    ];
    for (let i = 0; i < userAgents.length; i++) {
        const ua = userAgents[i];
        try {
            const resp = await axios_1.default.get(url, {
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
            if ((0, captcha_detector_1.isCaptchaPage)(html)) {
                console.warn(`Captcha detected on ${url} with UA ${ua}; trying next UA`);
                continue;
            }
            if (resp.status === 200)
                return html;
            // for non-200 but body present, still return decoded body
            return html;
        }
        catch (err) {
            // try next UA
        }
    }
    // Fallback: try Playwright-based rendering if available (Playwright returns a string)
    try {
        const htmlFromPlaywright = await (0, playwright_fetcher_1.fetchHtmlPlaywright)(url, 15000);
        if (htmlFromPlaywright && htmlFromPlaywright.trim()) {
            return htmlFromPlaywright;
        }
    }
    catch {
        // ignore and fall through to other fallback
    }
    // Fallback: fetch via a public rendering service to bypass bot protection (best-effort)
    try {
        const safeUrl = encodeURIComponent(url);
        const rjina = await axios_1.default.get(`https://r.jina.ai/http://${safeUrl}`, { timeout: 15000 });
        // jina returns UTF-8 string response
        return rjina.data;
    }
    catch {
        console.warn(`All fetch attempts failed for ${url}; returning empty HTML`);
        return '';
    }
}
