const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { Expo } = require('expo-server-sdk-node');
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
admin.initializeApp();

// Initialize Expo SDK
const expo = new Expo();

// Idempotency configuration
// Lock timeout set to 10 minutes to exceed Cloud Functions max timeout (9 minutes)
// This ensures active executions cannot lose their locks due to timeout
const NOTIFICATION_LOCK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const NOTIFICATION_COLLECTION = 'notificationLocks';

/**
 * Generate unique deduplication key for a notification
 * @param {string} type - Notification type ('dm' or 'channel')
 * @param {string} conversationId - Thread ID or Channel ID
 * @param {string} messageId - Message ID
 * @returns {string} Unique deduplication key
 */
function generateDeduplicationKey(type, conversationId, messageId) {
  return `${type}:${conversationId}:${messageId}`;
}

/**
 * Try to claim notification lock using Firestore transaction
 * Returns true if lock was acquired, false if already claimed or already sent
 * Lock states:
 * - 'processing': Lock is being processed, retry if stale (> 5 min)
 * - 'sent': Notification already sent, never retry
 * @param {string} deduplicationKey - Unique key for this notification
 * @returns {Promise<boolean>} True if lock acquired
 */
async function tryAcquireNotificationLock(deduplicationKey) {
  const db = admin.firestore();
  const lockRef = db.collection(NOTIFICATION_COLLECTION).doc(deduplicationKey);
  const now = Date.now();

  try {
    await db.runTransaction(async (transaction) => {
      const lockDoc = await transaction.get(lockRef);
      
      if (lockDoc.exists) {
        const lockData = lockDoc.data();
        const lockAge = now - lockData.createdAt;
        
        // CRITICAL: If lock is already marked as sent, never re-acquire
        if (lockData.status === 'sent') {
          console.log(`[tryAcquireNotificationLock] Lock already sent, skipping: ${deduplicationKey}`);
          throw new Error('Lock already sent');
        }
        
        // If lock is stale (older than timeout), acquire it (unless sent)
        if (lockAge > NOTIFICATION_LOCK_TIMEOUT_MS) {
          console.log(`[tryAcquireNotificationLock] Acquiring stale lock: ${deduplicationKey} (was: ${lockData.status || 'none'})`);
          transaction.set(lockRef, {
            createdAt: now,
            claimedBy: admin.firestore().collection('notificationLocks').id,
            status: 'processing',
          });
        } else {
          // Lock is active (processing), skip
          console.log(`[tryAcquireNotificationLock] Lock already held (processing): ${deduplicationKey}`);
          throw new Error('Lock already held');
        }
      } else {
        // No lock exists, acquire it as 'processing'
        console.log(`[tryAcquireNotificationLock] Acquiring new lock: ${deduplicationKey}`);
        transaction.set(lockRef, {
          createdAt: now,
          claimedBy: admin.firestore().collection('notificationLocks').id,
          status: 'processing',
        });
      }
    });
    
    return true;
  } catch (error) {
    if (error.message === 'Lock already held' || error.message === 'Lock already sent') {
      return false;
    }
    console.error('[tryAcquireNotificationLock] Transaction error:', error);
    return false;
  }
}

/**
 * Release notification lock (call if sending failed)
 * @param {string} deduplicationKey - Unique key for this notification
 */
async function releaseNotificationLock(deduplicationKey) {
  try {
    const db = admin.firestore();
    await db.collection(NOTIFICATION_COLLECTION).doc(deduplicationKey).delete();
    console.log(`[releaseNotificationLock] Released lock: ${deduplicationKey}`);
  } catch (error) {
    console.error('[releaseNotificationLock] Failed to release lock:', error);
  }
}

/**
 * Mark notification as successfully sent (call after successful Expo delivery)
 * @param {string} deduplicationKey - Unique key for this notification
 */
async function markNotificationSent(deduplicationKey) {
  try {
    const db = admin.firestore();
    const lockRef = db.collection(NOTIFICATION_COLLECTION).doc(deduplicationKey);
    
    // Update lock to mark as sent with timestamp
    await lockRef.update({
      sentAt: new Date().toISOString(),
      status: 'sent',
    });
    
    console.log(`[markNotificationSent] Marked as sent: ${deduplicationKey}`);
  } catch (error) {
    console.error('[markNotificationSent] Failed to mark as sent:', error);
  }
}

/**
 * Send push notification via Expo Push Service
 * @param {string[]} pushTokens - Array of Expo Push Tokens
 * @param {Object} message - Notification message object
 * @param {string} message.title - Notification title
 * @param {string} message.body - Notification body
 * @param {Object} message.data - Additional data payload
 * @returns {Promise<{success: boolean, deviceCount: number, failedDeviceCount: number, expoAccepted: boolean}>}
 */
