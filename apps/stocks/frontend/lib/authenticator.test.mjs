import assert from 'node:assert/strict';
import test from 'node:test';
import { enrollAuthenticator } from './authenticator.ts';

function mockMfa(existing, currentLevel) {
  const requests = [];
  return {
    requests,
    async listFactors() {
      return { data: { all: existing ? [{ id: 'original', status: 'verified' }] : [] } };
    },
    async getAuthenticatorAssuranceLevel() { return { data: { currentLevel } }; },
    async enroll(request) {
      requests.push(request);
      return { data: { id: 'new', totp: { qr_code: 'mock' } } };
    },
  };
}

test('a required sign-in challenge never enrolls a new authenticator', async () => {
  const mfa = mockMfa(false, 'aal1');
  await assert.rejects(enrollAuthenticator(mfa, true), /Complete sign-in/);
  assert.equal(mfa.requests.length, 0);
});

test('a signed-in user can enroll their first authenticator', async () => {
  const mfa = mockMfa(false, 'aal1');
  assert.equal((await enrollAuthenticator(mfa, false)).qr, 'mock');
  assert.equal(mfa.requests[0].factorType, 'totp');
});

test('adding a second authenticator requires a verified session', async () => {
  const mfa = mockMfa(true, 'aal1');
  await assert.rejects(enrollAuthenticator(mfa, false), { code: 'insufficient_aal' });
  assert.equal(mfa.requests.length, 0);
});

test('a verified session gets a distinct new authenticator and QR code', async () => {
  const mfa = mockMfa(true, 'aal2');
  const factor = await enrollAuthenticator(mfa, false);
  assert.equal(factor.id, 'new');
  assert.equal(factor.qr, 'mock');
  assert.equal(factor.friendly_name, mfa.requests[0].friendlyName);
  assert.match(mfa.requests[0].issuer, /^YapVibes Stocks .+/);
});
