"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlaywrightFetcher = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const readline_1 = __importDefault(require("readline"));
const playwright_1 = require("playwright");
const STORAGE_FILE = path_1.default.resolve(process.cwd(), 'playwright-storage.json');
function waitForEnter() {
    const rl = readline_1.default.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(resolve => rl.question('Нажмите Enter после решения капчи в браузере...', () => { rl.close(); resolve(); }));
}
class PlaywrightFetcher {
    constructor() {
        this.browser = null;
        this.context = null;
        // HEADLESS env: set to "0" or "false" to run headed (recommended for first run)
        const env = process.env.HEADLESS;
        this.headless = !(env === '0' || env === 'false');
    }
    async init() {
        if (this.browser)
            return;
        this.browser = await playwright_1.chromium.launch({
            headless: this.headless,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-blink-features=AutomationControlled',
            ],
        });
        // realistic user agent + locale options
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
        const contextOptions = {
            userAgent,
            locale: 'ru-RU',
            timezoneId: 'Europe/Moscow',
            viewport: { width: 1280, height: 800 },
        };
        if (fs_1.default.existsSync(STORAGE_FILE)) {
            contextOptions.storageState = STORAGE_FILE;
            console.log('[playwright] Использую существующее состояние сессии:', STORAGE_FILE);
        }
        else {
            console.log('[playwright] Storage state не найден — будет создан после ручного решения капчи (если потребуется).');
        }
        this.context = await this.browser.newContext(contextOptions);
        // Убираем navigator.webdriver признак (частично)
        await this.context.addInitScript(() => {
            // @ts-ignore
            Object.defineProperty(navigator, 'webdriver', { get: () => false });
        });
    }
    async fetch(url, opts = {}) {
        var _a;
        if (!this.browser || !this.context)
            await this.init();
        const page = await this.context.newPage();
        try {
            const timeout = (_a = opts.timeout) !== null && _a !== void 0 ? _a : 60000;
            console.log(`[playwright] Навигация: ${url} (headless=${this.headless})`);
            await page.goto(url, { waitUntil: 'networkidle', timeout });
            // короткая пауза чтобы JS дополнил DOM
            await page.waitForTimeout(800);
            // проверим — не капча ли пришла
            const content = await page.content();
            if (this.isCloudflareChallenge(content)) {
                console.warn('[playwright] Обнаружен Cloudflare challenge / captcha на', url);
                if (!this.headless) {
                    console.log('[playwright] Открыт headful браузер — решите капчу вручную в окне браузера.');
                    // даём пользователю время решить капчу в открытой вкладке
                    await waitForEnter();
                    // после ручного решения сохраняем storageState
                    try {
                        await this.context.storageState({ path: STORAGE_FILE });
                        console.log('[playwright] Состояние сессии сохранено в', STORAGE_FILE);
                    }
                    catch (e) {
                        console.warn('[playwright] Не удалось сохранить storageState:', e);
                    }
                    // обновим контент после решения
                    await page.reload({ waitUntil: 'networkidle', timeout });
                    await page.waitForTimeout(500);
                    const contentAfter = await page.content();
                    return contentAfter;
                }
                else {
                    // headless — попробуем дать немного больше времени, но часто это не помогает
                    console.log('[playwright] Скрипт в headless: ожидаем ещё 10s, возможно challenge автоматически пройдет.');
                    await page.waitForTimeout(10000);
                    const contentAfter = await page.content();
                    if (this.isCloudflareChallenge(contentAfter)) {
                        throw new Error('Cloudflare challenge не пройден (headless). Запустите с HEADLESS=0 и решите капчу вручную, либо используйте внешнее API/прокси.');
                    }
                    return contentAfter;
                }
            }
            // если всё ок — возвращаем HTML
            return content;
        }
        finally {
            await page.close();
        }
    }
    isCloudflareChallenge(html) {
        if (!html)
            return false;
        const checks = [
            /cf-browser-verification/i,
            /Just a moment/i,
            /Checking your browser/i,
            /id="cf-challenge"/i,
            /Turnstile/i,
            /g-recaptcha/i,
            /captcha/i,
            /cloudflare/i,
        ];
        return checks.some(rx => rx.test(html));
    }
    async close() {
        try {
            if (this.context) {
                // попытка сохранить состояние при закрытии
                try {
                    await this.context.storageState({ path: STORAGE_FILE });
                }
                catch { /* ignore */ }
                await this.context.close();
            }
            if (this.browser)
                await this.browser.close();
        }
        finally {
            this.context = null;
            this.browser = null;
        }
    }
}
exports.PlaywrightFetcher = PlaywrightFetcher;
exports.default = PlaywrightFetcher;
