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

for (const route of routes) {
  const routeDirectory = path.join(distDirectory, ...route.split('/').filter(Boolean))
  await mkdir(routeDirectory, { recursive: true })
  await writeFile(path.join(routeDirectory, 'index.html'), indexHtml)
}

await cp(indexPath, path.join(distDirectory, '404.html'))
