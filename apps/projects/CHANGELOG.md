# YapVibes Organizer changelog

## 2026-12-14 · [Organizer account update](https://github.com/just-anotherday/yappotamus/commit/bb9e45ea4d95805f6e1572d37c0fe64f3aece853)

### Account access

- Show duplicate registration errors even when Supabase returns a user with no identities. This reveals account existence to the person submitting the email.
- Send confirmation, resend and password reset requests with the current organizer origin as the return address.
- Add confirmation resend, forgotten password, new password and verification screens. Report expired or invalid links and reject callbacks that do not match the active session.
- Require matching passwords with at least eight characters for signup and reset. Existing passwords still work for sign-in.
- Add visible labels, password visibility controls, loading and status feedback, and guidance for rate limits and failed security checks.
- Refresh the login screen with a YapVibes mark, a home link and optional policy links. Keep the theme selector.
- Support Cloudflare Turnstile and include branded Supabase confirmation and reset email templates.

### Deployment

Follow the [organizer checklist](../../docs/deployment-checklist.md#projects-app-todoyapvibescom) before release. Hosted settings and email templates require separate configuration. No database migration is needed.

### Verification

- Run `node --test apps/projects/tests/*.test.mjs` with Node 24 and `npm --prefix apps/projects run build` from the repository root.
- Local Edge checks with mocked Supabase responses covered password mismatch, duplicate signup, fresh signup, resend, recovery, password update, expired links and successful verification. Repeated with a simulated Turnstile widget.

### Production verification · 2026-12-17

- Set the Supabase Site URL and allowed redirect to `https://todo.yapvibes.com/`. The previous fallback was `http://localhost:3000`.
- Verified the sending domain in Resend and enabled both branded templates through Supabase SMTP. The sender is `YapVibes Organizer <noreply@auth.yapvibes.com>`.
- Deployed managed Turnstile on the organizer hostname and enabled verification in Supabase. Live signup and recovery requests succeeded with the widget active. Rejection of invalid challenges was not tested.
- Received both emails in a disposable inbox. The signup link confirmed the address and opened an empty organizer. The recovery link opened the new-password form on the production domain. After the password change, signing out and signing back in with the new password succeeded.
- Retried signup with the confirmed address and verified the existing-account error. The test account was signed out afterward.
- One background tab reported that the security check was unavailable. Both tabs completed Turnstile after a refresh.
