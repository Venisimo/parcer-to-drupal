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
Object.defineProperty(exports, "__esModule", { value: true });
const html_content_extractor_1 = require("./parsers/html_content_extractor");
const captcha_detector_1 = require("./utils/captcha_detector");
const http_fetcher_1 = require("./http_fetcher");
const test_data_provider_1 = require("./providers/test_data_provider");
const json_exporter_1 = require("./export/json_exporter");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Простая эвристика по URL:
 * - Принимаем корень сайта ("/").
 * - Принимаем имена файлов, содержащие суффикс _a перед .html, например:
 *   - something_a.html
 *   - something_a_0001.html
 * Пропускаем страницы с _c.html и прочие служебные/оглавляющие страницы.
 */
function isLikelyContentUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string')
        return false;
    let parsed = null;
    try {
        parsed = new URL(rawUrl);
    }
    catch {
        // Может быть относительный URL — попробуем считать его относительным к firenotes
        try {
            parsed = new URL(rawUrl, 'https://firenotes.ru');
        }
        catch {
            return false;
        }
    }
    const pathname = parsed.pathname || '/';
    if (pathname === '/' || pathname === '')
        return true;
    const filename = path.basename(pathname);
    if (!filename)
        return false;
    // Файлы с суффиксом _a, включая _a_0001.html
    const re = /_a(?:_[0-9]+)*\.html$/i;
    if (re.test(filename))
        return true;
    return false;
}
// Simple orchestrator to produce a Drupal-ready JSON export
async function main() {
    var _a, _b;
    // 1) Prepare sources
    const cwd = process.cwd();
    console.log(`[firenotes] Working dir: ${cwd}`);
    console.log('[firenotes] Starting export pipeline...');
    const testFiles = [
        path.resolve(cwd, 'test', 'page1.json'),
        path.resolve(cwd, 'test', 'page2.json'),
        path.resolve(cwd, 'test', 'page3.json'),
    ];
    let articles = [];
    // If test data exists and is populated (has url & title), load them directly
    const testDataExists = testFiles.every(p => fs.existsSync(p));
    const testDataPopulated = testFiles.every(p => {
        var _a, _b;
        try {
            const raw = fs.readFileSync(p, 'utf-8');
            const d = JSON.parse(raw);
            const ok = d && ((_a = d.url) !== null && _a !== void 0 ? _a : '').toString().trim().length > 0 && ((_b = d.title) !== null && _b !== void 0 ? _b : '').toString().trim().length > 0;
            return !!ok;
        }
        catch {
            return false;
        }
    });
    if (testDataExists && testDataPopulated) {
        const testProvider = new test_data_provider_1.TestDataProvider(testFiles);
        articles = await testProvider.fetchArticles();
        console.log(`Loaded ${articles.length} article(s) from test data.`);
    }
    else {
        // Otherwise, try to load sitemap and parse live pages
        console.log('[firenotes] No valid test data. Falling back to sitemap parsing.');
        const sitemapPath = path.resolve(cwd, 'siteMap.json');
        if (!fs.existsSync(sitemapPath)) {
            console.error('No test data found and siteMap.json is missing. Aborting.');
            process.exit(1);
        }
        const sitemapRaw = fs.readFileSync(sitemapPath, 'utf-8');
        let urls = [];
        try {
            const parsed = JSON.parse(sitemapRaw);
            // Also support sitemap with 'links' array (shape: { links: [{ url, title }, ...] })
            if (Array.isArray(parsed.links) && !(Array.isArray(parsed) && parsed.length > 0)) {
                urls = parsed.links.map((l) => l === null || l === void 0 ? void 0 : l.url).filter((u) => typeof u === 'string');
            }
            // Support various sitemap shapes
            if (Array.isArray(parsed)) {
                if (parsed.length > 0) {
                    const first = parsed[0];
                    if (typeof first === 'string') {
                        urls = parsed;
                    }
                    else if (typeof first === 'object' && first !== null) {
                        // If items are objects, try to extract 'url' property
                        if (parsed.every((e) => e === null || e === void 0 ? void 0 : e.url)) {
                            urls = parsed.map((e) => e.url).filter((u) => typeof u === 'string');
                        }
                        else {
                            urls = parsed.map((e) => e === null || e === void 0 ? void 0 : e.url).filter((u) => typeof u === 'string');
                        }
                    }
                }
            }
            else if (typeof parsed === 'object' && parsed !== null) {
                // Try common object shapes
                if (Array.isArray(parsed.urls)) {
                    urls = parsed.urls;
                }
                else if (Array.isArray(parsed.pages)) {
                    urls = parsed.pages.map((p) => p === null || p === void 0 ? void 0 : p.url).filter((u) => typeof u === 'string');
                }
                else if (typeof parsed.url === 'string') {
                    urls = [parsed.url];
                }
            }
            if (!urls.length) {
                console.warn('siteMap.json parsed but no URLs were found. Ensure it contains a list/array of URLs or objects with a url field.');
            }
        }
        catch {
            console.error('siteMap.json should be a JSON array of URLs or a JSON object with a list of URLs.');
            process.exit(1);
        }
        const extractor = new html_content_extractor_1.HtmlContentExtractor('https://firenotes.ru/');
        console.log(`[firenotes] URLs to parse: ${urls.length}`);
        for (const url of urls) {
            // Пропускаем URL, которые по шаблону не выглядят как страницы со статьями
            if (!isLikelyContentUrl(url)) {
                console.log(`[firenotes] Skipping URL by filename pattern (not content): ${url}`);
                continue;
            }
            console.log(`[firenotes] Fetching: ${url}`);
            try {
                const html = await (0, http_fetcher_1.fetchHtml)(url);
                if (!html || html.trim() === '') {
                    console.warn(`[firenotes] Skipping ${url} — empty HTML returned from fetchHtml`);
                    continue;
                }
                // If captcha page was served, skip this URL
                if ((0, captcha_detector_1.isCaptchaPage)(html)) {
                    console.warn(`[firenotes] Skipping ${url} — captcha/challenge detected in fetched HTML`);
                    continue;
                }
                console.log(`[firenotes] Received HTML for: ${url.length > 60 ? url.substring(0, 60) + '...' : url}`);
                const article = extractor.extract(url, html);
                if (!article) {
                    console.warn(`[firenotes] Skipping ${url} — extractor returned no article object`);
                    continue;
                }
                console.log(`[firenotes] Article parsed: ${url} -> "${(_b = (_a = article.title) === null || _a === void 0 ? void 0 : _a.slice(0, 60)) !== null && _b !== void 0 ? _b : ''}"`);
                // Push only if we have a URL and some content or title
                if (!article.url || !article.url.toString().trim()) {
                    console.warn(`[firenotes] Skipping ${url} — parsed article has empty URL`);
                    continue;
                }
                if (!article.content || article.content.trim().length === 0) {
                    console.warn(`[firenotes] Skipping ${url} — parsed article has empty content`);
                    // Optionally, you may want to keep pages that have a title and no content; currently we skip them.
                    continue;
                }
                if (!article.title || article.title.trim().length === 0) {
                    console.warn(`[firenotes] Note: parsed article from ${url} has no title, but will be included because content exists`);
                }
                // double-check that content isn't captcha-protected content
                if ((0, captcha_detector_1.isCaptchaPage)(article.content)) {
                    console.warn(`[firenotes] Skipping ${url} — captcha-like content detected inside parsed content`);
                    continue;
                }
                // If we reached this point — include article
                articles.push(article);
            }
            catch (e) {
                console.warn(`[firenotes] Failed to fetch/parse ${url}:`, e.message || e);
            }
        }
        console.log(`Parsed ${articles.length} article(s) from sitemap.`);
    }
    // 2) Export to JSON for Drupal import
    const outputPath = path.resolve(cwd, 'export', 'drupal_articles.json');
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true }).catch(() => { });
    await (0, json_exporter_1.writeJsonExport)(articles, outputPath);
    console.log(`Export written to ${outputPath}`);
}
main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
