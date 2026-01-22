"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchHtml = fetchHtml;
const axios_1 = __importDefault(require("axios"));
const browserProvider_1 = require("./browserProvider");
async function fetchHtml(url) {
    try {
        const resp = await axios_1.default.get(url, { timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });
        const body = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
        // Простая проверка на Cloudflare / JS-check
        if (/Checking your browser|cf-browser-verification|Cloudflare/i.test(body)) {
            // fallback to Playwright to render JS and bypass challenge
            return await (0, browserProvider_1.fetchWithBrowser)(url);
        }
        return body;
    }
    catch (err) {
        // при ошибке (например, капча/403) пробуем через браузер
        return await (0, browserProvider_1.fetchWithBrowser)(url);
    }
}
