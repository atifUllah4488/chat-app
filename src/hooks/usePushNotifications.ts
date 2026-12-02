// /*
// import { useEffect, useRef } from 'react';
// import { useRouter } from 'expo-router';
// import * as Notifications from 'expo-notifications';
// import { Platform } from 'react-native';
// import { useAuth } from '../contexts/AuthContext';
// import {
//   requestNotificationPermissions,
//   getExpoPushToken,
//   registerDeviceToken,
//   removeDeviceToken,
//   addNotificationResponseListener,
//   addNotificationReceivedListener,
//   parseNotificationData,
// } from '../services/pushNotifications';

// /**
//  * Hook to set up push notifications for the authenticated user
//  * Handles permission requests, token registration, and notification tap handling
//  */
// export function usePushNotifications() {
//   const { user } = useAuth();
//   const router = useRouter();
//   const currentTokenRef = useRef<string | null>(null);

//   useEffect(() => {
//     if (!user) {
//       // Clean up token when user logs out
//       if (currentTokenRef.current) {
//         void removeDeviceToken(user.id, currentTokenRef.current);
//         currentTokenRef.current = null;
//       }
//       return;
//     }

//     let isMounted = true;
//     let tokenRefreshUnsubscribe: (() => void) | null = null;
//     let responseUnsubscribe: (() => void) | null = null;
//     let receivedUnsubscribe: (() => void) | null = null;

//     async function setupNotifications() {
//       try {
//         // Request permissions
//         const hasPermission = await requestNotificationPermissions();
//         if (!hasPermission) {
//           console.log('[usePushNotifications] No notification permission');
//           return;
//         }

//         // Get Expo Push Token
//         const token = await getExpoPushToken();
//         if (!token || !isMounted) {
//           return;
//         }

//         currentTokenRef.current = token;

//         // Register token in Firestore (prevent duplicates)
//         const isRegistered = await registerDeviceToken(user.id, token);
//         if (isRegistered) {
//           console.log('[usePushNotifications] Token already registered, skipping');
//         }

//         // Set up token refresh listener
//         tokenRefreshUnsubscribe = Notifications.addPushTokenListener(async (event) => {
//           if (!isMounted || !user) return;
//           console.log('[usePushNotifications] Token refreshed:', event.data.substring(0, 20) + '...');

//           const newToken = event.data;
//           if (currentTokenRef.current && currentTokenRef.current !== newToken) {
//             await removeDeviceToken(user.id, currentTokenRef.current);
//           }
//           await registerDeviceToken(user.id, newToken);
//           currentTokenRef.current = newToken;
//         });

//         // Set up notification response listener (tap handling)
//         responseUnsubscribe = addNotificationResponseListener((response) => {
//           if (!isMounted) return;
//           console.log('[usePushNotifications] Notification tapped:', response);

//           const notificationData = parseNotificationData(response);
//           if (!notificationData) return;

//           handleNotificationTap(notificationData);
//         });

//         // Set up notification received listener (foreground handling)
//         receivedUnsubscribe = addNotificationReceivedListener((notification) => {
//           if (!isMounted) return;
//           console.log('[usePushNotifications] Notification received in foreground:', notification);
//           // Could show in-app banner here in future
//         });

//       } catch (error) {
//         console.error('[usePushNotifications] Failed to setup notifications:', error);
//       }
//     }

//     void setupNotifications();

//     return () => {
//       isMounted = false;
//       tokenRefreshUnsubscribe?.();
//       responseUnsubscribe?.();
//       receivedUnsubscribe?.();
//     };
//   }, [user]);

//   function handleNotificationTap(data: { threadId?: string; channelId?: string }) {
//     // Navigate to the appropriate conversation
//     if (data.threadId) {
//       // DM conversation
//       router.push(`/${data.threadId}`);
//     } else if (data.channelId) {
//       // Channel conversation
//       router.push(`/${data.channelId}`);
//     }
//   }
// }
// */

// Placeholder export to maintain API
export function usePushNotifications() {
  // Push notifications are disabled
}
