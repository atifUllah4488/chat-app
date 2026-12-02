// /*
// // Notifications service - delegates to push notification service
// import {
//   requestNotificationPermissions,
//   getExpoPushToken,
//   registerDeviceToken,
//   removeDeviceToken,
//   addNotificationResponseListener,
//   addNotificationReceivedListener,
//   parseNotificationData,
// } from './pushNotifications';
// import type { NotificationData } from '../types/notifications';

// export interface Notification {
//   id: string;
//   title: string;
//   body: string;
//   timestamp: number;
//   read: boolean;
//   type: 'message' | 'document' | 'task' | 'system';
// }

// export interface NotificationsService {
//   getNotifications: () => Promise<Notification[]>;
//   markAsRead: (notificationId: string) => Promise<void>;
//   registerForPushNotifications: (userId: string) => Promise<string | null>;
//   onNotification: (callback: (data: NotificationData) => void) => () => void;
// }

// class PushNotificationsService implements NotificationsService {
//   async getNotifications(): Promise<Notification[]> {
//     // In-app notifications could be fetched from Firestore in future
//     return [];
//   }

//   async markAsRead(notificationId: string): Promise<void> {
//     // Mark notification as read in Firestore (future implementation)
//   }

//   async registerForPushNotifications(userId: string): Promise<string | null> {
//     try {
//       const hasPermission = await requestNotificationPermissions();
//       if (!hasPermission) {
//         return null;
//       }

//       const token = await getExpoPushToken();
//       if (!token) {
//         return null;
//       }

//       await registerDeviceToken(userId, token);
//       return token;
//     } catch (error) {
//       console.error('[NotificationsService] Failed to register push notifications:', error);
//       return null;
//     }
//   }

//   onNotification(callback: (data: NotificationData) => void): () => void {
//     // Listen for notification taps
//     const responseUnsubscribe = addNotificationResponseListener((response) => {
//       const data = parseNotificationData(response);
//       if (data) {
//         callback(data);
//       }
//     });

//     // Listen for foreground notifications
//     const receivedUnsubscribe = addNotificationReceivedListener((notification) => {
//       const data = parseNotificationData({ notification } as any);
//       if (data) {
//         callback(data);
//       }
//     });

//     return () => {
//       responseUnsubscribe();
//       receivedUnsubscribe();
//     };
//   }
// }

// export const notificationsService = new PushNotificationsService();
// */

// Placeholder exports to maintain API
export interface Notification {
  id: string;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
  type: 'message' | 'document' | 'task' | 'system';
}

export interface NotificationsService {
  getNotifications: () => Promise<Notification[]>;
  markAsRead: (notificationId: string) => Promise<void>;
  registerForPushNotifications: (userId: string) => Promise<string | null>;
  onNotification: (callback: (data: any) => void) => () => void;
}

class PushNotificationsService implements NotificationsService {
  async getNotifications(): Promise<Notification[]> {
    return [];
  }

  async markAsRead(_notificationId: string): Promise<void> {
    // Disabled
  }

  async registerForPushNotifications(_userId: string): Promise<string | null> {
    return null;
  }

  onNotification(_callback: (data: any) => void): () => void {
    return () => {};
  }
}

export const notificationsService = new PushNotificationsService();
