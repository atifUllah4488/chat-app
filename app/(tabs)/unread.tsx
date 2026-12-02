import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Dimensions, useWindowDimensions, Alert, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppDispatch, useAppSelector } from '../../src/store/hooks';
import { setActiveConversation, markAsRead } from '../../src/store/slices/messagesSlice';
import { useTheme } from '../../src/contexts/ThemeContext';
import { useAuth } from '../../src/contexts/AuthContext';
import { useConversations, useUnreadCounts, useMarkAsRead } from '../../src/hooks/useMessaging';
import { spacing, borderRadius, typography } from '../../src/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Space } from '../../src/types/messaging';

export default function UnreadTabScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { colors } = useTheme();
  const { logout, user } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<'all' | 'unread'>('unread');
  const { conversations, loading: conversationsLoading, error: conversationsError } = useConversations();
  const unreadCounts = useUnreadCounts(conversations, user?.id);
  const { markAsRead: markConversationAsRead } = useMarkAsRead();

  // Clear active conversation when viewing the unread list
  useEffect(() => {
    console.log('[UnreadTabScreen] Clearing active conversation on mount');
    dispatch(setActiveConversation(null));
  }, [dispatch]);

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to logout?')) {
        logout();
        router.replace('/login');
      }
    } else {
      Alert.alert(
        'Logout',
        'Are you sure you want to logout?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Logout',
            style: 'destructive',
            onPress: () => {
              logout();
              router.replace('/login');
            },
          },
        ],
      );
    }
  };

  const isSmallScreen = width < 375;
  const isMediumScreen = width >= 768 && width <= 1024;
  const isLargeScreen = width > 1024;

  // Generate avatar colors based on conversation name
  const getAvatarColors = (name: string): string[] => {
    const colors = ['#FFD93D', '#6BCB77', '#128C7E', '#25D366', '#5C6BC0', '#7986CB', '#8D6E63', '#A1887F', '#26A69A', '#4DB6AC'];
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return [colors[hash % colors.length], colors[(hash + 1) % colors.length]];
  };

  const getInitials = (name: string): string => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const formatTime = (timestamp: string | any) => {
    // Handle Firestore Timestamp objects
    let date: Date;
    if (timestamp && typeof timestamp === 'object' && 'toDate' in timestamp) {
      date = timestamp.toDate();
    } else if (typeof timestamp === 'string') {
      date = new Date(timestamp);
    } else if (typeof timestamp === 'number') {
      date = new Date(timestamp);
    } else {
      date = new Date();
    }

    // Check for invalid date
    if (isNaN(date.getTime())) {
      return '';
    }

    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const filteredConversations = conversations.filter(conv => {
    if (filter === 'unread') {
      return (unreadCounts[conv.id] || 0) > 0;
    }
    return true;
  });

  const totalUnread = Object.values(unreadCounts).reduce((sum, count) => sum + count, 0);

  const renderConversation = ({ item }: { item: Space }) => {
    const avatarColors = getAvatarColors(item.name);
    const initials = getInitials(item.name);
    const unreadCount = unreadCounts[item.id] || 0;

    const handlePress = async () => {
      // Set active conversation in Redux
      dispatch(setActiveConversation(item.id));
      // Mark messages as read in Firestore and update timestamp
      await markConversationAsRead(item);
      // Navigate to conversation
      router.push(`/${item.id}`);
    };

    return (
      <TouchableOpacity
        style={[
          styles.conversationItem,
          { backgroundColor: colors.background },
        ]}
        onPress={handlePress}
      >
        <View style={[styles.avatarContainer, { backgroundColor: avatarColors[0], width: isSmallScreen ? 48 : 56, height: isSmallScreen ? 48 : 56, borderRadius: (isSmallScreen ? 48 : 56) / 2 }]}>
          <Text style={[styles.avatarInitials, { fontSize: isSmallScreen ? 18 : 20 }]}>{initials}</Text>
        </View>
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={[styles.conversationName, { color: colors.text, fontSize: isSmallScreen ? 14 : 16 }]}>{item.name}</Text>
            <Text style={[styles.conversationTime, { color: colors.success, fontSize: isSmallScreen ? 11 : 12 }]}>
              {item.type === 'dm' ? 'DM' : 'Channel'}
            </Text>
          </View>
          <View style={styles.conversationFooter}>
            <View style={styles.messagePreview}>
              <Text
                style={[styles.conversationMessage, { color: colors.textSecondary, fontSize: isSmallScreen ? 12 : 14 }]}
                numberOfLines={1}
              >
                {item.description || item.type === 'dm' ? 'Direct message' : 'Workspace channel'}
              </Text>
            </View>
            {unreadCount > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.accent }]}>
                <Text style={styles.unreadCount}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>WhatsApp</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity onPress={handleLogout}>
            <Text style={[styles.headerIcon, { color: colors.textSecondary }]}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[
        styles.filterContainer,
        isMediumScreen && styles.filterContainerMedium,
        isLargeScreen && styles.filterContainerLarge
      ]}>
        <TouchableOpacity
          style={[
            styles.filterChip,
            {
              backgroundColor: filter === 'all' ? colors.accent : colors.surface,
              flex: 1,
            },
          ]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, { color: filter === 'all' ? colors.success : colors.textSecondary }]}>
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterChip,
            {
              backgroundColor: filter === 'unread' ? colors.accent : colors.surface,
              flex: 1,
            },
          ]}
          onPress={() => setFilter('unread')}
        >
          <Text style={[styles.filterText, { color: filter === 'unread' ? colors.success : colors.textSecondary }]}>
            Unread {totalUnread}
          </Text>
        </TouchableOpacity>
      </View>

      {conversationsLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading conversations...
          </Text>
        </View>
      ) : conversationsError ? (
        <View style={styles.errorContainer}>
          <Text style={[styles.errorText, { color: colors.error }]}>
            Failed to load conversations
          </Text>
          <Text style={[styles.errorDetail, { color: colors.textSecondary }]}>
            {conversationsError.message}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredConversations}
          renderItem={renderConversation}
          keyExtractor={item => item.id}
          contentContainerStyle={[
            styles.list,
            isMediumScreen && styles.listMedium,
            isLargeScreen && styles.listLarge
          ]}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No unread messages
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerTitle: {
    ...typography.h3,
    fontWeight: 'bold',
  },
  headerIcons: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  headerIcon: {
    fontSize: 24,
  },
  filterContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterContainerMedium: {
    paddingHorizontal: 16,
  },
  filterContainerLarge: {
    maxWidth: 600,
    alignSelf: 'center',
  },
  filterChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: {
    ...typography.caption,
    fontWeight: '600',
  },
  list: {
    paddingBottom: 20,
  },
  listMedium: {
    paddingHorizontal: 16,
  },
  listLarge: {
    maxWidth: 600,
    alignSelf: 'center',
  },
  conversationItem: {
    flexDirection: 'row',
    padding: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  avatarContainer: {
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  avatarIcon: {
  },
  conversationContent: {
    flex: 1,
    justifyContent: 'center',
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  conversationName: {
    fontWeight: '600',
    flex: 1,
  },
  conversationTime: {
  },
  conversationFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  messagePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.sm,
  },
  photoIcon: {
    marginRight: spacing.xs,
  },
  conversationMessage: {
    flex: 1,
  },
  unreadBadge: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  emptyText: {
    ...typography.body,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  loadingText: {
    ...typography.body,
    marginTop: spacing.md,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  errorText: {
    ...typography.body,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  errorDetail: {
    ...typography.caption,
    textAlign: 'center',
  },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  bottomNavMedium: {
    paddingHorizontal: 16,
  },
  bottomNavLarge: {
    maxWidth: 600,
    alignSelf: 'center',
  },
  navItem: {
    alignItems: 'center',
  },
  navIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  navIcon: {
    fontSize: 24,
  },
  navBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  navBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  navLabel: {
    ...typography.small,
    marginTop: spacing.xs,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    bottom: 90,
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  fabIcon: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
  },
});
