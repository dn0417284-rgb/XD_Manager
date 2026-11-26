# Profiles module

Profile is lazy-created on the first Customer API call. Initial `name` comes from the verified Identity displayName; the customer can update `name` and optional raw `phone`. `userId` is sourced only from the signed Gateway assertion.

Endpoints: `GET/PATCH /v1/customers/me`. See `docs/06-hop-dong-api.md` for payload constraints.
