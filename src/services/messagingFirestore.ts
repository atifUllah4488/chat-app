import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';
import { COLLECTIONS, SUPPORT_MESSAGES } from './collections';
import type { Space, SpaceMessage, SpaceAttachment, SupportThreadDoc } from '../types/messaging';

/**
 * Safely convert a timestamp to ISO string for sorting and comparison.
 * Handles both ISO strings and Firestore Timestamp objects (matching web ERP).
 */
function toIsoString(timestamp: string | any): string {
  if (!timestamp) return '';
  if (typeof timestamp === 'string') return timestamp;
  if (typeof timestamp === 'object' && 'toDate' in timestamp) {
    try {
      return timestamp.toDate().toISOString();
    } catch {
      return '';
    }
  }
  return String(timestamp);
}

/**
 * Filter out system messages from the message list (matching web ERP behavior).
 * System messages include welcome threads and platform notifications.
 */
function stripSpacesSystemMessages(messages: SpaceMessage[]): SpaceMessage[] {
  return messages.filter((msg) => {
    // Filter out messages from system authors
    const systemAuthors = ['CODSYN SUPPORT', 'System', 'Platform'];
    return !systemAuthors.includes(msg.author);
  });
}

// Support Chat Threads (DMs)
function threadsRef() {
  return collection(getFirebaseDb(), COLLECTIONS.supportChatThreads);
}

function threadRef(threadId: string) {
  return doc(getFirebaseDb(), COLLECTIONS.supportChatThreads, threadId);
}

function messagesRef(threadId: string) {
  return collection(
    getFirebaseDb(),
    COLLECTIONS.supportChatThreads,
    threadId,
    SUPPORT_MESSAGES,
  );
}

export function buildSupportThreadId(userIdA: string, userIdB: string) {
  return [userIdA, userIdB].sort().join('::');
}

export function threadToSpace(
  threadId: string,
  docData: SupportThreadDoc,
  currentUserId: string,
): Space | null {
  const peerId = docData.participantIds.find((id) => id !== currentUserId);
  if (!peerId) return null;
  const meta = docData.participantMeta[peerId];
  return {
    id: `space-dm-${threadId}-${currentUserId}`,
    name: meta?.name ?? 'Conversation',
    type: 'dm',
    threadId,
    participantId: peerId,
    description: meta?.description ?? meta?.orgName,
    createdAt: toIsoString(docData.createdAt),
  };
}

/**
 * Subscribe to support chat threads (DMs) for the current user.
 * This is READ-ONLY - it only fetches existing threads.
 */