async function sendPushNotifications(pushTokens, message) {
  if (!pushTokens || pushTokens.length === 0) {
    console.log('[sendPushNotifications] No tokens to send to');
    return { success: true, deviceCount: 0, failedDeviceCount: 0, expoAccepted: true };
  }

  // Filter out invalid Expo tokens
  const validTokens = pushTokens.filter(token => Expo.isExpoPushToken(token));
  if (validTokens.length === 0) {
    console.log('[sendPushNotifications] No valid Expo tokens');
    return { success: true, deviceCount: 0, failedDeviceCount: 0, expoAccepted: true };
  }

  // Create messages for each chunk (Expo allows up to 100 messages per request)
  const chunks = expo.chunkPushNotifications(
    validTokens.map((pushToken) => ({
      to: pushToken,
      sound: 'default',
      title: message.title,
      body: message.body,
      data: message.data,
    }))
  );

  const tickets = [];
  let failedCount = 0;
  let expoAccepted = false;
  
  for (const chunk of chunks) {
    try {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
      tickets.push(...ticketChunk);
      // CRITICAL: Expo accepted the request (not necessarily delivered to device yet)
      // We mark as sent immediately to prevent duplicates if function times out
      expoAccepted = true;
    } catch (error) {
      console.error('[sendPushNotifications] Failed to send chunk:', error);
      failedCount += chunk.length; // All tokens in chunk failed
    }
  }

  // Handle errors from tickets
  for (const ticket of tickets) {
    if (ticket.status === 'error') {
      console.error('[sendPushNotifications] Ticket error:', ticket.message, ticket.details);
      failedCount++;
      // Could mark token as inactive in Firestore here
    }
  }

  const successCount = validTokens.length - failedCount;
  console.log(`[sendPushNotifications] Sent to ${successCount}/${validTokens.length} devices, ${failedCount} failed`);

  // success: at least one device succeeded
  // expoAccepted: Expo accepted the request (used for idempotency)
  // NOTE: expoAccepted means Expo accepted the request, not that devices displayed it
  return {
    success: successCount > 0,
    deviceCount: validTokens.length,
    failedDeviceCount: failedCount,
    expoAccepted: expoAccepted,
  };
}

/**
 * Get active device tokens for a user
 * @param {string} userId - User ID
 * @returns {Promise<string[]>} Array of active Expo Push Tokens
 */
async function getUserDeviceTokens(userId) {
  try {
    const db = admin.firestore();
    const tokensSnapshot = await db
      .collection('userProfiles')
      .doc(userId)
      .collection('deviceTokens')
      .where('active', '==', true)
      .get();

    const tokens = [];
    tokensSnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.token) {
        tokens.push(data.token);
      }
    });

    return tokens;
  } catch (error) {
    console.error('[getUserDeviceTokens] Failed to get tokens for user:', userId, error);
    return [];
  }
}

/**
 * Trigger: DM Message Created
 * Sends push notifications to other participants in the thread
 */
exports.onDmMessageCreated = onDocumentCreated(
  'supportChatThreads/{threadId}/supportChatMessages/{messageId}',
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) {
      console.log('[onDmMessageCreated] No snapshot data');
      return;
    }

    const db = admin.firestore();
    const message = snapshot.data();
    const { threadId, messageId } = event.params;

    console.log(`[onDmMessageCreated] New DM message in thread: ${threadId}`);

    try {
      // Get thread metadata to identify participants
      const threadDoc = await db.collection('supportChatThreads').doc(threadId).get();
      if (!threadDoc.exists) {
        console.log('[onDmMessageCreated] Thread not found');
        return;
      }

      const threadData = threadDoc.data();
      const participantIds = threadData.participantIds || [];
      const senderId = message.senderId;

      if (!senderId) {
        console.log('[onDmMessageCreated] No senderId in message');
        return;
      }

      // Identify recipients (all participants except sender)
      const recipientIds = participantIds.filter(id => id !== senderId);
      if (recipientIds.length === 0) {
        console.log('[onDmMessageCreated] No recipients (only sender in thread)');
        return;
      }

      console.log(`[onDmMessageCreated] Recipients: ${recipientIds.length}`);

      // Collect all device tokens for recipients
      const allTokens = [];
      for (const recipientId of recipientIds) {
        const tokens = await getUserDeviceTokens(recipientId);
        allTokens.push(...tokens);
      }

      if (allTokens.length === 0) {
        console.log('[onDmMessageCreated] No device tokens for recipients');
        return;
      }

      // Generate deduplication key
      const deduplicationKey = generateDeduplicationKey('dm', threadId, messageId);

      // Try to acquire lock (idempotency check)
      const lockAcquired = await tryAcquireNotificationLock(deduplicationKey);
      if (!lockAcquired) {
        console.log('[onDmMessageCreated] Duplicate notification skipped (lock held)');
        return;
      }

      // Get sender name from participant metadata
      const senderName = threadData.participantMeta?.[senderId]?.name || message.author || 'Someone';

      // Prepare notification
      const notification = {
        title: `Message from ${senderName}`,
        body: message.text?.substring(0, 100) || 'New message',
        data: {
          type: 'dm',
          threadId: threadId,
          messageId: messageId,
          senderId: senderId,
          senderName: senderName,
        },
      };

      // Send notifications
      const result = await sendPushNotifications(allTokens, notification);

      // CRITICAL: Mark as sent immediately if Expo accepted the notification
      // This prevents duplicates if function times out after Expo accepts but before marking
      if (result.expoAccepted) {
        await markNotificationSent(deduplicationKey);
        console.log('[onDmMessageCreated] DM notifications sent to Expo, lock marked as sent');
      } else {
        // Release lock if Expo rejected the notification (allow retry)
        await releaseNotificationLock(deduplicationKey);
        console.log('[onDmMessageCreated] Expo rejected notification, lock released for retry');
      }

    } catch (error) {
      console.error('[onDmMessageCreated] Error:', error);
      // Release lock on error to allow retry
      const deduplicationKey = generateDeduplicationKey('dm', threadId, messageId);
      await releaseNotificationLock(deduplicationKey);
    }
  }
);

