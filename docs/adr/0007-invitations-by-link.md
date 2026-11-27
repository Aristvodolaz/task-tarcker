# ADR-0007: Invitations by one-time link, roles checked on invite actions

- Status: Accepted. Email delivery is deferred until a mail provider is chosen.
- Date: 2026-11-27

## Context
Phase 2 needs members to join a workspace. No mail provider or sending domain is configured, and inventing one would be a guess. Roles (OWNER, ADMIN, MEMBER) already exist in the data model but were not enforced.

## Decision
- The OWNER or ADMIN creates an invitation with an email and a role (ADMIN or MEMBER; OWNER cannot be granted by invitation). The response contains the raw token once. The UI shows the link for the inviter to send by any channel.
- Only `sha256(token)` is stored (`Invitation.tokenHash`, unique). Tokens are 32 random bytes, base64url.
- Invitations expire after 7 days and are single use. Acceptance claims the row with a conditional `updateMany` inside a transaction, so a double click or a parallel request cannot both succeed.
- If the email already has an account, acceptance requires that account's password (wrong password → 401, and the invitation stays usable). If not, a name and a password of at least 10 characters are required.
- Adding someone who is already a member is refused (409). Accepting while already a member is refused and rolls back.
- Role enforcement: invite creation and listing of pending invitations require OWNER or ADMIN (`requireRole`). Member listing and assignment are open to every member of the workspace. Other actions are still open to all members; see KNOWN_ISSUES.md.

## Consequences
- No email infrastructure is needed to ship Phase 2, and no address is sent anywhere.
- The inviter must deliver the link securely. A forwarded link is a bearer credential until it is used or expires.
- Adding email delivery later only changes how the link reaches the invitee; the token model stays.
