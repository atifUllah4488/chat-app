import { Stack } from 'expo-router';
import { Provider } from 'react-redux';
import { store } from '../src/store';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { AuthProvider } from '../src/contexts/AuthContext';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
// import { usePushNotifications } from '../src/hooks/usePushNotifications';

function RootLayoutContent() {
  // Initialize push notifications
  // usePushNotifications();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="messages/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <AuthProvider>
          <StatusBar style="auto" />
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
            <RootLayoutContent />
          </SafeAreaView>
        </AuthProvider>
      </ThemeProvider>
    </Provider>
  );
}