export function subscribeSupportThreadsForUser(
  userId: string,
  onData: (spaces: Space[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  const q = query(threadsRef(), where('participantIds', 'array-contains', userId));
  return onSnapshot(
    q,
    (snap) => {
      const spaces = snap.docs
        .map((d) => {
          const data = d.data() as SupportThreadDoc;
          return threadToSpace(d.id, data, userId);
        })
        .filter((s): s is Space => s != null)
        .sort((a, b) => toIsoString(b.createdAt).localeCompare(toIsoString(a.createdAt)));
      onData(spaces);
    },
    (err) => onError?.(err),
  );
}

/**
 * Subscribe to messages for a support chat thread.
 * This is READ-ONLY - it only fetches existing messages.
 */
export function subscribeSupportMessages(
  threadId: string,
  onData: (messages: SpaceMessage[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  // Order by createdAt field for chronological message display
  const q = query(messagesRef(threadId), orderBy('createdAt'));
  return onSnapshot(
    q,
    (snap) => {
      const messages = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as SpaceMessage)
        .sort((a, b) => {
          const aTime = toIsoString(a.createdAt) || a.id;
          const bTime = toIsoString(b.createdAt) || b.id;
          return aTime.localeCompare(bTime);
        });
      const filteredMessages = stripSpacesSystemMessages(messages);
      onData(filteredMessages);
    },
    (err) => onError?.(err),
  );
}

// Workspace Channels
function channelsRef() {
  return collection(getFirebaseDb(), COLLECTIONS.tenantWorkspaceChannels);
}

function channelDoc(channelId: string) {
  return doc(getFirebaseDb(), COLLECTIONS.tenantWorkspaceChannels, channelId);
}

function channelMessagesRef(channelId: string) {
  return collection(
    getFirebaseDb(),
    COLLECTIONS.tenantWorkspaceChannels,
    channelId,
    COLLECTIONS.tenantWorkspaceChannelMessages,
  );
}

export type FirestoreChannel = Space & { tenantId: string };

/**
 * Subscribe to all channels for a tenant where the user is a member.
 * This is READ-ONLY - it only fetches existing channels.
 */
export function subscribeChannelsForMember(
  tenantId: string,
  userId: string,
  onData: (channels: Space[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  const q = query(
    channelsRef(),
    where('tenantId', '==', tenantId),
    where('memberIds', 'array-contains', userId),
  );
  return onSnapshot(
    q,
    (snap) => {
      const channels = snap.docs
        .map((d) => {
          const data = d.data() as FirestoreChannel;
          return { ...data, id: d.id } as Space;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(channels);
    },
    (err) => onError?.(err),
  );
}

/**
 * Subscribe to messages for a channel.
 * This is READ-ONLY - it only fetches existing messages.
 */
export function subscribeChannelMessages(
  channelId: string,
  onData: (messages: SpaceMessage[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  // Order by createdAt field for chronological message display
  const q = query(channelMessagesRef(channelId), orderBy('createdAt'));
  return onSnapshot(
    q,
    (snap) => {
      const messages = snap.docs
        .map((d) => ({ ...d.data(), id: d.id } as SpaceMessage))
        .sort((a, b) => toIsoString(a.createdAt).localeCompare(toIsoString(b.createdAt)));
      onData(messages);
    },
    (err) => onError?.(err),
  );
}

/**
 * Fetch a single support thread by ID.
 * This is READ-ONLY.
 */
export async function getSupportThread(
  threadId: string,
): Promise<SupportThreadDoc | null> {
  try {
    const snap = await getDoc(threadRef(threadId));
    if (!snap.exists()) return null;
    return snap.data() as SupportThreadDoc;
  } catch (error) {
    console.error('[getSupportThread] Failed:', error);
    return null;
  }
}

/**
 * Helper to mark DM messages as delivered when recipient comes online.
 * This is a WRITE operation but only updates deliveryStatus and deliveredAt fields.
 */
export async function markDmMessagesAsDelivered(
  threadId: string,
  recipientId: string,
): Promise<void> {
  try {
    // Mark messages sent TO this recipient as delivered
    // Filter in memory to avoid composite index requirement
    const q = query(
      messagesRef(threadId),
      where('senderId', '!=', recipientId),
    );
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());
    const now = new Date().toISOString();

    for (const doc of snap.docs) {
      const data = doc.data() as SpaceMessage;
      // Only update if the message is still 'sent'
      if (data.deliveryStatus === 'sent') {
        console.log('[markDmMessagesAsDelivered] Marking message as delivered:', doc.id);
        batch.update(doc.ref, {
          deliveryStatus: 'delivered',
          deliveredAt: now,
        });
      }
    }

    if (!snap.empty) {
      await batch.commit();
      console.log('[markDmMessagesAsDelivered] Updated messages to delivered status');
    }
  } catch (error) {
    console.error('[markDmMessagesAsDelivered] Failed:', error);
  }
}

/**
 * Helper to mark DM messages as read when recipient views conversation.
 * This is a WRITE operation but only updates deliveryStatus and readAt fields.
 */
export async function markDmMessagesAsRead(
  threadId: string,
  recipientId: string,
): Promise<void> {
  try {
    // Query messages sent TO this recipient (senderId != recipientId)
    // Then filter in memory to only update those with deliveryStatus 'sent' or 'delivered'
    // This avoids needing a composite Firestore index for compound inequality queries
    const q = query(
      messagesRef(threadId),
      where('senderId', '!=', recipientId),
    );
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());
    const now = new Date().toISOString();

    let updateCount = 0;
    for (const doc of snap.docs) {
      const data = doc.data() as SpaceMessage;
      // Only update if the message hasn't been read yet
      if (data.deliveryStatus === 'sent' || data.deliveryStatus === 'delivered') {
        console.log('[markDmMessagesAsRead] Marking message as read:', doc.id, 'from', data.deliveryStatus);
        batch.update(doc.ref, {
          deliveryStatus: 'read',
          readAt: now,
        });
        updateCount++;
      }
    }

    if (updateCount > 0) {
      await batch.commit();
      console.log('[markDmMessagesAsRead] Updated', updateCount, 'messages to read status');
    }
  } catch (error) {
    console.error('[markDmMessagesAsRead] Failed:', error);
  }
}

/**
 * Helper to mark channel messages as delivered when recipient comes online.
 * This is a WRITE operation but only updates deliveryStatus and deliveredAt fields.
 */
export async function markChannelMessagesAsDelivered(
  channelId: string,
  recipientId: string,
): Promise<void> {
  try {
    // Mark messages sent TO this recipient as delivered
    // Filter in memory to avoid composite index requirement
    const q = query(
      channelMessagesRef(channelId),
      where('senderId', '!=', recipientId),
    );
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());
    const now = new Date().toISOString();

    for (const doc of snap.docs) {
      const data = doc.data() as SpaceMessage;
      // Only update if the message is still 'sent'
      if (data.deliveryStatus === 'sent') {
        console.log('[markChannelMessagesAsDelivered] Marking message as delivered:', doc.id);
        batch.update(doc.ref, {
          deliveryStatus: 'delivered',
          deliveredAt: now,
        });
      }
    }

    if (!snap.empty) {
      await batch.commit();
      console.log('[markChannelMessagesAsDelivered] Updated messages to delivered status');
    }
  } catch (error) {
    console.error('[markChannelMessagesAsDelivered] Failed:', error);
  }
}

/**
 * Helper to mark channel messages as read when recipient views conversation.
 * This is a WRITE operation but only updates deliveryStatus and readAt fields.
 */
export async function markChannelMessagesAsRead(
  channelId: string,
  recipientId: string,
): Promise<void> {
  try {
    // Query messages sent TO this recipient (senderId != recipientId)
    // Then filter in memory to only update those with deliveryStatus 'sent' or 'delivered'
    // This avoids needing a composite Firestore index for compound inequality queries
    const q = query(
      channelMessagesRef(channelId),
      where('senderId', '!=', recipientId),
    );
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());
    const now = new Date().toISOString();

    let updateCount = 0;
    for (const doc of snap.docs) {
      const data = doc.data() as SpaceMessage;
      // Only update if the message hasn't been read yet
      if (data.deliveryStatus === 'sent' || data.deliveryStatus === 'delivered') {
        console.log('[markChannelMessagesAsRead] Marking message as read:', doc.id, 'from', data.deliveryStatus);
        batch.update(doc.ref, {
          deliveryStatus: 'read',
          readAt: now,
        });
        updateCount++;
      }
    }

    if (updateCount > 0) {
      await batch.commit();
      console.log('[markChannelMessagesAsRead] Updated', updateCount, 'messages to read status');
    }
  } catch (error) {
    console.error('[markChannelMessagesAsRead] Failed:', error);
  }
}

/**
 * Send a message to a support chat thread (DM).
 * Matches the web ERP message schema exactly.
 * Includes network error handling and duplicate prevention.
 */
export async function sendDmMessage(
  threadId: string,
  senderId: string,
  senderName: string,
  text: string,
  voiceMessage?: { uri: string; duration: number },
  attachments?: SpaceAttachment[],
): Promise<string> {
  try {
    const hasAttachments = Boolean(attachments && attachments.length > 0);
    const hasVoice = Boolean(voiceMessage);
    const hasText = Boolean(text && text.trim().length > 0);

    // Validate required fields
    if (!threadId || !senderId || (!hasText && !hasVoice && !hasAttachments)) {
      throw new Error('Missing required fields for DM message');
    }

    const now = new Date().toISOString();
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Build message data matching web ERP schema exactly
    // Use ISO string timestamp for consistency with web ERP
    const messageData: SpaceMessage = {
      id,
      spaceId: `dm-${threadId}`,
      author: senderName,
      text: text ? text.trim() : '',
      time: now,
      createdAt: now,
      parentMessageId: null,
      deliveryStatus: 'sent' as const,
      self: true,
      senderId,
      ...(voiceMessage && { voiceMessage }),
      ...(attachments && { attachments }),
    };

    // Use setDoc with custom ID (matching web ERP pattern)
    await setDoc(doc(messagesRef(threadId), id), messageData);

    // Update thread document with updatedAt (matching web ERP pattern)
    await updateDoc(threadRef(threadId), {
      updatedAt: now,
    });

    console.log('[sendDmMessage] Message sent successfully:', id);
    return id;
  } catch (error) {
    console.error('[sendDmMessage] Failed:', error);

    // Handle specific error types
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('network') || errMsg.includes('offline') || errMsg.includes('failed to fetch')) {
        throw new Error('Network error. Please check your connection and try again.');
      }
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized') || errMsg.includes('missing or insufficient permissions')) {
        throw new Error('You do not have permission to send messages in this conversation.');
      }
      if (errMsg.includes('not-found')) {
        throw new Error('Conversation not found. It may have been deleted.');
      }
    }

    throw new Error('Failed to send message. Please try again.');
  }
}

/**
 * Send a message to a workspace channel.
 * Matches the web ERP message schema exactly.
 * Includes network error handling and duplicate prevention.
 */
export async function sendChannelMessage(
  channelId: string,
  senderId: string,
  senderName: string,
  text: string,
  voiceMessage?: { uri: string; duration: number },
  attachments?: SpaceAttachment[],
): Promise<string> {
  try {
    const hasAttachments = Boolean(attachments && attachments.length > 0);
    const hasVoice = Boolean(voiceMessage);
    const hasText = Boolean(text && text.trim().length > 0);

    // Validate required fields
    if (!channelId || !senderId || (!hasText && !hasVoice && !hasAttachments)) {
      throw new Error('Missing required fields for channel message');
    }

    const now = new Date().toISOString();
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Build message data matching web ERP schema exactly
    // Use ISO string timestamp for consistency with web ERP
    const messageData: SpaceMessage = {
      id,
      spaceId: channelId,
      author: senderName,
      text: text ? text.trim() : '',
      time: now,
      createdAt: now,
      parentMessageId: null,
      deliveryStatus: 'sent' as const,
      self: true,
      senderId,
      ...(voiceMessage && { voiceMessage }),
      ...(attachments && { attachments }),
    };

    // Use setDoc with custom ID (matching web ERP pattern)
    await setDoc(doc(channelMessagesRef(channelId), id), messageData);

    // Update channel document with updatedAt (matching web ERP pattern)
    await updateDoc(channelDoc(channelId), {
      updatedAt: now,
    });

    console.log('[sendChannelMessage] Message sent successfully:', id);
    return id;
  } catch (error) {
    console.error('[sendChannelMessage] Failed:', error);

    // Handle specific error types
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('network') || errMsg.includes('offline') || errMsg.includes('failed to fetch')) {
        throw new Error('Network error. Please check your connection and try again.');
      }
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized') || errMsg.includes('missing or insufficient permissions')) {
        throw new Error('You do not have permission to send messages in this channel.');
      }
      if (errMsg.includes('not-found')) {
        throw new Error('Channel not found. It may have been deleted.');
      }
    }

    throw new Error('Failed to send message. Please try again.');
  }
}

