import { Link, useLocation } from 'react-router-dom'
import Icon from '../Icon'

export default function SiteHeader() {
  const { pathname, hash } = useLocation()
  const current = pathname === '/' ? pathname + hash : pathname
  return (
    <header className="masthead">
      <div className="wrap">
        <Link to="/" className="brand"><img src="/mountains.svg" width="40" alt="" />YapVibes</Link>
        <nav aria-label="Main">
          {Object.entries({
            '/': 'Home', '/projects': 'Projects', '/certifications': 'Certifications', '/#about': 'About',
          }).map(([url, label]) => (
            <Link key={url} to={url} aria-current={current === url ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <a className="action contact" href="mailto:jason@yapvibes.com"><Icon name="mail" /> Contact</a>
      </div>
    </header>
  )
}
