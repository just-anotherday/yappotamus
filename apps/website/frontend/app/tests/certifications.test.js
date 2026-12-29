import test from 'node:test'
import assert from 'node:assert/strict'
import { certifications, selectHighlights } from '../src/features/certifications/certifications.js'

test('credential links have unique, URL-friendly targets', () => {
  const ids = certifications.map(entry => entry.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/)
})

test('show a single study goal until a credential is earned', () => {
  const studying = { id: 'study', featured: true }
  const earned = { id: 'earned', earnedOn: '2026-01-01' }
  assert.deepEqual(selectHighlights([]), [])
  assert.deepEqual(selectHighlights([studying, { id: 'next' }]), [studying])
  assert.deepEqual(selectHighlights([studying, earned]), [earned])
})

test('show only the first three featured credentials without changing the full collection', () => {
  const entries = [1, 2, 3, 4, 5].map(id => ({ id, featured: id !== 2, earnedOn: '2026-01-01' }))
  assert.deepEqual(selectHighlights(entries).map(entry => entry.id), [1, 3, 4])
  assert.equal(entries.length, 5)
})
