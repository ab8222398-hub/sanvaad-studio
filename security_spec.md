# Samvaad Studio — Firestore Security Spec

## Data Invariants
1. Every synced document lives strictly under `/users/{userId}/...` and belongs solely to that verified authenticated user (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. `ownerId` must equal `request.auth.uid` on create and remain immutable on update.
3. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update.
4. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length <= 128.
5. Every string field has an explicit `.size()` bound; every array (`messages`, `turns`, `tags`) is strictly capped in size.
6. No shadow/ghost fields are allowed (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).
7. All `allow list` queries evaluate `resource.data.ownerId == request.auth.uid` alongside `isOwner(userId)`.
8. Default-deny catch-all blocks all unmatched paths.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/alice/apps/app-1`.
2. Unverified email user writing to `/users/alice/preferences/settings`.
3. Cross-user write: Bob attempting to create `/users/alice/conversations/c-1`.
4. Identity spoofing: Alice creating `/users/alice/apps/app-1` with `ownerId: "bob"`.
5. Owner mutation: Alice updating `/users/alice/apps/app-1` changing `ownerId` to `"bob"`.
6. Timestamp tampering: Alice creating a doc with client-supplied past `createdAt`.
7. Immortal field mutation: Alice modifying `createdAt` on an existing conversation.
8. Ghost/shadow field injection: Alice writing `isAdmin: true` on `/users/alice/preferences/settings`.
9. Oversized HTML poisoning: Alice writing a 600KB `html` string to `/users/alice/apps/app-1`.
10. Invalid document ID poisoning: Alice creating `/users/alice/voiceClips/bad$id!`.
11. Invalid enum value: Alice writing `kind: "executable"` to `/users/alice/apps/app-1`.
12. Unbounded list poisoning: Alice writing `messages` array with 500 elements to `/users/alice/conversations/c-1`.
