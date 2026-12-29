import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import ProjectGrid from '../projects/ProjectGrid'
import CertificationHighlights from '../certifications/CertificationHighlights'

function hideFlagOverPhoto(photo) {
  const existingFlag = document.querySelector('.photo-flag')
  if (existingFlag) existingFlag.remove()
  photo.style.visibility = 'visible'
}

function showFlagOverPhoto(photo) {
  const rect = photo.getBoundingClientRect()
  photo.style.visibility = 'hidden'

  const flag = document.createElement('div')
  flag.className = 'photo-flag'
  flag.style.width = `${rect.width * 1.3}px`
  flag.style.height = `${rect.height * 1.3}px`
  flag.style.top = `${rect.top + window.scrollY + rect.height / 2 - (rect.height * 1.5) / 2}px`
  flag.style.left = `${rect.left + window.scrollX + rect.width / 2 - (rect.width * 1.5) / 2}px`

  const canton = document.createElement('div')
  canton.className = 'flag-canton'
  for (let row = 0; row < 9; row += 1) {
    const rowDiv = document.createElement('div')
    rowDiv.className = 'star-row'
    const starCount = row % 2 === 0 ? 6 : 5
    for (let i = 0; i < starCount; i += 1) {
      const star = document.createElement('span')
      star.className = 'flag-star'
      star.textContent = '★'
      rowDiv.appendChild(star)
    }
    canton.appendChild(rowDiv)
  }
  flag.appendChild(canton)

  const glow = document.createElement('div')
  glow.className = 'flag-glow'
  flag.appendChild(glow)

  const pole = document.createElement('div')
  pole.className = 'flag-pole'
  flag.appendChild(pole)

  for (let i = 0; i < 14; i += 1) {
    const particle = document.createElement('span')
    particle.className = 'flag-particle'
    particle.style.left = `${Math.random() * 100}%`
    particle.style.top = `${Math.random() * 100}%`
    particle.style.animationDelay = `${(Math.random() * 1.6).toFixed(2)}s`
    particle.style.animationDuration = `${(2.6 + Math.random() * 1.8).toFixed(2)}s`
    flag.appendChild(particle)
  }

  document.body.appendChild(flag)
}

