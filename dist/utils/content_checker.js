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
exports.isContentRichHtml = isContentRichHtml;
exports.isContentRich = isContentRich;
const cheerio = __importStar(require("cheerio"));
/**
 * Оценивает, содержит ли фрагмент HTML "полноценный" текстовый контент.
 * Эвристика:
 * - Считаем текст (cheerio .text()), количество слов/символов.
 * - Количество абзацев с > 20 символов.
 * - Количество "длинных" параграфов (> 200 chars).
 * - Доля ссылок (linkCount / wordCount) — если слишком большая, вероятно это индекс/TOC.
 *
 * Пороговые значения можно корректировать.
 */
function isContentRichHtml(html) {
    const $ = cheerio.load(html || '');
    // Основной текст внутри переданного фрагмента
    const text = $.root().text().replace(/\u00A0/g, ' ').trim();
    const charCount = text.length;
    const words = text.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    // Параграфы
    const paragraphs = $('p').toArray().map(p => $(p).text().trim()).filter(Boolean);
    const paragraphCount = paragraphs.filter(p => p.length > 20).length;
    const longParagraphs = paragraphs.filter(p => p.length >= 200).length;
    const longestParagraphLength = paragraphs.reduce((max, p) => Math.max(max, p.length), 0);
    // Ссылки
    const linkCount = $('a').length;
    // linkDensity: links per word (lower is better). Avoid division by zero.
    const linkDensity = wordCount ? linkCount / wordCount : (linkCount > 0 ? 1 : 0);
    // Heuristics thresholds (tunable)
    const MIN_CHAR_COUNT = 800; // достаточно длинный текст
    const MIN_WORD_COUNT = 150;
    const MIN_PARAGRAPH_COUNT = 3;
    const MIN_LONG_PARAGRAPHS = 1;
    const MAX_LINK_DENSITY = 0.5; // слишком много ссылок по сравнению с текстом -> вероятно оглавление/индекс
    const MIN_LONGEST_PARAGRAPH = 200;
    let rich = false;
    let reason = 'unknown';
    if (charCount >= MIN_CHAR_COUNT || wordCount >= MIN_WORD_COUNT) {
        rich = true;
        reason = 'long_text';
    }
    else if (paragraphCount >= MIN_PARAGRAPH_COUNT && wordCount >= 80) {
        rich = true;
        reason = 'multiple_paragraphs';
    }
    else if (longParagraphs >= MIN_LONG_PARAGRAPHS || longestParagraphLength >= MIN_LONGEST_PARAGRAPH) {
        rich = true;
        reason = 'long_paragraph_present';
    }
    else {
        // Not rich if link density too high or too few words/paragraphs
        if (linkDensity > MAX_LINK_DENSITY) {
            rich = false;
            reason = 'high_link_density';
        }
        else {
            rich = false;
            reason = 'too_short_or_few_paragraphs';
        }
    }
    return {
        rich,
        reason,
        stats: {
            charCount,
            wordCount,
            paragraphCount,
            longParagraphs,
            linkCount,
            linkDensity,
            longestParagraphLength
        }
    };
}
function isContentRich(html) {
    return isContentRichHtml(html).rich;
}
