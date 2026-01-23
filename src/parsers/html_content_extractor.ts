import { Article, Metatags, Image } from "../models";
import * as cheerio from "cheerio";
import { URL } from "url";

export class HtmlContentExtractor {
  private baseUrl: string;
  constructor(baseUrl: string) {
    this.baseUrl = baseUrl || '';
  }

  public extract(url: string, html: string): Article {
    const $ = cheerio.load(html);

    // Title
    let title = $('h1').first().text().trim();
    if (!title) {
      const og = $('meta[property="og:title"]').attr('content');
      title = (og || '').trim();
    }
    if (!title) {
      title = $('title').first().text().trim();
    }

    // Content
    let content = '';
    let contentEl = $('article').first();
    const fallbacks = ['#content', '.post-content', '.entry-content', 'div[id^="content"]', 'div[class*="content"]'];
    if (!contentEl || contentEl.length === 0) {
      for (const sel of fallbacks) {
        const el = $(sel).first();
        if (el && el.length) {
          contentEl = el;
          break;
        }
      }
    }
    if (contentEl && contentEl.length) {
      content = contentEl.html() || '';
    }

    // Date published
    let date_published = '';
    const timeDatetime = $('time[datetime]').attr('datetime');
    if (timeDatetime) date_published = timeDatetime;
    if (!date_published) {
      const metaDate = $('meta[property="article:published_time"]').attr('content');
      if (metaDate) date_published = metaDate;
    }

    // Author
    let author = '';
    const metaAuthor = $('meta[name="author"]').attr('content');
    if (metaAuthor) author = metaAuthor;
    if (!author) {
      author = $('[rel="author"]').first().text().trim();
    }

    // Metatags — robust extraction (case / attribute tolerant)
    let description = '';
    let keywords = '';

    $('meta').each((_, el) => {
      const nameAttr = ($(el).attr('name') || '').toLowerCase();
      const propAttr = ($(el).attr('property') || '').toLowerCase();
      const itemprop = ($(el).attr('itemprop') || '').toLowerCase();
      const contentAttr = ($(el).attr('content') || '').trim();
      if (!contentAttr) return;

      // description candidates
      if (!description) {
        if (
          nameAttr === 'description' ||
          propAttr === 'og:description' ||
          nameAttr === 'twitter:description' ||
          itemprop === 'description' ||
          propAttr === 'article:description'
        ) {
          description = contentAttr;
        }
      }

      // keywords candidates
      if (!keywords) {
        if (
          nameAttr === 'keywords' ||
          propAttr === 'article:keywords' ||
          nameAttr === 'article:keywords'
        ) {
          keywords = contentAttr;
        }
      }
    });

    const metatags: Metatags = {};
    if (description && description.length) metatags.description = description;
    if (keywords && keywords.length) metatags.keywords = keywords;

    // Categories (best-effort via breadcrumbs/nav or keywords)
    let categories: string[] = [];
    const crumbs = $('nav, .breadcrumb, .breadcrumbs').find('a');
    if (crumbs && crumbs.length) {
      crumbs.each((i, el) => {
        const text = $(el).text().trim();
        if (text) categories.push(text);
      });
    }
    if (categories.length === 0) {
      // Fallback to keywords split by comma
      const kw = metatags.keywords || '';
      if (kw) {
        categories = kw.split(',').map(s => s.trim()).filter(Boolean);
      }
    }

    // Images
    const images: Image[] = [];
    const contentRoot = contentEl && contentEl.length ? contentEl : $('body');
    contentRoot.find('img').each((idx, img) => {
      let src = $(img).attr('src') || '';
      if (!src) return;
      // Resolve relative URLs
      try {
        const resolved = new URL(src, this.baseUrl).toString();
        src = resolved;
      } catch {
        // keep as-is if URL resolution fails
      }
      const alt = $(img).attr('alt') || '';
      images.push({ src, alt });
    });

    // Fallbacks
    const articleURL = url || this.baseUrl;
    return {
      url: articleURL,
      title: title || '',
      categories: categories,
      metatags: Object.keys(metatags).length ? metatags : undefined,
      content: content || '',
      date_published: date_published,
      author: author || undefined,
      images: images.length ? images : undefined
    };
  }
}