import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { useTheme } from '../../src/contexts/ThemeContext';
import { spacing, borderRadius, typography } from '../../src/theme';

const mockNotifications = [
  {
    id: '1',
    title: 'New message',
    body: 'You have a new message from Project Team',
    timestamp: Date.now() - 300000,
    read: false,
    type: 'message',
  },
  {
    id: '2',
    title: 'Task assigned',
    body: 'You have been assigned to "Code Review"',
    timestamp: Date.now() - 3600000,
    read: false,
    type: 'task',
  },
  {
    id: '3',
    title: 'Document shared',
    body: 'Sarah shared a document with you',
    timestamp: Date.now() - 86400000,
    read: true,
    type: 'document',
  },
  {
    id: '4',
    title: 'System update',
    body: 'The system will be maintained on Sunday',
    timestamp: Date.now() - 172800000,
    read: true,
    type: 'system',
  },
];

export default function NotificationsScreen() {
  const { colors } = useTheme();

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

    const now = Date.now();
    const diff = now - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  const getIcon = (type: string) => {
    const icons: Record<string, string> = {
      message: '💬',
      task: '✅',
      document: '📄',
      system: '⚙️',
    };
    return icons[type] || '🔔';
  };

  const renderNotification = ({ item }: { item: any }) => (
    <View
      style={[
        styles.notificationItem,
        { backgroundColor: colors.surface, borderColor: colors.border },
        !item.read && { backgroundColor: colors.primary + '10' },
      ]}
    >
      <Text style={styles.notificationIcon}>{getIcon(item.type)}</Text>
      <View style={styles.notificationContent}>
        <Text style={[styles.notificationTitle, { color: colors.text }]}>{item.title}</Text>
        <Text style={[styles.notificationBody, { color: colors.textSecondary }]} numberOfLines={2}>
          {item.body}
        </Text>
        <Text style={[styles.notificationTime, { color: colors.textSecondary }]}>
          {formatTime(item.timestamp)}
        </Text>
      </View>
      {!item.read && (
        <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={mockNotifications}
        renderItem={renderNotification}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No notifications yet
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    padding: spacing.md,
  },
  notificationItem: {
    flexDirection: 'row',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
  },
  notificationIcon: {
    fontSize: 32,
    marginRight: spacing.md,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    ...typography.body,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  notificationBody: {
    ...typography.caption,
    marginBottom: spacing.xs,
  },
  notificationTime: {
    ...typography.small,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: spacing.sm,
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
});
