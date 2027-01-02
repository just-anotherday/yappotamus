import assert from 'node:assert/strict'
import test from 'node:test'
import { signUpWithEmail } from '../src/lib/signup.ts'

const origin = 'https://todo.yapvibes.com'

function signup(data, error = null) {
  const auth = {
    async signUp({ options }) {
      assert.equal(options.emailRedirectTo, origin + '/')
      return { data, error }
    },
  }
  return signUpWithEmail(auth, 'person@example.com', 'example-password', origin)
}

test('new and existing accounts get identical confirmation responses', async () => {
  const confirmation = { data: { user: null, session: null }, error: null }
  for (const identities of [[], [{ provider: 'email' }], undefined]) {
    assert.deepEqual(await signup({ user: { identities }, session: null }), confirmation)
  }
  for (const error of [{ code: 'email_exists' }, { code: 'user_already_exists' },
    { message: 'User already registered' }]) {
    assert.deepEqual(await signup(null, error), confirmation)
  }
})

test('preserves unrelated errors and actual sessions', async () => {
  const error = { code: 'weak_password' }
  assert.deepEqual(await signup(null, error), { data: null, error })
  const data = { user: {}, session: { access_token: 'example' } }
  assert.deepEqual(await signup(data), { data, error: null })
})
