# Security Specification — Socratica Firestore Rules

## 1. Data Invariants

1. **Strict Ownership**: Every document under `/users/{userId}/sessions/{sessionId}` and `/users/{userId}/sessions/{sessionId}/messages/{messageId}` must have `ownerUid == request.auth.uid` and `userId == request.auth.uid`.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Master Gate Relational Sync**: A message under `.../sessions/{sessionId}/messages/{messageId}` cannot be created, updated, or read unless the parent session document exists and its `ownerUid == request.auth.uid`, and `incoming().sessionId == sessionId`.
4. **No Shadow Fields**: Every `create` checks `hasAll` + `hasOnly`, and every `update` uses action-based `affectedKeys().hasOnly(...)` wrapped by `isValidSession` / `isValidMessage`.
5. **Immutable Anchors**: `ownerUid`, `createdAt`, `subject`, `problemText`, `hasUploadedImage` on sessions and `ownerUid`, `sessionId`, `role`, `createdAt` on messages are immutable after creation.
6. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on session update.
7. **Terminal State Locking**: Once `existing().status == 'solved'`, no further mutations are permitted on the session document.
8. **Bounded Strings & Arrays**: Every string enforces explicit `.size()` bounds matching `firebase-blueprint.json`; `diagramRefs` is bounded to `<= 4` items and validated on element structure.
9. **Path ID Hardening**: `userId`, `sessionId`, and `messageId` must match `^[a-zA-Z0-9_\-]+$` with length `<= 128` on single-document operations.
10. **Secure List Queries**: `allow list` explicitly evaluates `resource.data.ownerUid == request.auth.uid` alongside `userId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated Session Read**: Anonymous `get` on `/users/u1/sessions/s1`.
2. **Cross-User Session Read**: Authenticated `u2` reading `/users/u1/sessions/s1`.
3. **Unverified Email Write**: Authenticated `u1` with `email_verified: false` creating `/users/u1/sessions/s1`.
4. **Identity Spoofing on Create**: `u1` creating `/users/u1/sessions/s1` with `ownerUid: "u2"`.
5. **Shadow Ghost Field Injection**: `u1` creating session with extra field `isAdmin: true`.
6. **Client-Forged Timestamp**: `u1` creating session with client timestamp instead of `request.time`.
7. **Terminal State Re-Open**: `u1` updating a session with `existing().status == "solved"` back to `"active"`.
8. **Orphaned Message Write**: `u1` creating `/users/u1/sessions/nonexistent/messages/m1`.
9. **Cross-Session Message Spoofing**: `u1` creating message at `.../sessions/s1/messages/m1` with `sessionId: "s2"`.
10. **Resource Poisoning via Oversized ID**: `u1` creating session with a 200-char or slash-injected `sessionId`.
11. **Array Overflow on diagramRefs**: `u1` creating message with 5 items in `diagramRefs` (limit is 4).
12. **Value Poisoning on Update**: `u1` updating `attemptsCount` to a string `"999"` or negative integer `-5`.
