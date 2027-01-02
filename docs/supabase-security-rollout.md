# Supabase security rollout

## Production database changes

Projects migration 026 pins the timestamp trigger's search path and removes
client execution grants on the automatic RLS event trigger. Stocks revision
`640c27716f6f` enables RLS on Alembic's version table. Both changes were
applied directly and verified. Run the normal migration jobs on release so
their version records advance. Both operations are safe to repeat. Keep the
Stocks migration job running as the table owner.

## Release sequence

1. Deploy Stocks frontend and backend together through the existing release
   process. Keep `REQUIRE_OWNER_MFA=false` during enrollment. Check readiness,
   a member login, owner login and a websocket connection. Verify the app
   connects over TLS. Hosted Supabase URLs now require TLS by default. Use
   `ssl=verify-full` with a trusted certificate chain for identity checks.
2. In Stocks, select Security and set up an authenticator. Back up the
   authenticator securely. Test a fresh login in another browser before
   closing the first session. An enrolled user needs a verified second factor
   to use protected endpoints. Confirm an incorrect code fails and a valid
   code opens the correct workspace. Then set `REQUIRE_OWNER_MFA=true` on the
   backend to also deny owners without a verified factor. Leave this off
   until the owner has enrolled. Changing it to false does not bypass MFA
   for an enrolled account.
3. The YapVibes Stocks Turnstile widget is scoped to `stocks.yapvibes.com`.
   Its public `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is in the frontend production
   configuration. Use a separate widget for staging. Select Turnstile
   in Supabase Auth. Never use test keys in production. Verify the widget
   loads, expires and retries. Put the secret only in Supabase Auth Attack
   Protection. Test enforcement in staging before production. Verify signup
   and sign-in with enforcement enabled. Disable server enforcement before
   rolling back to a frontend without the widget.
4. Preserve `VITE_TURNSTILE_SITE_KEY` for Projects. Its live Auth server
   already requires CAPTCHA. Test signup, sign-in, resend and password reset.
   Compare signup messages for a new and an existing test address.
5. Configure passkeys separately for each project's HTTPS origin and
   relying party ID. Use `VITE_PASSKEYS_ENABLED=true` for Projects and
   `NEXT_PUBLIC_PASSKEYS_ENABLED=true` for Stocks only after configuring
   Supabase. Test registration, cancellation, returning sign-in and password
   fallback in staging. Keep MFA for enrolled Stocks users.

## Operational checks

Dashboard owner MFA is independent of app MFA. Keep recovery credentials
outside the repository. Check integration owners before revoking any token.
Inventory poolers, direct clients, migration runners and outbound IPs before
enabling server SSL enforcement or restricting database networks. Review
peak per-IP login and refresh traffic together before lowering their shared
limit. Verify security email delivery using a controlled test account.
