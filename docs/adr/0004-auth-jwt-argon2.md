# ADR-0004: Authentication with argon2id passwords and HS256 access tokens

- Status: Accepted (session cookies and refresh tokens deferred, see KNOWN_ISSUES.md)
- Date: 2026-11-26

## Context
Users sign in with email and password inside a named workspace. Enterprise SSO (LDAP/AD, SAML, OIDC) is in scope later but cannot be verified here.

## Decision
- Passwords hashed with argon2id (`argon2` package). Minimum length 10.
- Login error is identical for unknown workspace, unknown user, bad password and missing membership (no enumeration).
- Access token: JWT HS256 (`jose`), claims `sub` (user id) and `tid` (tenant id), 8 hour TTL, secret from `JWT_SECRET` (min 32 chars).
- Every protected request re-checks the membership row for `(tid, sub)`. Removing a membership revokes access immediately, even with an unexpired token.
- The web app stores the token in `localStorage` through Zustand persist. This is a known XSS exposure; moving to an httpOnly cookie with CSRF protection is tracked in KNOWN_ISSUES.md.

## Consequences
- Simple stateless tokens; authorization data is always current.
- One extra indexed query per request.
- SSO adapters will issue the same internal session, so the guard does not change.
