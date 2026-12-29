import test from 'node:test'
import assert from 'node:assert/strict'
import { createSecretSequenceHandler } from '../src/lib/secretSequence.js'

function shortcut(sequence) {
  let matches = 0
  const handle = createSecretSequenceHandler({ sequence, onMatch: () => matches++ })
  return (keys, options = {}) => {
    for (const key of keys) handle({ key, ...options })
    return matches
  }
}

test('navigation shortcuts ignore case and fire once during the lockout', () => {
  for (const name of ['home', 'projects', 'certs', 'wpm']) {
    const type = shortcut(name)
    assert.equal(type(name.toUpperCase()), 1)
    assert.equal(type(name), 1)
  }
})

test('editing and composition clear partial navigation shortcuts', () => {
  for (const options of [
    { target: { matches: () => true } },
    { target: { isContentEditable: true } },
    { isComposing: true },
  ]) {
    const type = shortcut('certs')
    type('ce')
    assert.equal(type('certs', options), 0)
    assert.equal(type('rts'), 0)
    assert.equal(type('certs'), 1)
  }
})

test('browser modifier shortcuts do not trigger page navigation', () => {
  const type = shortcut('home')
  for (const key of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(type('home', { [key]: true }), 0)
  }
})
