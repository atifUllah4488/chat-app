import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useTheme } from '../../src/contexts/ThemeContext';
import { spacing } from '../../src/theme';

export default function TabsLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          display: 'none',
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Chats',
          tabBarIcon: ({ color }) => (
            <TabIcon name="message" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="unread"
        options={{
          title: 'Unread',
          tabBarIcon: ({ color }) => (
            <TabIcon name="unread" color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

function TabIcon({ name, color }: { name: string; color: any }) {
  // Simple text-based icons for now - can be replaced with react-native-vector-icons
  const icons: Record<string, string> = {
    message: '💬',
    unread: '📩',
  };

  return <Text style={{ fontSize: 24, color: String(color) }}>{icons[name] || '•'}</Text>;
}
