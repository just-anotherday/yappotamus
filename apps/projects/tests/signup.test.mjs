import assert from 'node:assert/strict'
import test from 'node:test'
import { signUpWithEmail } from '../src/lib/signup.ts'

const origin = 'https://projects.yapvibes.com'

function signup(data, error = null) {
  const auth = {
    async signUp({ options }) {
      assert.equal(options.emailRedirectTo, origin + '/')
      return { data, error }
    },
  }
  return signUpWithEmail(auth, 'person@example.com', 'example-password', origin)
}

test('detects a masked duplicate with no identities', async () => {
  const result = await signup({ user: { identities: [] }, session: null })
  assert.equal(result.duplicate, true)
})

test('recognizes explicit duplicate errors and preserves unrelated errors', async () => {
  for (const error of [
    { code: 'email_exists' },
    { code: 'user_already_exists' },
    { message: 'User already registered' },
  ]) {
    assert.equal((await signup(null, error)).duplicate, true)
  }
  const error = { code: 'weak_password' }
  assert.deepEqual(await signup(null, error), { data: null, error, duplicate: false })
})

test('returns new signups unchanged with the organizer confirmation URL', async () => {
  for (const data of [
    { user: { identities: [{ provider: 'email' }] }, session: null },
    { user: {}, session: null },
    { user: { identities: [] }, session: { access_token: 'example' } },
  ]) {
    assert.deepEqual(await signup(data), { data, error: null, duplicate: false })
  }
})
