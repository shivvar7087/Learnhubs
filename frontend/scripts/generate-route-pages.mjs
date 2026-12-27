import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPageSEO, publicRoutes, siteUrl, staticPageContent } from '../src/data/seo.js'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(scriptDirectory, '..', 'dist')
const indexPath = path.join(distDirectory, 'index.html')
const indexHtml = await readFile(indexPath, 'utf8')

const privateRoutes = [
  '/admin/login',
  '/login',
  '/signup',
  '/forgot-password',
  '/dashboard',
  '/courses',
  '/quantum',
  '/materials',
  '/papers',
  '/profile',
  '/admin',
]

const privatePageTitles = new Map([
  ['/login', 'Log In | LearnHubs'],
  ['/admin/login', 'Admin Log In | LearnHubs'],
  ['/signup', 'Create an Account | LearnHubs'],
  ['/forgot-password', 'Reset Password | LearnHubs'],
  ['/dashboard', 'Student Dashboard | LearnHubs'],
  ['/profile', 'Your Profile | LearnHubs'],
  ['/admin', 'Administration | LearnHubs'],
])

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
}

function replaceMeta(html, attribute, key, content) {
  const escapedContent = escapeAttribute(content)
  const tagPattern = new RegExp('<meta\\s+' + attribute + '=["\']' + key + '["\'][^>]*>', 'i')
  const tag = `<meta ${attribute}="${key}" content="${escapedContent}" />`
  return tagPattern.test(html) ? html.replace(tagPattern, tag) : html.replace('</head>', `  ${tag}\n</head>`)
}

function replaceCanonical(html, canonical) {
  const canonicalTag = `<link rel="canonical" href="${escapeAttribute(canonical)}" />`
  const canonicalPattern = /<link\s+rel=["']canonical["'][^>]*>/i
  return canonicalPattern.test(html)
    ? html.replace(canonicalPattern, canonicalTag)
    : html.replace('</head>', `  ${canonicalTag}\n</head>`)
}

function htmlForRoute(route) {
  const page = getPageSEO(route)
  const isPrivate = privatePageTitles.has(route)
  const title = isPrivate ? privatePageTitles.get(route) : page.title
  const description = page.description
  const robots = isPrivate ? 'noindex, follow' : 'index, follow'
  const canonical = page.canonical || `${siteUrl}${route === '/' ? '/' : route}`

  let html = indexHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttribute(title)}</title>`)
  html = replaceMeta(html, 'name', 'description', description)
  html = replaceMeta(html, 'name', 'robots', robots)
  html = replaceMeta(html, 'property', 'og:title', title)
  html = replaceMeta(html, 'property', 'og:description', description)
  html = replaceMeta(html, 'property', 'og:type', page.course ? 'article' : 'website')
  html = replaceMeta(html, 'property', 'og:site_name', 'LearnHubs')
  html = replaceMeta(html, 'property', 'og:url', canonical)
  html = replaceMeta(html, 'name', 'twitter:card', 'summary')
  html = replaceMeta(html, 'name', 'twitter:title', title)
  html = replaceMeta(html, 'name', 'twitter:description', description)
  html = replaceCanonical(html, canonical)
  const schema = isPrivate ? null : page.schema
  const jsonLd = schema
    ? `<script id="seo-json-ld" type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`
    : ''
  html = html.replace(/<script\s+id=["']seo-json-ld["'][\s\S]*?<\/script>/i, jsonLd)
  const prerender = isPrivate ? '' : staticPageContent(route)
  html = html.replace('<div id="root"></div>', `<div id="root">${prerender}<div id="app"></div></div>`)
  return html
}

for (const route of [...publicRoutes, ...privateRoutes]) {
  const routeDirectory = path.join(distDirectory, ...route.split('/').filter(Boolean))
  await mkdir(routeDirectory, { recursive: true })
  await writeFile(path.join(routeDirectory, 'index.html'), htmlForRoute(route))
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...publicRoutes.map(route => `  <url><loc>${siteUrl}${route === '/' ? '/' : route}</loc></url>`),
  '</urlset>',
  '',
].join('\n')
await writeFile(path.join(distDirectory, 'sitemap.xml'), sitemap)

await cp(indexPath, path.join(distDirectory, '404.html'))
