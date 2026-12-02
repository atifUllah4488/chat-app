import { useEffect, useState, useCallback } from 'react';
import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useAppSelector } from '../store/hooks';
import {
  subscribeSupportThreadsForUser,
  subscribeSupportMessages,
  subscribeChannelsForMember,
  subscribeChannelMessages,
  markDmMessagesAsRead,
  markChannelMessagesAsRead,
  markDmMessagesAsDelivered,
  markChannelMessagesAsDelivered,
} from '../services/messagingFirestore';
import { getLastReadTimestamps, setLastReadTimestamp, setAllMessagesRead, isIncomingMessage } from '../services/unreadStorage';
import type { Space, SpaceMessage } from '../types/messaging';

/**
 * Hook to subscribe to all conversations (DMs and channels) for the current user.
 * Uses separate state slices to prevent race conditions (matching web ERP pattern).
 */
export function useConversations() {
  const { user } = useAuth();
  const [fsChannels, setFsChannels] = useState<Space[]>([]);
  const [fsDms, setFsDms] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Combined conversations (matching web ERP logic)
  const conversations = React.useMemo(() => {
    const combined = [...fsChannels, ...fsDms];
    // Deduplicate by ID
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const deduped = combined.filter((space) => {
      if (seenIds.has(space.id)) return false;
      seenIds.add(space.id);
      // For channels, also deduplicate by name (case-insensitive)
      if (space.type === 'channel') {
        const nameLower = space.name.toLowerCase();
        if (seenNames.has(nameLower)) return false;
        seenNames.add(nameLower);
      }
      // Filter out CODSYN SUPPORT channel for admin and HR (matching web ERP)
      if (space.type === 'channel' && space.name.toLowerCase() === 'codsyn support') {
        return false;
      }
      return true;
    });
    return deduped.sort((a, b) => a.name.localeCompare(b.name));
  }, [fsChannels, fsDms]);

  useEffect(() => {
    if (!user) {
      setFsChannels([]);
      setFsDms([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribes: (() => void)[] = [];

    // Subscribe to support chat threads (DMs) - separate state
    const dmUnsubscribe = subscribeSupportThreadsForUser(
      user.id,
      (spaces) => {
        console.log('[useConversations] DM spaces received:', spaces.length);
        setFsDms(spaces);
        setLoading(false);
      },
      (err) => {
        console.error('[useConversations] DM subscription error:', err);
        setError(err);
        setLoading(false);
      },
    );
    unsubscribes.push(dmUnsubscribe);

    // Subscribe to workspace channels if user has a tenant - separate state
    if (user.tenantId) {
      const channelUnsubscribe = subscribeChannelsForMember(
        user.tenantId,
        user.id,
        (channels) => {
          console.log('[useConversations] Channel spaces received:', channels.length);
          setFsChannels(channels);
          setLoading(false);
        },
        (err) => {
          console.error('[useConversations] Channel subscription error:', err);
          setError(err);
          setLoading(false);
        },
      );
      unsubscribes.push(channelUnsubscribe);
    } else {
      setLoading(false);
    }

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [user]);

  return { conversations, loading, error };
}

/**
 * Hook to subscribe to messages for a specific conversation.
 * Marks messages as delivered when user loads them (matching web ERP behavior).
 */
export function useMessages(space: Space | null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<SpaceMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!space) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let unsubscribe: (() => void) | null = null;

    if (space.type === 'dm' && space.threadId) {
      unsubscribe = subscribeSupportMessages(
        space.threadId,
        (msgs) => {
          console.log('[useMessages] DM messages received:', msgs.length);
          // Mark messages as delivered when user comes online (matching web ERP)
          if (user && space.threadId) {
            void markDmMessagesAsDelivered(space.threadId, user.id);
          }
          setMessages(msgs);
          setLoading(false);
        },
        (err) => {
          console.error('[useMessages] DM messages subscription error:', err);
          setError(err);
          setLoading(false);
        },
      );
    } else if (space.type === 'channel') {
      unsubscribe = subscribeChannelMessages(
        space.id,
        (msgs) => {
          console.log('[useMessages] Channel messages received:', msgs.length);
          // Mark messages as delivered when user comes online (matching web ERP)
          if (user) {
            void markChannelMessagesAsDelivered(space.id, user.id);
          }
          setMessages(msgs);
          setLoading(false);
        },
        (err) => {
          console.error('[useMessages] Channel messages subscription error:', err);
          setError(err);
          setLoading(false);
        },
      );
    } else {
      setLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [space, user]);

  return { messages, loading, error };
}

/**
 * Calculate unread count for a space using timestamp comparison (matching web ERP).
 * Unread = incoming messages where createdAt > lastReadTimestamp
 */
export function useUnreadCount(space: Space | null, currentUserId: string | undefined): number {
  const { messages } = useMessages(space);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!currentUserId || !space) {
      setUnreadCount(0);
      return;
    }

    const calculateUnread = async () => {
      try {
        const timestamps = await getLastReadTimestamps();
        const resourceId = space.type === 'dm' ? space.threadId : space.id;
        const lastRead = resourceId ? (timestamps[resourceId] || timestamps.__all__ || '0') : timestamps.__all__ || '0';
        
        const unread = messages.filter(
          (msg) => isIncomingMessage(msg, currentUserId) && msg.createdAt && msg.createdAt > lastRead
        ).length;
        
        setUnreadCount(unread);
      } catch (error) {
        console.error('[useUnreadCount] Failed to calculate unread:', error);
      }
    };

    calculateUnread();
  }, [messages, space, currentUserId]);

  return unreadCount;
}

