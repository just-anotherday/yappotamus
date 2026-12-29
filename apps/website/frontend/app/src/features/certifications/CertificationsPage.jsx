import Icon from '../../components/Icon'

import { certifications } from './certifications'

export default function CertificationsPage() {
  return (
    <section className="certifications" aria-labelledby="certifications-title">
      <h1 id="certifications-title" className="page-title">Certifications</h1>
      {certifications.map(({ id, title, issuer, exam, description, earnedOn, verificationUrl }) => (
        <article className="credential" id={id} key={id}>
          <div className="credential-info">
            <div className="credential-meta">
              <Icon name="award" size={22} />
              {[issuer, exam].filter(Boolean).join(' · ')}
              {!earnedOn && <span className="studying">In progress</span>}
            </div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
            {earnedOn && (
              <div className="earned">
                <time dateTime={earnedOn}>Earned {new Date(earnedOn).toLocaleDateString('en-US', {
                  month: 'long', year: 'numeric', timeZone: 'UTC',
                })}</time>
                {verificationUrl && (
                  <a href={verificationUrl} target="_blank" rel="noopener noreferrer" aria-label={'Verify ' + title + ' (opens in a new tab)'}>
                    Verify credential <Icon name="external" size={14} />
                  </a>
                )}
              </div>
            )}
          </div>
        </article>
      ))}
    </section>
  )
}
