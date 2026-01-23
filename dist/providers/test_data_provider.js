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
exports.TestDataProvider = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const axios_1 = __importDefault(require("axios"));
const html_content_extractor_1 = require("../parsers/html_content_extractor");
const http_fetcher_1 = require("../http_fetcher");
class TestDataProvider {
    constructor(filePaths) {
        this.files = filePaths;
    }
    async fetchArticles() {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s;
        const articles = [];
        for (const f of this.files) {
            const full = path.resolve(f);
            const raw = fs.readFileSync(full, 'utf-8');
            let data;
            try {
                data = JSON.parse(raw);
            }
            catch {
                // If the file is not JSON, skip it
                continue;
            }
            // Normalize to Article shape; support both minimal and full payloads with flexible field names
            const keywordsRaw = (_b = (_a = data.Keywords) !== null && _a !== void 0 ? _a : data.keywords) !== null && _b !== void 0 ? _b : '';
            const categories = Array.isArray(data.categories) ? data.categories
                : (typeof keywordsRaw === 'string' ? keywordsRaw.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : []);
            const metatags = {
                description: (_d = (_c = data.Description) !== null && _c !== void 0 ? _c : data.description) !== null && _d !== void 0 ? _d : '',
                keywords: keywordsRaw
            };
            const article = {
                url: (_g = (_f = (_e = data.url) !== null && _e !== void 0 ? _e : data.URL) !== null && _f !== void 0 ? _f : data.Url) !== null && _g !== void 0 ? _g : '',
                title: (_j = (_h = data.title) !== null && _h !== void 0 ? _h : data.Title) !== null && _j !== void 0 ? _j : '',
                categories: Array.isArray(categories) ? categories : [],
                metatags: metatags,
                content: (_k = data.content) !== null && _k !== void 0 ? _k : '',
                date_published: (_m = (_l = data.date_published) !== null && _l !== void 0 ? _l : data.Date) !== null && _m !== void 0 ? _m : '',
                author: (_p = (_o = data.author) !== null && _o !== void 0 ? _o : data.Author) !== null && _p !== void 0 ? _p : '',
                images: Array.isArray(data.images) ? data.images.map((im) => ({ src: im.src, alt: im.alt })) : []
            };
            // If content is missing, try to fetch and parse the page to fill content (and possibly other fields)
            if (!article.content && article.url && /^https?:\/\//i.test(article.url)) {
                try {
                    const resp = await axios_1.default.get(article.url, { headers: { 'User-Agent': 'Firenotes-Drupal-Parser/1.1' }, responseType: 'arraybuffer' });
                    const buf = Buffer.from(resp.data);
                    const contentTypeHeader = (resp.headers && resp.headers['content-type']) ? String(resp.headers['content-type']) : undefined;
                    const html = (0, http_fetcher_1.decodeHtmlFromBuffer)(buf, contentTypeHeader !== null && contentTypeHeader !== void 0 ? contentTypeHeader : null);
                    const extractor = new html_content_extractor_1.HtmlContentExtractor(article.url);
                    const extracted = extractor.extract(article.url, html);
                    // Prefer existing values; fill missing with extracted data
                    if (!article.title && extracted.title)
                        article.title = extracted.title;
                    if (!article.content && extracted.content)
                        article.content = extracted.content;
                    if (!article.images || article.images.length === 0)
                        article.images = (_q = extracted.images) !== null && _q !== void 0 ? _q : [];
                    if ((!article.categories || article.categories.length === 0) && extracted.categories)
                        article.categories = extracted.categories;
                    // Merge metatags similarly to earlier change: fill missing fields
                    if (!article.metatags)
                        article.metatags = {};
                    if ((!article.metatags.description || article.metatags.description.trim() === '') && ((_r = extracted.metatags) === null || _r === void 0 ? void 0 : _r.description)) {
                        article.metatags.description = extracted.metatags.description;
                    }
                    if ((!article.metatags.keywords || article.metatags.keywords.trim() === '') && ((_s = extracted.metatags) === null || _s === void 0 ? void 0 : _s.keywords)) {
                        article.metatags.keywords = extracted.metatags.keywords;
                    }
                }
                catch (e) {
                    // Ignore parsing errors while attempting to fetch content
                }
            }
            articles.push(article);
        }
        return articles;
    }
}
exports.TestDataProvider = TestDataProvider;
