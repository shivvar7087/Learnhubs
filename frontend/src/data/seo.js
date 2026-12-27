import { courses, courseUnits } from './catalog.js'

export const siteUrl = 'https://www.learnhubs.in'

export const publicRoutes = [
  '/',
  '/courses',
  ...courses.map(course => `/courses/${course.id}`),
  '/quantum',
  '/materials',
  '/papers',
]

const pages = {
  '/': {
    title: 'LearnHubs | B.Tech Courses, AKTU Notes & Question Papers',
    description: 'Find semester-wise B.Tech courses, engineering notes and AKTU question papers on LearnHubs. Explore subjects and prepare for your exams.',
    heading: 'B.Tech Courses, AKTU Notes & Question Papers',
    introduction: 'Explore semester-wise engineering subjects, study materials and exam resources for B.Tech students.',
    type: 'home',
  },
  '/courses': {
    title: 'B.Tech Courses by Semester | LearnHubs',
    description: 'Explore B.Tech engineering courses by subject and semester, with course details and study resources on LearnHubs.',
    heading: 'Explore B.Tech Courses by Semester',
    introduction: 'Browse the LearnHubs course catalog by subject and semester. Each course page includes its course code and study information.',
    type: 'courses',
  },
  '/quantum': {
    title: 'Engineering Study Pages and Resources | LearnHubs',
    description: 'Browse engineering subject pages, study notes, important questions and practice papers on LearnHubs.',
    heading: 'Engineering Study Pages',
    introduction: 'Browse notes, important questions and practice papers across the subjects listed in the LearnHubs course catalog.',
  },
  '/materials': {
    title: 'B.Tech Study Materials and Engineering Notes | LearnHubs',
    description: 'Browse B.Tech engineering notes and study materials by subject, course code and semester on LearnHubs.',
    heading: 'B.Tech Study Materials and Engineering Notes',
    introduction: 'Find study materials for subjects in the LearnHubs course catalog. Browse resources by subject and course code.',
  },
  '/papers': {
    title: 'AKTU Previous Year Papers for B.Tech | LearnHubs',
    description: 'Browse AKTU and B.Tech question papers by subject and semester to support your exam preparation on LearnHubs.',
    heading: 'AKTU Previous Year Papers for B.Tech',
    introduction: 'Explore question papers in the LearnHubs resource library and browse the catalog for the matching subject and semester.',
  },
}

const privatePages = {
  '/login': ['Log In | LearnHubs', 'Log in to your LearnHubs student account.'],
  '/admin/login': ['Admin Log In | LearnHubs', 'Administrator sign-in for LearnHubs.'],
  '/signup': ['Create an Account | LearnHubs', 'Create a LearnHubs student account.'],
  '/forgot-password': ['Reset Password | LearnHubs', 'Reset your LearnHubs account password.'],
  '/dashboard': ['Student Dashboard | LearnHubs', 'Your private LearnHubs student dashboard.'],
  '/profile': ['Your Profile | LearnHubs', 'Your private LearnHubs student profile.'],
  '/admin': ['Administration | LearnHubs', 'Private LearnHubs administration page.'],
}

function trimDescription(value, maxLength = 160) {
  if (value.length <= maxLength) return value
  return `${value.slice(0, maxLength - 1).trimEnd()}…`
}

function organizationSchema() {
  return {
    '@type': 'Organization',
    name: 'LearnHubs',
    url: `${siteUrl}/`,
    logo: `${siteUrl}/favicon.svg`,
  }
}

export function getPageSEO(pathname) {
  const route = pathname === '/' ? '/' : pathname.replace(/\/+$/, '')
  const course = courses.find(item => route === `/courses/${item.id}`)

  if (course) return getCourseSEO(course)

  const page = pages[route]
  const privatePage = privatePages[route]
  if (privatePage) {
    return {
      title: privatePage[0],
      description: privatePage[1],
      robots: 'noindex, follow',
      canonical: `${siteUrl}${route}`,
    }
  }
  if (!page) {
    return {
      title: 'Page not found | LearnHubs',
      description: 'This LearnHubs page is unavailable.',
      robots: 'noindex, follow',
      canonical: `${siteUrl}${route}`,
    }
  }

  const schema = route === '/'
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            name: 'LearnHubs',
            url: `${siteUrl}/`,
          },
          organizationSchema(),
        ],
      }
    : {
        '@context': 'https://schema.org',
        '@type': route === '/courses' ? 'CollectionPage' : 'WebPage',
        name: page.heading,
        description: page.description,
        url: `${siteUrl}${route}`,
        ...(route === '/courses' ? {
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: courses.map((course, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: course.name,
              url: `${siteUrl}/courses/${course.id}`,
            })),
          },
        } : {}),
      }

  return { ...page, schema }
}

export function getCourseSEO(course) {
  const description = `${course.name} (${course.code}), Semester ${course.semester}: ${course.description}`
  const units = courseUnits[course.id] || []
  return {
    title: `${course.name} (${course.code}) | B.Tech Semester ${course.semester} | LearnHubs`,
    description: trimDescription(description),
    heading: course.name,
    introduction: course.description,
    course,
    units,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: course.name,
      description: course.description,
      courseCode: course.code,
      educationalLevel: 'Undergraduate',
      provider: organizationSchema(),
      ...(units.length ? { teaches: units } : {}),
    },
  }
}

export function staticPageContent(pathname) {
  const page = getPageSEO(pathname)
  const links = courses.map(course => (
    `<li><a href="/courses/${course.id}">${escapeHTML(course.name)} (${escapeHTML(course.code)}) — Semester ${course.semester}</a></li>`
  )).join('')

  if (page.course) {
    const units = page.units.map(unit => `<li>${escapeHTML(unit)}</li>`).join('')
    return `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/courses">Courses</a></nav><article><p>B.Tech · Semester ${page.course.semester} · Course code ${escapeHTML(page.course.code)}</p><h1>${escapeHTML(page.course.name)}</h1><p>${escapeHTML(page.introduction)}</p>${units ? `<h2>${escapeHTML(page.course.name)} topics</h2><ul>${units}</ul>` : ''}<p><a href="/courses">Browse all B.Tech courses</a></p></article></main>`
  }

  if (pathname === '/') {
    return `<main class="seo-prerender"><h1>${escapeHTML(page.heading)}</h1><p>${escapeHTML(page.introduction)}</p><p>Find course details, engineering notes and AKTU question papers for the subjects in our catalog.</p><p><a href="/courses">Explore B.Tech courses</a> · <a href="/materials">Study materials</a> · <a href="/papers">AKTU question papers</a></p><h2>Popular B.Tech subjects</h2><ul>${courses.filter(course => course.popular).map(course => `<li><a href="/courses/${course.id}">${escapeHTML(course.name)} (${escapeHTML(course.code)}), Semester ${course.semester}</a></li>`).join('')}</ul></main>`
  }

  if (pathname === '/courses') {
    return `<main class="seo-prerender"><h1>${escapeHTML(page.heading)}</h1><p>${escapeHTML(page.introduction)}</p><ul>${links}</ul></main>`
  }

  return `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${escapeHTML(page.heading)}</nav><h1>${escapeHTML(page.heading)}</h1><p>${escapeHTML(page.introduction)}</p><p><a href="/courses">Browse B.Tech courses</a></p></main>`
}

function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
