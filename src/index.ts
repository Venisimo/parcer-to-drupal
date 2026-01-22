import { Article } from './models';
import { HtmlContentExtractor } from './parsers/html_content_extractor';
import { isCaptchaPage } from './utils/captcha_detector';
import { fetchHtml } from './http_fetcher';
import { TestDataProvider } from './providers/test_data_provider';
import { writeJsonExport } from './export/json_exporter';
import * as fs from 'fs';
import * as path from 'path';

// Simple orchestrator to produce a Drupal-ready JSON export
async function main() {
  // 1) Prepare sources
  const cwd = process.cwd();
  console.log(`[firenotes] Working dir: ${cwd}`);
  console.log('[firenotes] Starting export pipeline...');
  const testFiles = [
    path.resolve(cwd, 'test', 'page1.json'),
    path.resolve(cwd, 'test', 'page2.json'),
    path.resolve(cwd, 'test', 'page3.json'),
  ];
  let articles: Article[] = [];

  // If test data exists and is populated (has url & title), load them directly
  const testDataExists = testFiles.every(p => fs.existsSync(p));
  const testDataPopulated = testFiles.every(p => {
    try {
      const raw = fs.readFileSync(p, 'utf-8');
      const d = JSON.parse(raw);
      const ok = d && (d.url ?? '').toString().trim().length > 0 && (d.title ?? '').toString().trim().length > 0;
      return !!ok;
    } catch {
      return false;
    }
  });
  if (testDataExists && testDataPopulated) {
    const testProvider = new TestDataProvider(testFiles);
    articles = await testProvider.fetchArticles();
    console.log(`Loaded ${articles.length} article(s) from test data.`);
  } else {
    // Otherwise, try to load sitemap and parse live pages
    console.log('[firenotes] No valid test data. Falling back to sitemap parsing.');
    const sitemapPath = path.resolve(cwd, 'siteMap.json');
    if (!fs.existsSync(sitemapPath)) {
      console.error('No test data found and siteMap.json is missing. Aborting.');
      process.exit(1);
    }
    const sitemapRaw = fs.readFileSync(sitemapPath, 'utf-8');
    let urls: string[] = [];
    try {
      const parsed = JSON.parse(sitemapRaw);
      // Also support sitemap with 'links' array (shape: { links: [{ url, title }, ...] })
      if (Array.isArray((parsed as any).links) && !(Array.isArray(parsed) && (parsed as any).length > 0)) {
        urls = (parsed as any).links.map((l: any) => l?.url).filter((u: any) => typeof u === 'string');
      }
      // Support various sitemap shapes
      if (Array.isArray(parsed)) {
        if (parsed.length > 0) {
          const first = parsed[0];
          if (typeof first === 'string') {
            urls = parsed as string[];
          } else if (typeof first === 'object' && first !== null) {
            // If items are objects, try to extract 'url' property
            if ((parsed as any).every((e: any) => e?.url)) {
              urls = (parsed as any).map((e: any) => e.url).filter((u: any) => typeof u === 'string');
            } else {
              urls = (parsed as any).map((e: any) => e?.url).filter((u: any) => typeof u === 'string');
            }
          }
        }
      } else if (typeof parsed === 'object' && parsed !== null) {
        // Try common object shapes
        if (Array.isArray((parsed as any).urls)) {
          urls = (parsed as any).urls;
        } else if (Array.isArray((parsed as any).pages)) {
          urls = (parsed as any).pages.map((p: any) => p?.url).filter((u: any) => typeof u === 'string');
        } else if (typeof (parsed as any).url === 'string') {
          urls = [(parsed as any).url];
        }
      }
      if (!urls.length) {
        console.warn('siteMap.json parsed but no URLs were found. Ensure it contains a list/array of URLs or objects with a url field.');
      }
    } catch {
      console.error('siteMap.json should be a JSON array of URLs or a JSON object with a list of URLs.');
      process.exit(1);
    }
    const extractor = new HtmlContentExtractor('https://firenotes.ru/');
    console.log(`[firenotes] URLs to parse: ${urls.length}`);
    for (const url of urls) {
      console.log(`[firenotes] Fetching: ${url}`);
      try {
        const html = await fetchHtml(url);
        if (!html || html.trim() === '') {
          console.warn(`Skipped ${url} due to empty HTML from fetch`);
          continue;
        }
        // If captcha page was served, skip this URL
        if (isCaptchaPage(html)) {
          console.warn(`Captcha detected for URL, skipping: ${url}`);
          continue;
        }
        console.log(`[firenotes] Received HTML for: ${url.length > 60 ? url.substring(0, 60) + '...' : url}`);
        if (!html || html.trim() === '') {
          console.warn(`Skipped ${url} due to empty HTML from fetch`);
          continue;
        }
        const article = extractor.extract(url, html);
        console.log(`[firenotes] Article parsed: ${url} -> "${article.title?.slice(0,60) ?? ''}"`);
        // Push only if we have a URL and some content or title
        if (article && article.url && article.content && article.content.trim().length > 0) {
          // double-check that content isn't captcha-protected content
          if (isCaptchaPage(article.content)) {
            console.warn(`Captcha-like content detected after parsing; skipping: ${url}`);
            continue;
          }
          articles.push(article);
        }
      } catch (e) {
        console.warn(`Failed to fetch/parse ${url}:`, (e as any).message);
      }
    }
    console.log(`Parsed ${articles.length} article(s) from sitemap.`);
  }

  // 2) Export to JSON for Drupal import
  const outputPath = path.resolve(cwd, 'export', 'drupal_articles.json');
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true }).catch(() => {});
  await writeJsonExport(articles, outputPath);
  console.log(`Export written to ${outputPath}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
