export type SpaceType = 'channel' | 'dm';

export type Space = {
  id: string;
  name: string;
  type: SpaceType;
  description?: string;
  createdAt: string;
  /** Channel members — only these users can see the channel */
  memberIds?: string[];
  /** User id who created the channel */
  createdBy?: string;
  /** Organisation tenant id for shared channels */
  tenantId?: string;
  /** DM peer user id */
  participantId?: string;
  /** Shared DM thread key for both participants */
  threadId?: string;
};

export type MessageReaction = {
  emoji: string;
  userId: string;
};

export type MessageDeliveryStatus = 'sent' | 'delivered' | 'read';

export type SpaceMessage = {
  id: string;
  spaceId: string;
  author: string;
  text: string;
  time: string;
  /** ISO date or datetime for grouping messages by day */
  createdAt?: string;
  self?: boolean;
  senderId?: string;
  /** Reply in thread — points to the root message id */
  parentMessageId?: string | null;
  attachments?: SpaceAttachment[];
  reactions?: MessageReaction[];
  starred?: boolean;
  pinned?: boolean;
  /** WhatsApp-style delivery status for sender's messages */
  deliveryStatus?: MessageDeliveryStatus;
  /** Timestamp when message was delivered to recipient */
  deliveredAt?: string;
  /** Timestamp when message was read by recipient */
  readAt?: string;
  /** Voice message data */
  voiceMessage?: {
    uri: string;
    duration: number;
  };
};

export type SpaceAttachment = {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
};

export type SupportThreadDoc = {
  participantIds: string[];
  participantMeta: Record<
    string,
    { name: string; description?: string; orgName?: string }
  >;
  tenantId?: string;
  createdAt: string;
  updatedAt: string;
  welcomeSent?: boolean;
};
