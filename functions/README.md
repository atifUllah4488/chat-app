# Cloud Functions for ERP Mobile Push Notifications

## Overview
Firebase Cloud Functions that automatically trigger push notifications when new messages arrive in DMs or workspace channels.

## Idempotency Mechanism

**Critical Feature**: Cloud Functions use an atomic Firestore transaction-based lock mechanism with a lock state machine to prevent duplicate notifications.

### How It Works

1. **Deduplication Key**: Each notification has a unique key: `{type}:{conversationId}:{messageId}`
   - DM example: `dm:thread123:msg-456`
   - Channel example: `channel:channel789:msg-012`

2. **Lock State Machine**:
   - **`processing`**: Lock is currently being acquired/sent
   - **`sent`**: Notification successfully sent to Expo (never retry)
   - **`none`**: No lock exists (first attempt)

3. **Lock Acquisition** (via Firestore transaction):
   - If no lock exists: Acquire as `processing`
   - If lock is `processing` and fresh (< 5 min): Skip (someone else is processing)
   - If lock is `processing` and stale (> 5 min): Acquire (retry after crash/timeout)
   - If lock is `sent`: **NEVER re-acquire** (regardless of age)

4. **Success Path**: If Expo accepts the notification:
   - Lock is immediately marked as `sent` with timestamp
   - **This prevents duplicates if function times out after Expo accepts**
   - Subsequent retries will skip (lock status is `sent`)

5. **Failure Path**: If Expo rejects the notification:
   - Lock is released (deleted)
   - Cloud Functions retry mechanism can attempt again
   - Stale lock timeout allows retry after 5 minutes

### Why This Matters

Cloud Functions guarantees **at-least-once** execution, not exactly-once. Without idempotency:
- Retries after network failures would send duplicate notifications
- Concurrent executions could both send notifications
- Function timeouts after Expo acceptance would cause duplicates
- Users would receive multiple identical notifications

With idempotency:
- Each message sends notifications **at most once** (not exactly-once due to external Expo service)
- Concurrent executions are handled correctly
- Failed deliveries can be retried safely
- Timeout scenarios are handled by marking as sent immediately after Expo acceptance

## Functions

### 1. onDmMessageCreated
**Trigger**: `supportChatThreads/{threadId}/supportChatMessages/{messageId}` (onCreate)

**Behavior**:
- Monitors new DM messages
- Identifies thread participants
- Excludes the message sender
- Retrieves device tokens for all recipients
- Acquires idempotency lock (skips if already held)
- Sends push notifications via Expo Push Service
- Includes sender name and message preview
- Marks lock as sent on success, releases on failure

**Notification Format**:
```javascript
{
  title: "Message from {senderName}",
  body: "{messageText}",
  data: {
    type: "dm",
    threadId: "{threadId}",
    messageId: "{messageId}",
    senderId: "{senderId}",
    senderName: "{senderName}"
  }
}
```

### 2. onChannelMessageCreated
**Trigger**: `tenantWorkspaceChannels/{channelId}/tenantWorkspaceChannelMessages/{messageId}` (onCreate)

**Behavior**:
- Monitors new channel messages
- Identifies channel members
- Excludes the message sender
- Respects tenant isolation (channels are tenant-scoped)
- Retrieves device tokens for all recipients
- Acquires idempotency lock (skips if already held)
- Sends push notifications via Expo Push Service
- Includes channel name and message preview
- Marks lock as sent on success, releases on failure

**Notification Format**:
```javascript
{
  title: "#{channelName}",
  body: "{author}: {messageText}",
  data: {
    type: "channel",
    channelId: "{channelId}",
    messageId: "{messageId}",
    senderId: "{senderId}",
    senderName: "{author}",
    channelName: "{channelName}",
    tenantId: "{tenantId}"
  }
}
```

## Security Features

### Tenant Isolation
- Channel notifications only sent to channel members
- Channel queries are tenant-scoped by collection structure
- No cross-tenant data leakage

### Sender Exclusion
- Both functions explicitly exclude the message sender
- Prevents self-notification
- Uses `senderId` field from message document

### Token Validation
- Only active tokens are queried (`active: true`)
- Invalid Expo tokens are filtered before sending
- Expired tokens would be marked inactive (future enhancement)

### Error Handling
- Graceful failure if thread/channel not found
- Graceful failure if no recipients found
- Logs errors without exposing sensitive data
- Token send errors logged but don't crash function
- Idempotency lock released on failure to allow retry

## Deployment Commands

### Prerequisites (Critical)
1. **Blaze Plan Required**: Cloud Functions require Firebase Blaze (pay-as-you-go) plan
   - Go to Firebase Console → Project Settings → Billing
   - Verify project is on Blaze plan
   - If on Spark (free) plan, upgrade to Blaze before deployment
   - Set budget alerts to control costs

