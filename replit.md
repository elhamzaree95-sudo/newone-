# ChatSphere

A fully-featured, secure, real-time social chat application inspired by WhatsApp/Telegram.

## Architecture

- **Monorepo** managed by pnpm workspaces
- **Frontend**: React + Vite (`artifacts/chat-app`) at path `/`
- **API Server**: Express 5 (`artifacts/api-server`) at path `/api`
- **Database**: PostgreSQL via Drizzle ORM (`lib/db`)
- **Real-time**: Socket.io (WebSocket path `/socket.io`)
- **Auth**: JWT tokens stored in `localStorage` as `chatsphere_token`
- **Object Storage**: Replit Object Storage (GCS) via presigned URLs for media uploads
- **API Contract**: OpenAPI spec → generated React Query hooks + Zod schemas via Orval

## Features

- **Auth**: Register, Login, Logout, JWT bearer token auth with rate limiting
- **Profile**: View/edit display name, status text, avatar URL
- **Friends**: Send/accept/reject/cancel friend requests, remove friends
- **Block/Unblock**: Block users (removes friendship + pending requests)
- **Global Search**: Search users by name or username with friendship status
- **Conversations**: List all chats sorted by latest message, unread count badges
- **Messages**: Real-time messaging via Socket.io, paginated history
- **Rich Message Types**: text, image, video, audio, voice (recorded), document, location
- **File Uploads**: Client requests presigned GCS URL, uploads directly to storage, sends objectPath in message
- **Voice Messages**: In-browser MediaRecorder API records audio, uploads as voice message
- **Location Sharing**: Browser Geolocation API, shows name + coordinates, links to Google Maps
- **Message Reply**: Reply to any message with preview bubble, shown inline in chat
- **Typing Indicators**: Real-time typing status between users
- **Read Receipts**: Single/double checkmark (sent/read) on messages
- **Message Edit/Delete**: Edit own text messages, delete for self or for both
- **Online Presence**: Real-time online/offline status via Socket.io
- **Dark Mode**: Indigo/violet dark theme, toggle in Settings

## Key Files

### API Server (`artifacts/api-server/src/`)
- `index.ts` — HTTP server + Socket.io initialization
- `app.ts` — Express app, middleware config
- `lib/auth.ts` — JWT sign/verify/requireAuth middleware
- `lib/userHelpers.ts` — formatUserProfile, areFriends, getFriendStatus, etc.
- `lib/objectStorage.ts` — ObjectStorageService (presigned URL generation, download, ACL)
- `lib/objectAcl.ts` — Object ACL policy management
- `routes/auth.ts` — register, login, logout, me, update profile
- `routes/users.ts` — search users, get user by ID
- `routes/friends.ts` — friend requests (CRUD), friends list, block/unblock
- `routes/messages.ts` — send, get, read, edit, delete messages (all message types)
- `routes/conversations.ts` — conversation list + conversation detail
- `routes/storage.ts` — request-upload-url, serve public-objects, serve private objects

### Frontend (`artifacts/chat-app/src/`)
- `contexts/AuthContext.tsx` — JWT auth state + `setAuthTokenGetter` wired
- `contexts/SocketContext.tsx` — Socket.io real-time events (new_message, typing, read, online/offline)
- `components/AppLayout.tsx` — Sidebar + mobile bottom nav + header
- `components/UserAvatar.tsx` — Color-coded initials avatar with online indicator
- `hooks/use-file-upload.ts` — File upload hook: requests presigned URL, uploads via XHR with progress
- `pages/LoginPage.tsx` / `RegisterPage.tsx` — Auth forms
- `pages/HomePage.tsx` — Conversation list
- `pages/ChatPage.tsx` — Full media chat: image/video/audio/voice/document/location/reply UI
- `pages/SearchPage.tsx` — Global user search
- `pages/RequestsPage.tsx` — Incoming/outgoing friend requests
- `pages/ProfilePage.tsx` — View/edit own profile
- `pages/UserProfilePage.tsx` — View other user's profile, add/remove/block
- `pages/BlockedPage.tsx` — Blocked users list
- `pages/SettingsPage.tsx` — Dark mode toggle, navigation links

### Shared Libraries
- `lib/api-spec/` — OpenAPI spec (source of truth for all endpoints)
- `lib/api-zod/src/generated/` — Zod schemas for request validation (server-side)
- `lib/api-client-react/src/generated/` — React Query hooks (client-side)
- `lib/db/src/schema/` — Drizzle ORM schema (users, friends, friendRequests, messages, blocks)

## Message Schema (DB)

The `messages` table includes:
- `messageType` — text | image | video | audio | voice | document | location
- `fileUrl` — objectPath from storage (e.g. `/objects/uploads/uuid`)
- `fileName`, `fileMimeType`, `fileSize` — file metadata
- `locationLat`, `locationLng`, `locationName` — for location messages
- `replyToMessageId` — FK for threaded replies (loaded and returned inline)

## File Upload Flow

1. Client calls `POST /api/storage/uploads/request-url` with `{ name, size, contentType }`
2. Server returns `{ uploadURL (presigned GCS), objectPath }`
3. Client PUTs file directly to GCS presigned URL (XHR with progress tracking)
4. Client sends message with `fileUrl: objectPath`
5. API server serves files at `/api/storage/objects/*`

## Codegen

```bash
pnpm --filter @workspace/api-spec run codegen
```

After changing the OpenAPI spec, run codegen to regenerate hooks and Zod schemas.

## DB Migrations

```bash
pnpm --filter @workspace/db run push
```

## Socket.io Events

**Client → Server:**
- `authenticate(token)` — Called after connect, joins user room
- `typing({ toUserId, isTyping })` — Broadcast typing status

**Server → Client:**
- `new_message({ message })` — New chat message received
- `message_read({ friendId })` — Messages read by friend
- `message_edited({ message })` — Message was edited
- `message_deleted({ messageId, forBoth })` — Message deleted
- `typing({ userId, isTyping })` — Friend is typing
- `user_online({ userId })` / `user_offline({ userId })` — Presence updates

## Routing

The shared proxy routes by path prefix:
- `/` → chat-app Vite dev server
- `/api` → Express API server
- `/socket.io` → Socket.io (WebSocket upgrade on API server)