/**
 * Calculate unread counts for all conversations in real-time.
 * This listens to messages for each space and counts unread incoming messages.
 * Messages in the currently active conversation are automatically marked as read.
 */
export function useUnreadCounts(spaces: Space[], currentUserId: string | undefined): Record<string, number> {
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const activeConversationId = useAppSelector((state) => state.messages.activeConversation);

  useEffect(() => {
    if (!currentUserId || spaces.length === 0) {
      setUnreadCounts({});
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribes: (() => void)[] = [];

    // Subscribe to messages for each space to calculate unread counts
    spaces.forEach((space) => {
      let unsubscribe: (() => void) | null = null;

      if (space.type === 'dm' && space.threadId) {
        unsubscribe = subscribeSupportMessages(
          space.threadId,
          (messages) => {
            // If this is the active conversation, automatically mark unread messages as read
            if (activeConversationId === space.id) {
              // Mark incoming messages as read when conversation is active
              const unreadMessages = messages.filter(
                (msg) => isIncomingMessage(msg, currentUserId) && (msg.deliveryStatus === 'sent' || msg.deliveryStatus === 'delivered')
              );
              if (unreadMessages.length > 0) {
                console.log('[useUnreadCounts] Auto-marking active conversation messages as read:', space.id);
                void markDmMessagesAsRead(space.threadId!, currentUserId);
              }
              setUnreadCounts((prev) => ({ ...prev, [space.id]: 0 }));
            } else {
              // Count unread messages for inactive conversations
              const unread = messages.filter(
                (msg) => isIncomingMessage(msg, currentUserId) && msg.deliveryStatus !== 'read'
              ).length;
              setUnreadCounts((prev) => ({ ...prev, [space.id]: unread }));
            }
          },
          (err) => {
            console.error('[useUnreadCounts] DM subscription error:', err);
          },
        );
      } else if (space.type === 'channel') {
        unsubscribe = subscribeChannelMessages(
          space.id,
          (messages) => {
            // If this is the active conversation, automatically mark unread messages as read
            if (activeConversationId === space.id) {
              // Mark incoming messages as read when conversation is active
              const unreadMessages = messages.filter(
                (msg) => isIncomingMessage(msg, currentUserId) && (msg.deliveryStatus === 'sent' || msg.deliveryStatus === 'delivered')
              );
              if (unreadMessages.length > 0) {
                console.log('[useUnreadCounts] Auto-marking active channel messages as read:', space.id);
                void markChannelMessagesAsRead(space.id, currentUserId);
              }
              setUnreadCounts((prev) => ({ ...prev, [space.id]: 0 }));
            } else {
              // Count unread messages for inactive conversations
              const unread = messages.filter(
                (msg) => isIncomingMessage(msg, currentUserId) && msg.deliveryStatus !== 'read'
              ).length;
              setUnreadCounts((prev) => ({ ...prev, [space.id]: unread }));
            }
          },
          (err) => {
            console.error('[useUnreadCounts] Channel subscription error:', err);
          },
        );
      }

      if (unsubscribe) {
        unsubscribes.push(unsubscribe);
      }
    });

    setLoading(false);

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [spaces, currentUserId, activeConversationId]);

  return unreadCounts;
}

/**
 * Mark all messages in a space as read for the current user.
 * This performs a Firestore write operation and updates last-read timestamp.
 */
export function useMarkAsRead() {
  const { user } = useAuth();

  const markAsRead = useCallback(
    async (space: Space) => {
      if (!user) return;

      try {
        // Update Firestore delivery status
        if (space.type === 'dm' && space.threadId) {
          console.log('[useMarkAsRead] Marking DM messages as read:', space.threadId);
          await markDmMessagesAsRead(space.threadId, user.id);
        } else if (space.type === 'channel') {
          console.log('[useMarkAsRead] Marking channel messages as read:', space.id);
          await markChannelMessagesAsRead(space.id, user.id);
        }

        // Update last-read timestamp (matching web ERP behavior)
        const resourceId = space.type === 'dm' ? space.threadId : space.id;
        if (resourceId) {
          await setLastReadTimestamp(resourceId, new Date().toISOString());
        }
      } catch (error) {
        console.error('[useMarkAsRead] Failed:', error);
      }
    },
    [user]
  );

  return { markAsRead };
}
