import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useContent } from '../context/ContentContext'
import { getCourseSEO, getPageSEO, siteUrl } from '../data/seo'

function setMeta(attribute, key, value) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.append(element)
  }
  element.setAttribute('content', value)
}

export default function PageSEO() {
  const { pathname } = useLocation()
  const { courses } = useContent()

  useEffect(() => {
    const course = courses.find(item => pathname === `/courses/${item.id}`)
    const page = course ? getCourseSEO(course) : getPageSEO(pathname)
    const route = pathname === '/' ? '/' : pathname.replace(/\/+$/, '')
    const canonical = page.canonical || `${siteUrl}${route}`

    document.title = page.title
    setMeta('name', 'description', page.description)
    setMeta('name', 'robots', page.robots || 'index, follow')
    setMeta('property', 'og:type', page.course ? 'article' : 'website')
    setMeta('property', 'og:site_name', 'LearnHubs')
    setMeta('property', 'og:title', page.title)
    setMeta('property', 'og:description', page.description)
    setMeta('property', 'og:url', canonical)
    setMeta('name', 'twitter:card', 'summary')
    setMeta('name', 'twitter:title', page.title)
    setMeta('name', 'twitter:description', page.description)

    let canonicalLink = document.head.querySelector('link[rel="canonical"]')
    if (!canonicalLink) {
      canonicalLink = document.createElement('link')
      canonicalLink.rel = 'canonical'
      document.head.append(canonicalLink)
    }
    canonicalLink.href = canonical

    let structuredData = document.head.querySelector('script[data-seo-json-ld]')
    if (page.schema) {
      if (!structuredData) {
        structuredData = document.createElement('script')
        structuredData.type = 'application/ld+json'
        structuredData.dataset.seoJsonLd = ''
        document.head.append(structuredData)
      }
      structuredData.textContent = JSON.stringify(page.schema).replace(/</g, '\\u003c')
    } else {
      structuredData?.remove()
    }
  }, [pathname, courses])

  return null
}
