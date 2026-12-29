import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { createSecretSequenceHandler } from '../../lib/secretSequence'
import SiteHeader from './SiteHeader'
import SiteFooter from './SiteFooter'

const SITE_URL = 'https://yapvibes.com'

const routeMeta = {
  '/': {
    title: 'Jason Yap | Portfolio',
    description:
      'UCF Cybersecurity & Privacy M.S. student and Computer Science graduate building secure, practical software.',
  },
  '/projects': {
    title: 'Projects | Jason Yap',
    description:
      "Explore Jason Yap's software, AI, and game development projects with technical highlights and demos.",
  },
  '/certifications': {
    title: 'Certifications | Jason Yap',
    description: "Jason Yap’s professional certifications and current studies, including Microsoft Azure Fundamentals (AZ-900).",
  },
  '/recipes': {
    title: 'Recipes | Jason Yap',
    description: 'A collection of recipes and food projects curated by Jason Yap.',
  },
}

function setMeta(selector, attribute, value) {
  const element = document.querySelector(selector)
  if (element) {
    element.setAttribute(attribute, value)
  }
}

export default function MainLayout() {
  const location = useLocation()

  useEffect(() => {
    const routes = { home: '/', projects: '/projects', certs: '/certifications', wpm: '/wpm' }
    const handlers = Object.entries(routes).map(([sequence, path]) =>
      createSecretSequenceHandler({
        sequence,
        onMatch: () => window.location.assign(path),
      })
    )
    handlers.forEach(handler => document.addEventListener('keydown', handler))
    return () => handlers.forEach(handler => document.removeEventListener('keydown', handler))
  }, [])

  useEffect(() => {
    const section = document.getElementById(location.hash.slice(1))
    if (section) section.scrollIntoView()
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname, location.hash])

  useEffect(() => {
    const pathname = location.pathname
    const meta = routeMeta[pathname] || {
      title: 'Jason Yap | Portfolio',
      description: 'Software engineer portfolio by Jason Yap.',
    }
    const pageUrl = `${SITE_URL}${pathname}`

    document.title = meta.title

    setMeta('meta[name="description"]', 'content', meta.description)
    setMeta('link[rel="canonical"]', 'href', pageUrl)

    setMeta('meta[property="og:title"]', 'content', meta.title)
    setMeta('meta[property="og:description"]', 'content', meta.description)
    setMeta('meta[property="og:url"]', 'content', pageUrl)

    setMeta('meta[name="twitter:title"]', 'content', meta.title)
    setMeta('meta[name="twitter:description"]', 'content', meta.description)

    const existingLd = document.getElementById('person-website-jsonld')
    if (existingLd) existingLd.remove()

    const schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Person',
          name: 'Jason Yap',
          url: SITE_URL,
          image: `${SITE_URL}/assets/tempProfilePhoto-432.webp`,
          jobTitle: 'Cybersecurity & Privacy M.S. Student and Software Engineer',
          alumniOf: {
            '@type': 'CollegeOrUniversity',
            name: 'University of Central Florida',
          },
          knowsAbout: [
            'Cybersecurity',
            'Privacy',
            'Software Engineering',
            'Artificial Intelligence',
            'Backend Development',
            'Full-Stack Development',
            'Secure System Design',
          ],
        },
        {
          '@type': 'WebSite',
          name: 'Jason Yap Portfolio',
          url: SITE_URL,
        },
      ],
    }

    const script = document.createElement('script')
    script.id = 'person-website-jsonld'
    script.type = 'application/ld+json'
    script.text = JSON.stringify(schema)
    document.head.appendChild(script)

    return () => {
      const staleLd = document.getElementById('person-website-jsonld')
      if (staleLd) staleLd.remove()
    }
  }, [location.pathname])

  if (location.pathname === '/' && location.hash === '#certifications') {
    return <Navigate to="/certifications" replace />
  }

  return (
    <div className="portfolio">
      <SiteHeader />
      <main className={location.pathname === '/' ? '' : 'wrap inner-page'}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  )
}
