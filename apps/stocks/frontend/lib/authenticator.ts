import type { SupabaseClient } from '@supabase/supabase-js';

type Mfa = SupabaseClient['auth']['mfa'];

export async function enrollAuthenticator(mfa: Mfa, required: boolean) {
  if (required) throw new Error('Complete sign-in before adding an authenticator.');
  const factors = await mfa.listFactors();
  if (factors.error) throw factors.error;
  if (factors.data.all.some(f => f.status === 'verified')) {
    const level = await mfa.getAuthenticatorAssuranceLevel();
    if (level.error) throw level.error;
    if (level.data.currentLevel !== 'aal2') {
      throw Object.assign(new Error('Verify your existing authenticator first.'), { code: 'insufficient_aal' });
    }
  }
  // A distinct issuer keeps an additional entry from replacing the original in the same app.
  const suffix = crypto.randomUUID().slice(0, 6);
  const friendlyName = 'Authenticator ' + suffix;
  const result = await mfa.enroll({
    factorType: 'totp', friendlyName, issuer: 'YapVibes Stocks ' + suffix,
  });
  if (result.error) throw result.error;
  return { id: result.data.id, qr: result.data.totp.qr_code, friendly_name: friendlyName };
}