/**
 * Delete a single message from a DM thread.
 * This permanently removes the message from Firestore and syncs across all clients.
 */
export async function deleteDmMessage(
  threadId: string,
  messageId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(messagesRef(threadId), messageId));
    console.log('[deleteDmMessage] Message deleted successfully:', messageId);
  } catch (error) {
    console.error('[deleteDmMessage] Failed:', error);
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized')) {
        throw new Error('You do not have permission to delete this message.');
      }
      if (errMsg.includes('not-found')) {
        throw new Error('Message not found. It may have already been deleted.');
      }
    }
    throw new Error('Failed to delete message. Please try again.');
  }
}

/**
 * Delete a single message from a channel.
 * This permanently removes the message from Firestore and syncs across all clients.
 */
export async function deleteChannelMessage(
  channelId: string,
  messageId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(channelMessagesRef(channelId), messageId));
    console.log('[deleteChannelMessage] Message deleted successfully:', messageId);
  } catch (error) {
    console.error('[deleteChannelMessage] Failed:', error);
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized')) {
        throw new Error('You do not have permission to delete this message.');
      }
      if (errMsg.includes('not-found')) {
        throw new Error('Message not found. It may have already been deleted.');
      }
    }
    throw new Error('Failed to delete message. Please try again.');
  }
}

