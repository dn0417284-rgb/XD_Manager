# API Gateway

Default port: `3000`.

From repository root:

```powershell
Copy-Item backend/api-gateway/.env.example backend/api-gateway/.env
# Configure IDENTITY_URL, CUSTOMER_URL and GATEWAY_ASSERTION_SECRET.
npm run dev:gateway
```

Build: `npm run build:gateway`. Health: `GET http://127.0.0.1:3000/health` (liveness only).

## HTTP

Only declared routes are forwarded. Protected routes call Identity introspection (JWT + DB session) and sign a short-lived `GATEWAY_ASSERTION_SECRET` assertion for downstream services. `/internal/v1/*` is never exposed through the HTTP catch-all.

## Chat realtime

Socket.IO namespace: `/chat`; Engine.IO path: `/socket.io`. The Angular dev proxy forwards `/socket.io/**` with WebSocket upgrades. Client sends the in-memory access token in `auth.accessToken` during connection. Gateway authorizes through Identity, assigns CUSTOMER to their own conversation room and OWNER to the shared inbox, and does not accept client room-join commands. It publishes `message.created` only after Customer REST confirms the database write. Active sessions are rechecked every 30 seconds; revoked/expired sessions are disconnected. REST history remains the recovery source.