export default function HomePage() {
  const [isArmySongPlaying, setIsArmySongPlaying] = useState(false)
  const [flagClickCount, setFlagClickCount] = useState(0)
  const [flagSequencePlaying, setFlagSequencePlaying] = useState(false)
  const firstCallRef = useRef(null)
  const retreatCallRef = useRef(null)
  const armySongRef = useRef(null)
  const retreatTimerRef = useRef(null)
  const flagHideTimerRef = useRef(null)
  const profilePhotoRef = useRef(null)

  const flagThreshold = 3

  const stopFlagAudioSequence = () => {
    firstCallRef.current?.pause()
    retreatCallRef.current?.pause()
    if (firstCallRef.current) firstCallRef.current.currentTime = 0
    if (retreatCallRef.current) retreatCallRef.current.currentTime = 0

    if (retreatTimerRef.current) {
      clearTimeout(retreatTimerRef.current)
      retreatTimerRef.current = null
    }
    if (flagHideTimerRef.current) {
      clearTimeout(flagHideTimerRef.current)
      flagHideTimerRef.current = null
    }

    if (profilePhotoRef.current) {
      hideFlagOverPhoto(profilePhotoRef.current)
    }
    setFlagSequencePlaying(false)
    setFlagClickCount(0)
  }

  const stopArmySong = () => {
    if (!armySongRef.current) return
    armySongRef.current.pause()
    armySongRef.current.currentTime = 0
    setIsArmySongPlaying(false)
  }

  const stopAllEasterEggMedia = useEffectEvent(() => {
    stopFlagAudioSequence()
    stopArmySong()
  })

  useEffect(() => {
    const firstCall = new Audio('/assets/FirstCall.mp3')
    const retreatCall = new Audio('/assets/retreat.mp3')
    const armySong = new Audio('/assets/THE_ARMY_SONG_BAND.MP3?v=20260506')
    firstCall.volume = 0.3
    retreatCall.volume = 0.3
    armySong.volume = 0.3
    firstCallRef.current = firstCall
    retreatCallRef.current = retreatCall
    armySongRef.current = armySong
    armySong.onended = () => setIsArmySongPlaying(false)
    const photo = profilePhotoRef.current

    return () => {
      if (retreatTimerRef.current) {
        clearTimeout(retreatTimerRef.current)
        retreatTimerRef.current = null
      }
      if (flagHideTimerRef.current) {
        clearTimeout(flagHideTimerRef.current)
        flagHideTimerRef.current = null
      }

      const existingFlag = document.querySelector('.photo-flag')
      if (existingFlag) existingFlag.remove()
      if (photo) photo.style.visibility = 'visible'

      firstCall.pause()
      retreatCall.pause()
      armySong.pause()
      firstCallRef.current = null
      retreatCallRef.current = null
      armySongRef.current = null
    }
  }, [])

  useEffect(() => {
    const handlePageHide = () => {
      stopAllEasterEggMedia()
    }

    window.addEventListener('pagehide', handlePageHide)
    window.addEventListener('beforeunload', handlePageHide)

    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      window.removeEventListener('beforeunload', handlePageHide)
    }
  }, [])

  const handlePhotoClick = () => {
    if (flagSequencePlaying) {
      stopFlagAudioSequence()
      return
    }
    if (flagClickCount + 1 < flagThreshold) {
      setFlagClickCount(flagClickCount + 1)
      return
    }
    const profilePhoto = profilePhotoRef.current
    if (!profilePhoto) return
    setFlagClickCount(0)
    setFlagSequencePlaying(true)

    if (firstCallRef.current) {
      firstCallRef.current.currentTime = 0
      firstCallRef.current.play().catch(() => {})
    }

    retreatTimerRef.current = setTimeout(() => {
      if (retreatCallRef.current) {
        retreatCallRef.current.currentTime = 0
        retreatCallRef.current.play().catch(() => {})
      }
    }, 9000)

    const retreatDuration = retreatCallRef.current?.duration
    const duration = Number.isFinite(retreatDuration) && retreatDuration > 0 ? retreatDuration * 1000 : 6000
    if (retreatCallRef.current) retreatCallRef.current.onended = stopFlagAudioSequence
    flagHideTimerRef.current = setTimeout(stopFlagAudioSequence, 9000 + duration)

    showFlagOverPhoto(profilePhoto)
    const activeFlag = document.querySelector('.photo-flag')
    if (activeFlag) {
      activeFlag.setAttribute('role', 'button')
      activeFlag.setAttribute('tabindex', '0')
      activeFlag.setAttribute('aria-label', 'Stop flag audio')
      activeFlag.addEventListener('click', stopFlagAudioSequence)
      activeFlag.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          stopFlagAudioSequence()
        }
      })
    }
  }

  return (
    <>
      <section className="intro">
        <div className="wrap">
          <h1>Jason Yap<span>.</span></h1>
          <p className="role">Software Engineer &amp; Cybersecurity Student</p>
          <p className="bio">
            I build full-stack applications and study how to secure them.
            I’m pursuing an M.S. in Cybersecurity &amp; Privacy at the University of Central Florida.
          </p>
          <div className="actions">
            <Link className="action primary" to="/projects">View projects <Icon name="arrow" /></Link>
            <a className="action" href="/assets/yapResume-v3.pdf" target="_blank" rel="noreferrer">
              <Icon name="file" /> View résumé
            </a>
          </div>
        </div>
      </section>
      <div className="wrap">
        <section className="portfolio-section">
          <div className="section-title">
            <h2>Selected projects</h2>
            <Link to="/projects">All projects <Icon name="arrow" /></Link>
          </div>
          <ProjectGrid />
        </section>
        <CertificationHighlights />
        <section id="about" className="portfolio-section about">
          <div>
            <h2>About me</h2>
            <p>
              Before studying computer science, I served in the <button
                  type="button"
                  onClick={() => {
                    if (!armySongRef.current) return
                    if (isArmySongPlaying) {
                      stopArmySong()
                      return
                    }

                    armySongRef.current.pause()
                    armySongRef.current.currentTime = 0
                    armySongRef.current
                      .play()
                      .then(() => {
                        setIsArmySongPlaying(true)
                      })
                      .catch(() => {
                        setIsArmySongPlaying(false)
                      })
                  }}
                  aria-label="Toggle Army song easter egg"
                  className="army"
                >
                  U.S. Army
                </button> at Fort Bragg.
              I graduated from UCF in 2026 and have also worked with senior design teams as a teaching assistant.
            </p>
            <p>
              My current interests include backend development, network security, and privacy.
              I’m especially interested in how cloud applications handle identity and protect user data.
            </p>
          </div>
          <div className="portrait">
            <button type="button" onClick={handlePhotoClick} aria-label="Flag easter egg">
              <img ref={profilePhotoRef} src="/assets/tempProfilePhoto-432.webp" width="160" height="213"
                loading="lazy" alt="Jason Yap with a companion" />
            </button>
            <small aria-live="polite">{flagClickCount > 0 && `Flag: ${flagClickCount}/${flagThreshold}`}</small>
          </div>
        </section>
      </div>
    </>
  )
}
