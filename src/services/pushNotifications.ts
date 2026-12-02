// /*
// import * as Notifications from 'expo-notifications';
// import { Platform } from 'react-native';
// import { doc, setDoc, getDoc, deleteDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
// import { getFirebaseDb } from '../lib/firebase';
// import { COLLECTIONS } from './collections';
// import type { DeviceToken, NotificationData } from '../types/notifications';

// /**
//  * Configure notification behavior
//  */
// Notifications.setNotificationHandler({
//   handleNotification: async () => ({
//     shouldShowAlert: true,
//     shouldPlaySound: true,
//     shouldSetBadge: true,
//   }),
// });

// /**
//  * Request notification permissions from the user
//  */
// export async function requestNotificationPermissions(): Promise<boolean> {
//   try {
//     const { status: existingStatus } = await Notifications.getPermissionsAsync();
//     let finalStatus = existingStatus;

//     if (existingStatus !== 'granted') {
//       const { status } = await Notifications.requestPermissionsAsync();
//       finalStatus = status;
//     }

//     if (finalStatus !== 'granted') {
//       console.log('[PushNotifications] Notification permission denied');
//       return false;
//     }

//     console.log('[PushNotifications] Notification permission granted');
//     return true;
//   } catch (error) {
//     console.error('[PushNotifications] Failed to request permissions:', error);
//     return false;
//   }
// }

// /**
//  * Get the current Expo Push Token for this device
//  */
// export async function getExpoPushToken(): Promise<string | null> {
//   try {
//     const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
//     if (!projectId) {
//       console.error('[PushNotifications] Firebase project ID not configured');
//       return null;
//     }

//     const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
//     const token = tokenData.data;
//     console.log('[PushNotifications] Expo Push Token obtained:', token.substring(0, 20) + '...');
//     return token;
//   } catch (error) {
//     console.error('[PushNotifications] Failed to get Expo Push Token:', error);
//     return null;
//   }
// }

// /**
//  * Register device token in Firestore for a user
//  */
// export async function registerDeviceToken(userId: string, token: string): Promise<void> {
//   try {
//     const db = getFirebaseDb();
//     const tokenId = token.replace(/[^a-zA-Z0-9]/g, '').substring(0, 50); // Safe document ID
//     const tokenRef = doc(db, COLLECTIONS.userProfiles, userId, 'deviceTokens', tokenId);

//     const platform: 'ios' | 'android' | 'web' = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
//     const now = new Date().toISOString();

//     const tokenData: DeviceToken = {
//       token,
//       platform,
//       createdAt: now,
//       updatedAt: now,
//       active: true,
//     };

//     await setDoc(tokenRef, tokenData, { merge: true });
//     console.log('[PushNotifications] Device token registered for user:', userId);
//   } catch (error) {
//     console.error('[PushNotifications] Failed to register device token:', error);
//     throw error;
//   }
// }

// /**
//  * Remove device token from Firestore
//  */
// export async function removeDeviceToken(userId: string, token: string): Promise<void> {
//   try {
//     const db = getFirebaseDb();
//     const tokenId = token.replace(/[^a-zA-Z0-9]/g, '').substring(0, 50);
//     const tokenRef = doc(db, COLLECTIONS.userProfiles, userId, 'deviceTokens', tokenId);

//     await deleteDoc(tokenRef);
//     console.log('[PushNotifications] Device token removed for user:', userId);
//   } catch (error) {
//     console.error('[PushNotifications] Failed to remove device token:', error);
//     // Don't throw - this is cleanup operation
//   }
// }

// /**
//  * Mark device token as inactive (soft delete)
//  */
// export async function deactivateDeviceToken(userId: string, token: string): Promise<void> {
//   try {
//     const db = getFirebaseDb();
//     const tokenId = token.replace(/[^a-zA-Z0-9]/g, '').substring(0, 50);
//     const tokenRef = doc(db, COLLECTIONS.userProfiles, userId, 'deviceTokens', tokenId);

