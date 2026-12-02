import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { useTheme } from '../../src/contexts/ThemeContext';
import { spacing, borderRadius, typography } from '../../src/theme';

const mockTasks = [
  {
    id: '1',
    title: 'Review project proposal',
    description: 'Review and approve the mobile app project proposal',
    status: 'in-progress',
    priority: 'high',
    dueDate: 'Oct 15, 2026',
  },
  {
    id: '2',
    title: 'Update documentation',
    description: 'Update the technical documentation for the API',
    status: 'todo',
    priority: 'medium',
    dueDate: 'Oct 18, 2026',
  },
  {
    id: '3',
    title: 'Team meeting preparation',
    description: 'Prepare agenda for weekly team meeting',
    status: 'completed',
    priority: 'low',
    dueDate: 'Oct 10, 2026',
  },
  {
    id: '4',
    title: 'Code review',
    description: 'Review pull requests from the team',
    status: 'todo',
    priority: 'high',
    dueDate: 'Oct 16, 2026',
  },
];

export default function TasksScreen() {
  const { colors } = useTheme();

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return colors.error;
      case 'medium':
        return colors.warning;
      case 'low':
        return colors.success;
      default:
        return colors.textSecondary;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return colors.success;
      case 'in-progress':
        return colors.primary;
      case 'todo':
        return colors.textSecondary;
      default:
        return colors.textSecondary;
    }
  };

  const renderTask = ({ item }: { item: any }) => (
    <View style={[styles.taskItem, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.taskHeader}>
        <Text style={[styles.taskTitle, { color: colors.text }]}>{item.title}</Text>
        <View style={[styles.priorityBadge, { backgroundColor: getPriorityColor(item.priority) + '20' }]}>
          <Text style={[styles.priorityText, { color: getPriorityColor(item.priority) }]}>
            {item.priority.toUpperCase()}
          </Text>
        </View>
      </View>
      <Text style={[styles.taskDescription, { color: colors.textSecondary }]} numberOfLines={2}>
        {item.description}
      </Text>
      <View style={styles.taskFooter}>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '20' }]}>
          <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
            {item.status.replace('-', ' ').toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.dueDate, { color: colors.textSecondary }]}>📅 {item.dueDate}</Text>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={mockTasks}
        renderItem={renderTask}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No tasks yet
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
  taskItem: {
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  taskTitle: {
    ...typography.body,
    fontWeight: '600',
    flex: 1,
    marginRight: spacing.sm,
  },
  priorityBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  priorityText: {
    ...typography.small,
    fontWeight: '600',
  },
  taskDescription: {
    ...typography.caption,
    marginBottom: spacing.md,
  },
  taskFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  statusText: {
    ...typography.small,
    fontWeight: '600',
  },
  dueDate: {
    ...typography.small,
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