2. **Install Firebase CLI**:
   ```bash
   npm install -g firebase-tools
   ```

3. **Login to Firebase**:
   ```bash
   firebase login
   ```

### Initialize Firebase Functions (First Time)
```bash
# From the functions directory
cd functions
npm install

# Initialize Firebase (if not already done)
cd ..
firebase init functions
```

### Deploy to Firebase
```bash
# Deploy all functions
firebase deploy --only functions

# Deploy specific function
firebase deploy --only functions:onDmMessageCreated
firebase deploy --only functions:onChannelMessageCreated
```

### Local Testing with Emulators
```bash
# Start Firebase emulators
firebase emulators:start

# In another terminal, run functions shell
firebase functions:shell
```

## Dependencies

- `firebase-admin`: ^12.0.0 - Firebase Admin SDK for server-side operations
- `firebase-functions`: ^4.5.0 - Cloud Functions SDK
- `expo-server-sdk-node`: ^3.7.0 - Expo Push Service SDK for sending notifications

## Testing

Run the test script to verify logic without deploying:
```bash
cd functions
node test.js
```

Tests cover:
- Deduplication key generation
- DM and channel notification logic
- Token collection
- Idempotency lock mechanism
- Concurrent execution handling
- Partial delivery failure handling
- Total delivery failure handling

All tests should pass before deployment.

## Environment Variables Required

None - Firebase Admin SDK is initialized with project credentials from Firebase Console.

## Firestore Collections Required

- `notificationLocks/{deduplicationKey}` - Idempotency lock tracking (new, created by functions)
- `userProfiles/{userId}/deviceTokens/{tokenId}` - Device token storage (created in Phase 2)
- `supportChatThreads/{threadId}` - DM thread metadata (existing)
- `supportChatThreads/{threadId}/supportChatMessages/{messageId}` - DM messages (existing)
- `tenantWorkspaceChannels/{channelId}` - Channel metadata (existing)
- `tenantWorkspaceChannels/{channelId}/tenantWorkspaceChannelMessages/{messageId}` - Channel messages (existing)

## Lock Collection Schema

**Collection**: `notificationLocks`
**Document ID**: `{type}:{conversationId}:{messageId}` (deduplication key)

**Document Fields**:
```javascript
{
  createdAt: number,     // Timestamp when lock was acquired
  claimedBy: string,     // Execution identifier (for debugging)
  status: string,        // 'processing' or 'sent'
  sentAt: string,        // ISO timestamp when notification was sent (optional, only if status is 'sent')
}
```

**Lock States**:
- `processing`: Lock is being processed, can be re-acquired if stale (> 10 min)
- `sent`: Notification successfully sent to Expo, **never re-acquired** (regardless of age)

**Lock Timeout**: 10 minutes (exceeds Cloud Functions v2 max timeout of 9 minutes)
- This ensures active executions cannot lose their locks due to timeout
- Only stale locks (> 10 min) can be re-acquired for retry after crash/timeout

## Limitations

1. **No Exactly-Once Guarantee**: External Expo Push Service cannot guarantee exactly-once delivery, so we guarantee **at-most-once** delivery (not exactly-once)
2. **Expo Acceptance ≠ Device Delivery**: When we mark a notification as "sent", it means Expo accepted the request, not that the recipient's device displayed it. Device delivery is handled by Expo and Apple/Google push notification services.
3. **No Token Cleanup**: Invalid tokens are logged but not automatically removed from Firestore
4. **No Rate Limiting**: Expose Push Service has built-in rate limits, but no additional throttling
5. **No In-App Banner**: Foreground notifications will show as system notifications
6. **Lock Cleanup**: Old lock documents are not automatically cleaned up (they have minimal storage cost)
7. **10-Minute Timeout Edge Case**: If an execution takes > 10 minutes (extremely rare), a retry could start while original is still processing. This is unlikely given Cloud Functions max timeout is 9 minutes.

## Monitoring

View Cloud Functions logs:
```bash
firebase functions:log
```

Look for idempotency-related logs:
- `[tryAcquireNotificationLock] Acquiring new lock`
- `[tryAcquireNotificationLock] Lock already held`
- `[tryAcquireNotificationLock] Acquiring stale lock`
- `[markNotificationSent] Marked as sent`
- `[releaseNotificationLock] Released lock`

## Cost Considerations

- Firebase Cloud Functions: Free tier includes 125,000 invocations/month
- Blaze plan required for Cloud Functions
- Expo Push Service: Free tier allows unlimited notifications
- Firestore reads: Small cost for token queries per notification
- Firestore writes: One write per notification (lock creation/mark-as-sent)
- Lock documents: Minimal storage cost (can be cleaned up periodically if needed)
