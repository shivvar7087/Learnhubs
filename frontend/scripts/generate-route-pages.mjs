import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { courses } from '../src/data/catalog.js'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(scriptDirectory, '..', 'dist')
const indexPath = path.join(distDirectory, 'index.html')
const indexHtml = await readFile(indexPath, 'utf8')

const routes = [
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
  ...courses.map((course) => `/courses/${course.id}`),
]

const publicPageMetadata = new Map([
  ['/courses', {
    title: 'B.Tech Courses and Study Resources | LearnHubs',
    description: 'Explore semester-wise B.Tech courses, engineering lessons and study resources on LearnHubs.',
  }],
  ['/quantum', {
    title: 'Quantum Mechanics Notes and Resources | LearnHubs',
    description: 'Study quantum mechanics with notes, important questions and practice resources for engineering students.',
  }],
  ['/materials', {
    title: 'Engineering Notes and Study Materials | LearnHubs',
    description: 'Browse engineering notes and study materials for B.Tech courses on LearnHubs.',
  }],
  ['/papers', {
    title: 'AKTU Previous Year Question Papers | LearnHubs',
    description: 'Find AKTU and B.Tech question papers for exam preparation on LearnHubs.',
  }],
  ...courses.map((course) => [`/courses/${course.id}`, {
    title: `${course.name} Course and Study Notes | LearnHubs`,
    description: course.description,
  }]),
])

const privatePageTitles = new Map([
  ['/login', 'Log In | LearnHubs'],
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

function htmlForRoute(route) {
  const canonical = `https://www.learnhubs.in${route}`
  const page = publicPageMetadata.get(route)
  const isPrivate = privatePageTitles.has(route)
  const title = page?.title ?? privatePageTitles.get(route) ?? 'LearnHubs | B.Tech Study Resources'
  const description = page?.description ?? 'LearnHubs student account page.'
  const robots = isPrivate ? 'noindex, follow' : 'index, follow'

  let html = indexHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttribute(title)}</title>`)
  html = replaceMeta(html, 'name', 'description', description)
  html = replaceMeta(html, 'name', 'robots', robots)
  html = replaceMeta(html, 'property', 'og:title', title)
  html = replaceMeta(html, 'property', 'og:description', description)
  html = replaceMeta(html, 'property', 'og:url', canonical)
  const canonicalTag = `<link rel="canonical" href="${canonical}" />`
  const canonicalPattern = /<link\s+rel=["']canonical["'][^>]*>/i
  html = canonicalPattern.test(html)
    ? html.replace(canonicalPattern, canonicalTag)
    : html.replace('</head>', `  ${canonicalTag}\n</head>`)
  return html
}

for (const route of routes) {
  const routeDirectory = path.join(distDirectory, ...route.split('/').filter(Boolean))
  await mkdir(routeDirectory, { recursive: true })
  await writeFile(path.join(routeDirectory, 'index.html'), htmlForRoute(route))
}

await cp(indexPath, path.join(distDirectory, '404.html'))
