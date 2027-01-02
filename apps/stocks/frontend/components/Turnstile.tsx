'use client';

import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
  render: (element: HTMLElement, options: {
    sitekey: string
    size: 'flexible'
    callback: (token: string) => void
    'expired-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (id: string) => void
}

let scriptReady: Promise<TurnstileApi> | undefined

function loadTurnstile() {
  scriptReady ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload = () => {
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile
      if (api) resolve(api)
      else reject()
    }
    script.onerror = () => reject()
    document.head.appendChild(script)
  }).catch(error => {
    scriptReady = undefined
    throw error
  })
  return scriptReady
}

export function Turnstile({ siteKey, onToken }: {
  siteKey: string
  onToken: (token: string | undefined) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let remove: (() => void) | undefined
    function fail() {
      if (!active) return
      onToken(undefined)
      setFailed(true)
    }
    void loadTurnstile().then(api => {
      if (!active || !container.current) return
      const id = api.render(container.current, {
        sitekey: siteKey,
        size: 'flexible',
        callback: token => {
          if (active) {
            setFailed(false)
            onToken(token)
          }
        },
        'expired-callback': () => { if (active) onToken(undefined) },
        'error-callback': fail,
      })
      remove = () => api.remove(id)
    }).catch(fail)
    return () => {
      active = false
      remove?.()
    }
  }, [attempt, siteKey, onToken])

  return <>
    <div ref={container} />
    {failed && <p role="alert">Security check unavailable. <button type="button" className="underline"
      onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>Retry</button></p>}
  </>
}
