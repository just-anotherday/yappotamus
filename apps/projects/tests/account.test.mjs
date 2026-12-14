import assert from 'node:assert/strict'
import test from 'node:test'
import { readAuthLink, passwordError, safeAuthError } from '../src/lib/account.ts'

test('signup and reset links require the session established by the link', () => {
  for (const type of ['signup', 'recovery']) {
    const hash = `#access_token=current&type=${type}`
    assert.equal(readAuthLink(hash, 'current'), type)
    assert.equal(readAuthLink(hash, 'different'), 'invalid')
    assert.equal(readAuthLink(hash), 'invalid')
    assert.equal(readAuthLink(`#type=${type}`, 'current'), 'invalid')
  }
})

test('recognizes link errors without displaying untrusted messages', () => {
  assert.equal(readAuthLink('#error=access_denied&error_code=otp_expired'), 'expired')
  assert.equal(readAuthLink('#error=access_denied&error_description=example'), 'invalid')
  assert.equal(readAuthLink('#tasks'), null)
  assert.equal(readAuthLink(''), null)
})

test('checks length and confirmation for new passwords', () => {
  assert.match(passwordError('short', 'short'), /8 characters/)
  assert.match(passwordError('long enough', 'different'), /do not match/)
  assert.equal(passwordError('long enough', 'long enough'), null)
})

test('reports throttling, failed CAPTCHA and reused passwords', () => {
  for (const code of ['over_request_rate_limit', 'over_email_send_rate_limit']) {
    assert.match(safeAuthError({ code }), /wait/)
  }
  assert.match(safeAuthError({ code: 'captcha_failed' }), /Security check/)
  assert.match(safeAuthError({ code: 'same_password' }), /different/)
  assert.match(safeAuthError({ code: 'email_not_confirmed' }), /Confirm your email/)
})
