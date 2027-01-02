import assert from 'node:assert/strict';
import test from 'node:test';
import { passkeyLabel, readPasskeyStatus } from '../../../../packages/shared/src/passkeyStatus.ts';

test('passkey count reflects fresh server data on every check', async () => {
  const saved = [];
  const auth = { passkey: { list: async () => ({ data: saved, error: null }) } };
  const status = async () => passkeyLabel(await readPasskeyStatus(auth));
  assert.equal(passkeyLabel(undefined), 'Checking passkeys…');
  assert.equal(await status(), 'No passkeys registered');
  saved.push({ id: 'first' });
  assert.equal(await status(), '1 passkey registered');
  saved.push({ id: 'second' });
  assert.equal(await status(), '2 passkeys registered');
  saved.length = 0;
  assert.equal(await status(), 'No passkeys registered');
});

test('failed lookups are distinct from an empty passkey list', async () => {
  for (const list of [
    async () => ({ data: null, error: new Error('Expired session') }),
    async () => { throw new Error('Offline'); },
    async () => ({ data: null, error: null }),
  ]) {
    assert.equal(passkeyLabel(await readPasskeyStatus({ passkey: { list } })), 'Passkey status unavailable');
  }
});
