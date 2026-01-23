import { Article } from "../models";
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { HtmlContentExtractor } from '../parsers/html_content_extractor';
import { decodeHtmlFromBuffer } from '../http_fetcher';

export class TestDataProvider {
  private files: string[];
  constructor(filePaths: string[]) {
    this.files = filePaths;
  }

  async fetchArticles(): Promise<Article[]> {
    const articles: Article[] = [];
    for (const f of this.files) {
      const full = path.resolve(f);
      const raw = fs.readFileSync(full, 'utf-8');
      let data: any;
      try {
        data = JSON.parse(raw);
      } catch {
        // If the file is not JSON, skip it
        continue;
      }
      // Normalize to Article shape; support both minimal and full payloads with flexible field names
      const keywordsRaw = data.Keywords ?? data.keywords ?? '';
      const categories = Array.isArray(data.categories) ? data.categories
        : (typeof keywordsRaw === 'string' ? keywordsRaw.split(/[;,]/).map((s: string) => s.trim()).filter(Boolean) : []);
      const metatags = {
        description: data.Description ?? data.description ?? '',
        keywords: keywordsRaw
      } as any;
      const article: Article = {
        url: data.url ?? data.URL ?? data.Url ?? '',
        title: data.title ?? data.Title ?? '',
        categories: Array.isArray(categories) ? categories : [],
        metatags: metatags,
        content: data.content ?? '',
        date_published: data.date_published ?? data.Date ?? '',
        author: data.author ?? data.Author ?? '',
        images: Array.isArray(data.images) ? data.images.map((im: any) => ({ src: im.src, alt: im.alt })) : []
      };

      // If content is missing, try to fetch and parse the page to fill content (and possibly other fields)
      if (!article.content && article.url && /^https?:\/\//i.test(article.url)) {
        try {
          const resp = await axios.get(article.url, { headers: { 'User-Agent': 'Firenotes-Drupal-Parser/1.1' }, responseType: 'arraybuffer' });
          const buf = Buffer.from(resp.data);
          const contentTypeHeader = (resp.headers && resp.headers['content-type']) ? String(resp.headers['content-type']) : undefined;
          const html = decodeHtmlFromBuffer(buf, contentTypeHeader ?? null);

          const extractor = new HtmlContentExtractor(article.url);
          const extracted = extractor.extract(article.url, html);
          // Prefer existing values; fill missing with extracted data
          if (!article.title && extracted.title) article.title = extracted.title;
          if (!article.content && extracted.content) article.content = extracted.content;
          if (!article.images || article.images.length === 0) article.images = extracted.images ?? [];
          if ((!article.categories || article.categories.length === 0) && extracted.categories) article.categories = extracted.categories;
          // Merge metatags similarly to earlier change: fill missing fields
          if (!article.metatags) article.metatags = {};
          if ((!article.metatags.description || article.metatags.description.trim() === '') && extracted.metatags?.description) {
            article.metatags.description = extracted.metatags.description;
          }
          if ((!article.metatags.keywords || article.metatags.keywords.trim() === '') && extracted.metatags?.keywords) {
            article.metatags.keywords = extracted.metatags.keywords;
          }
        } catch (e) {
          // Ignore parsing errors while attempting to fetch content
        }
      }
      articles.push(article);
    }
    return articles;
  }
}