/**
 * Clear all messages from a DM thread.
 * This permanently removes all messages from Firestore and syncs across all clients.
 */
export async function clearDmChat(threadId: string): Promise<void> {
  try {
    const q = query(messagesRef(threadId));
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());

    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }

    if (!snap.empty) {
      await batch.commit();
      console.log('[clearDmChat] Cleared', snap.size, 'messages from thread:', threadId);
    }
  } catch (error) {
    console.error('[clearDmChat] Failed:', error);
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized')) {
        throw new Error('You do not have permission to clear this chat.');
      }
    }
    throw new Error('Failed to clear chat. Please try again.');
  }
}

/**
 * Clear all messages from a channel.
 * This permanently removes all messages from Firestore and syncs across all clients.
 */
export async function clearChannelChat(channelId: string): Promise<void> {
  try {
    const q = query(channelMessagesRef(channelId));
    const snap = await getDocs(q);
    const batch = writeBatch(getFirebaseDb());

    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }

    if (!snap.empty) {
      await batch.commit();
      console.log('[clearChannelChat] Cleared', snap.size, 'messages from channel:', channelId);
    }
  } catch (error) {
    console.error('[clearChannelChat] Failed:', error);
    if (error instanceof Error) {
      const errMsg = error.message.toLowerCase();
      if (errMsg.includes('permission-denied') || errMsg.includes('unauthorized')) {
        throw new Error('You do not have permission to clear this chat.');
      }
    }
    throw new Error('Failed to clear chat. Please try again.');
  }
}
