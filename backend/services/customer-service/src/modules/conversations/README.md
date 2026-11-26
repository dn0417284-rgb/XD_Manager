# Chat module (Customer Service)

## REST API

All routes are exposed through the API Gateway at `/api/v1/chat`. The Gateway authenticates the session and signs an internal assertion; Customer Service does not trust user IDs from request bodies.

| Method and route | Access | Purpose |
| --- | --- | --- |
| `GET /chat/conversations/me` | CUSTOMER | Find or create the customer's single conversation; includes this user's `unreadCount`. |
| `GET /chat/conversations?page=1&pageSize=20` | OWNER | Shared inbox with per-OWNER unread counts and customer names. |
| `GET /chat/conversations/:id/messages?afterSequence=0&pageSize=50` | CUSTOMER owner or OWNER | Load newer messages for recovery. |
| `GET /chat/conversations/:id/messages?beforeSequence=50&pageSize=50` | CUSTOMER owner or OWNER | Load an older page; pass only one cursor. |
| `POST /chat/conversations/:id/messages` | CUSTOMER owner or OWNER | Send text JSON or multipart text/images. |
| `POST /chat/conversations/:id/read` | CUSTOMER owner or OWNER | Advance the caller's read cursor. |
| `PATCH /chat/conversations/:id/status` | OWNER | Set shared status to `OPEN` or `CLOSED`. |
| `GET /chat/attachments/:id` | CUSTOMER owner or OWNER | Retrieve a private image. |

Unread count is the number of messages after the caller's read cursor that were sent by someone else. Read cursors are per user, so one OWNER reading does not clear another OWNER's count. A new CUSTOMER message automatically reopens a CLOSED conversation. An OWNER must reopen it before replying.

Text is limited to 4,000 characters. Each message accepts up to five JPG/JPEG or PNG images, at most 5 MB per image and 25 MB total. The server validates file signatures and conversation access. Development stores files privately on local disk using `MEDIA_STORAGE_DIR`; production image upload returns 503 until a storage adapter is selected. Order/product references and arbitrary URLs are not accepted pending authorization APIs from Sales/Catalog.

## Realtime

The Gateway hosts Socket.IO at path `/socket.io`, namespace `/chat`. Clients send `auth.accessToken` in the handshake. The Gateway introspects it with Identity, joins CUSTOMER to their own conversation and OWNER to the shared inbox, and revalidates the session every 30 seconds. Clients receive events but send messages through REST. After REST commits, the Gateway emits `message.created`, `conversation.updated`, or `read.updated` for the relevant change. REST cursors remain the recovery source after reconnect.

## Deferred

- Production media storage adapter.
- Order/product references after Sales/Catalog can verify ownership and object validity.
- Case events for return workflows.