//     await updateDoc(tokenRef, {
//       active: false,
//       updatedAt: new Date().toISOString(),
//     });
//     console.log('[PushNotifications] Device token deactivated for user:', userId);
//   } catch (error) {
//     console.error('[PushNotifications] Failed to deactivate device token:', error);
//     // Don't throw - this is cleanup operation
//   }
// }

// /**
//  * Update device token (e.g., after token refresh)
//  */
// export async function updateDeviceToken(userId: string, oldToken: string, newToken: string): Promise<void> {
//   try {
//     await removeDeviceToken(userId, oldToken);
//     await registerDeviceToken(userId, newToken);
//     console.log('[PushNotifications] Device token updated for user:', userId);
//   } catch (error) {
//     console.error('[PushNotifications] Failed to update device token:', error);
//     throw error;
//   }
// }

// /**
//  * Check if a token is already registered for a user
//  */
// export async function isTokenRegistered(userId: string, token: string): Promise<boolean> {
//   try {
//     const db = getFirebaseDb();
//     const tokenId = token.replace(/[^a-zA-Z0-9]/g, '').substring(0, 50);
//     const tokenRef = doc(db, COLLECTIONS.userProfiles, userId, 'deviceTokens', tokenId);
//     const snap = await getDoc(tokenRef);

//     if (snap.exists()) {
//       const data = snap.data() as DeviceToken;
//       return data.active === true;
//     }
//     return false;
//   } catch (error) {
//     console.error('[PushNotifications] Failed to check token registration:', error);
//     return false;
//   }
// }

// /**
//  * Set up notification response listener (foreground tap handling)
//  */
// export function addNotificationResponseListener(
//   callback: (response: Notifications.NotificationResponse) => void
// ): () => void {
//   const subscription = Notifications.addNotificationResponseReceivedListener(callback);
//   return () => subscription.remove();
// }

// /**
//  * Set up notification received listener (foreground notification display)
//  */
// export function addNotificationReceivedListener(
//   callback: (notification: Notifications.Notification) => void
// ): () => void {
//   const subscription = Notifications.addNotificationReceivedListener(callback);
//   return () => subscription.remove();
// }

// /**
//  * Parse notification data from notification response
//  */
// export function parseNotificationData(response: Notifications.NotificationResponse): NotificationData | null {
//   try {
//     const data = response.notification.request.content.data as any;

//     return {
//       type: data.type || 'message',
//       title: data.title || '',
//       body: data.body || '',
//       threadId: data.threadId,
//       channelId: data.channelId,
//       senderId: data.senderId,
//       senderName: data.senderName,
//       messageId: data.messageId,
//       tenantId: data.tenantId,
//     };
//   } catch (error) {
//     console.error('[PushNotifications] Failed to parse notification data:', error);
//     return null;
//   }
// }

// /**
//  * Get platform identifier for Firestore
//  */
// export function getPlatform(): 'ios' | 'android' | 'web' {
//   if (Platform.OS === 'ios') return 'ios';
//   if (Platform.OS === 'android') return 'android';
//   return 'web';
// }
// */

// Placeholder exports to maintain API
export async function requestNotificationPermissions(): Promise<boolean> {
  return false;
}

export async function getExpoPushToken(): Promise<string | null> {
  return null;
}

export async function registerDeviceToken(_userId: string, _token: string): Promise<void> {
  // Disabled
}

export async function removeDeviceToken(_userId: string, _token: string): Promise<void> {
  // Disabled
}

export async function deactivateDeviceToken(_userId: string, _token: string): Promise<void> {
  // Disabled
}

export async function updateDeviceToken(_userId: string, _oldToken: string, _newToken: string): Promise<void> {
  // Disabled
}

export async function isTokenRegistered(_userId: string, _token: string): Promise<boolean> {
  return false;
}

export function addNotificationResponseListener(_callback: any): () => void {
  return () => {};
}

export function addNotificationReceivedListener(_callback: any): () => void {
  return () => {};
}

export function parseNotificationData(_response: any): any {
  return null;
}

export function getPlatform(): 'ios' | 'android' | 'web' {
  return 'web';
}
