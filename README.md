# Firenotes to Drupal JSON Export (Drupal 10)

This repository contains a small Node.js/TypeScript utility to parse content from firenotes.ru and export a Drupal-friendly JSON payload for migration into Drupal 10.x using Migrate.

What it does
- Reads test data from test/page1.json, test/page2.json, test/page3.json if present and converts them into a Drupal-ready Article model.
- If test data is not present, reads a site map from siteMap.json in the project root, fetches pages, and extracts fields such as: url, title, categories, metatags, content (HTML), date_published, author, images.
- Writes a single export file at export/drupal_articles.json containing an array of Article objects with fields tailored for Drupal import.

Project structure (high level)
- package.json: dependencies and build/run scripts
- tsconfig.json: TypeScript configuration
- src/: source code (parsers, providers, models, exporter)
- test/: test input data (page1.json, page2.json, page3.json)
- siteMap.json: optional sitemap with URLs (used when tests are not provided)
- export/: generated export directory (drupal_articles.json)

How to run
- Prerequisites: Node.js (18+), npm or pnpm
- Install: npm i
- Build: npm run build
- Run: npm start
- Optional: npm run export-test (uses test data if present)

Notes
- The code aims to be SOLID: separation of concerns (data sources, parsing, export) to ease maintenance and future extension.
- The current HTML parser uses a best-effort approach suitable for many blog-like sites; you may need to tweak selectors for firenotes.ru if the DOM changes.

Next steps
- Add Drupal 10 migration YAML templates (article.yml, category taxonomy mapping) to complete end-to-end.
- Validate the generated export with a test Drupal 10 environment using Migrate Plus and Migrate Tools.
