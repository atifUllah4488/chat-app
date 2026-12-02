export type NotificationType = 'message' | 'dm' | 'channel' | 'system';

export interface DeviceToken {
  token: string;
  platform: 'ios' | 'android' | 'web';
  createdAt: string;
  updatedAt: string;
  active: boolean;
}

export interface NotificationData {
  type: NotificationType;
  title: string;
  body: string;
  threadId?: string;
  channelId?: string;
  senderId?: string;
  senderName?: string;
  messageId?: string;
  tenantId?: string;
}
