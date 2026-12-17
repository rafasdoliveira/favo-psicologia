# ADR-024 · Authenticate with a short access token and a refresh token in an httpOnly cookie

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** project owner
- **Proposed by:** @rafasdoliveira
- **Accepted by:** @rafasdoliveira, 2026-12-17
- **Related:** #3, ADR-022

## Context

The prototype signed a JWT valid for 7 days, stored it in the browser's `localStorage` and had no way to revoke it: a deactivated user, or a stolen token, kept access until it expired. Anything running in the page (an injected script, a compromised dependency) can read `localStorage`. The system holds health data, so a session needs to be short-lived, revocable and out of the reach of scripts. Login had no limit on attempts.

## Decision

- Login with e-mail and password, hashed with a slow algorithm (argon2id, or bcrypt with cost 12 or more).
- The API returns a short-lived **access token** (15 minutes) in the response body, which the web app keeps only in memory and sends in the `Authorization` header.
- A **refresh token** goes in a `Secure`, `HttpOnly`, `SameSite=Strict` cookie restricted to the auth routes (`/api/auth`, which hold the refresh and the sign-out); it is stored hashed in the database, rotated on every use, and revoked on logout, password change and user deactivation. Reusing an old refresh token revokes the whole session family.
- Login and refresh have a rate limit per IP and per e-mail.

## Alternatives considered

- **Long JWT in localStorage, as in the prototype:** simple, but not revocable and readable by any script in the page.
- **Server-side session with a cookie only:** revocable and simple, but every request reads the session store, and a web app on a different domain from the API needs cross-site cookies, which `SameSite=Strict` forbids.
- **An external identity provider (Cognito, Auth0, Supabase Auth):** covers MFA and password recovery, but adds an external system and a cost before the deploy decision; it can come later with its own ADR.

## Consequences

- **We gain:** a leaked access token is useful for minutes; deactivating a user cuts access at the next refresh; scripts in the page cannot read the refresh token.
- **We pay:** a refresh flow in the web app (on load and when a request returns 401) and a table of sessions in the database; the web app and the API need compatible cookie settings when they are on different domains.
- **Revisit when:** MFA, single sign-on or a mobile app is required, or the deploy decision brings a managed identity service.
- **Rule in the code:** the `auth` module (first user story); `apps/web/src/lib/api.ts` stops reading `localStorage`; "Sensitive data and security" in `AGENTS.md`.