/**
 * Trigger: Channel Message Created
 * Sends push notifications to channel members (excluding sender)
 */
exports.onChannelMessageCreated = onDocumentCreated(
  'tenantWorkspaceChannels/{channelId}/tenantWorkspaceChannelMessages/{messageId}',
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) {
      console.log('[onChannelMessageCreated] No snapshot data');
      return;
    }

    const db = admin.firestore();
    const message = snapshot.data();
    const { channelId, messageId } = event.params;

    console.log(`[onChannelMessageCreated] New channel message in: ${channelId}`);

    try {
      // Get channel metadata to identify members
      const channelDoc = await db.collection('tenantWorkspaceChannels').doc(channelId).get();
      if (!channelDoc.exists) {
        console.log('[onChannelMessageCreated] Channel not found');
        return;
      }

      const channelData = channelDoc.data();
      const memberIds = channelData.memberIds || [];
      const senderId = message.senderId;

      if (!senderId) {
        console.log('[onChannelMessageCreated] No senderId in message');
        return;
      }

      // Identify recipients (all members except sender)
      const recipientIds = memberIds.filter(id => id !== senderId);
      if (recipientIds.length === 0) {
        console.log('[onChannelMessageCreated] No recipients (only sender in channel)');
        return;
      }

      console.log(`[onChannelMessageCreated] Recipients: ${recipientIds.length}`);

      // Collect all device tokens for recipients
      const allTokens = [];
      for (const recipientId of recipientIds) {
        const tokens = await getUserDeviceTokens(recipientId);
        allTokens.push(...tokens);
      }

      if (allTokens.length === 0) {
        console.log('[onChannelMessageCreated] No device tokens for recipients');
        return;
      }

      // Generate deduplication key
      const deduplicationKey = generateDeduplicationKey('channel', channelId, messageId);

      // Try to acquire lock (idempotency check)
      const lockAcquired = await tryAcquireNotificationLock(deduplicationKey);
      if (!lockAcquired) {
        console.log('[onChannelMessageCreated] Duplicate notification skipped (lock held)');
        return;
      }

      // Prepare notification
      const notification = {
        title: `#${channelData.name}`,
        body: `${message.author}: ${message.text?.substring(0, 80) || 'New message'}`,
        data: {
          type: 'channel',
          channelId: channelId,
          messageId: messageId,
          senderId: senderId,
          senderName: message.author,
          channelName: channelData.name,
          tenantId: channelData.tenantId,
        },
      };

      // Send notifications
      const result = await sendPushNotifications(allTokens, notification);

      // CRITICAL: Mark as sent immediately if Expo accepted the notification
      // This prevents duplicates if function times out after Expo accepts but before marking
      if (result.expoAccepted) {
        await markNotificationSent(deduplicationKey);
        console.log('[onChannelMessageCreated] Channel notifications sent to Expo, lock marked as sent');
      } else {
        // Release lock if Expo rejected the notification (allow retry)
        await releaseNotificationLock(deduplicationKey);
        console.log('[onChannelMessageCreated] Expo rejected notification, lock released for retry');
      }

    } catch (error) {
      console.error('[onChannelMessageCreated] Error:', error);
      // Release lock on error to allow retry
      const deduplicationKey = generateDeduplicationKey('channel', channelId, messageId);
      await releaseNotificationLock(deduplicationKey);
    }
  }
);
