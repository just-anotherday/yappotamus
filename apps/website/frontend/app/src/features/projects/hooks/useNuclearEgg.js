import { useEffect, useState } from 'react'

const emojiPool = ['😎', '😎', '😎', '🎉', '✨', '🪩', '🥳']

export function useNuclearEgg() {
  const [clickCount, setClickCount] = useState(0)
  const [floatingEmojis, setFloatingEmojis] = useState([])
  const active = floatingEmojis.length > 0

  useEffect(() => {
    if (!active) return

    const sounds = [
      'https://assets.mixkit.co/sfx/preview/mixkit-explosion-video-game-sound-3120.mp3',
      'https://assets.mixkit.co/sfx/preview/mixkit-bomb-explosion-in-the-air-2800.mp3',
      'https://assets.mixkit.co/sfx/preview/mixkit-alarm-siren-1003.mp3',
    ]

    const players = sounds.map((src, i) => {
      const audio = new Audio(src)
      audio.volume = 0.25
      const timer = setTimeout(() => {
        audio.play().catch(() => {})
      }, i * 450)
      return { audio, timer }
    })

    return () => {
      players.forEach(({ audio, timer }) => {
        clearTimeout(timer)
        audio.pause()
      })
    }
  }, [active])

  const registerClick = () => {
    if (active) return

    const next = clickCount + 1
    setClickCount(next)
    if (next === 11) {
      setFloatingEmojis(Array.from({ length: 20 }, (_, id) => ({
        id,
        symbol: emojiPool[Math.floor(Math.random() * emojiPool.length)],
        left: Math.random() * 100,
        top: Math.random() * 100,
        duration: 2 + Math.random() * 2,
      })))
    }
  }

  return {
    active,
    clickCount,
    registerClick,
    floatingEmojis,
  }
}
