# Addresses module

CRUD for the authenticated customer's addresses only: `GET/POST /v1/customers/me/addresses`, `PATCH/DELETE /v1/customers/me/addresses/:id`.

Addresses are soft-deleted. At most one active default is enforced transactionally and by a unique generated database key. Deleting the default leaves no default; phone is preserved as entered. See `docs/06-hop-dong-api.md` for fields and limits.
