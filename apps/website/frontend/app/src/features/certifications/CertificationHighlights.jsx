import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import { certifications, selectHighlights } from './certifications'

export default function CertificationHighlights() {
  const highlights = selectHighlights(certifications)
  if (!highlights.length) return null

  return (
    <section className="portfolio-section">
      <div className="section-title">
        <h2>Certifications</h2>
        <Link to="/certifications">View all <Icon name="arrow" /></Link>
      </div>
      <div className="cert-highlights">
        {highlights.map(({ id, title, issuer, exam, earnedOn }) => (
          <Link className="cert-highlight" key={id} to={'/certifications#' + id}>
            <span className="symbol"><Icon name="award" size={26} /></span>
            <div>
              <h3>{title}</h3>
              <p>{[issuer, exam].filter(Boolean).join(' · ')}</p>
            </div>
            {earnedOn
              ? <time dateTime={earnedOn}>Earned {earnedOn.slice(0, 4)}</time>
              : <span className="studying">In progress</span>}
          </Link>
        ))}
      </div>
    </section>
  )
}
