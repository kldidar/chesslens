# ADR-0006 — Authentication: Django sessions + CSRF (not JWT)

**Status:** accepted · 2026-12-14

The SPA is served from the same origin as the API (Vite proxy in dev, reverse proxy / WhiteNoise in
production). Django session cookies (`HttpOnly`, `Secure` in prod, `SameSite=Lax`) plus DRF
`SessionAuthentication` (which enforces CSRF on unsafe methods) avoid storing bearer tokens in
JavaScript-accessible storage and give us server-side revocation for free. JWT would add token
refresh/rotation complexity with no benefit for a same-origin browser client. If a third-party API
is offered later, token auth can be added alongside without changing the SPA.
