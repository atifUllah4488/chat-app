import { Message } from '../store/slices/messagesSlice';

export const mockMessages: Record<string, Message[]> = {
  '1': [
    {
      id: '1-1',
      conversationId: '1',
      senderId: 'user2',
      senderName: 'John',
      text: 'Hey team, how is the project going?',
      timestamp: Date.now() - 3600000,
      status: 'read',
      type: 'text',
    },
    {
      id: '1-2',
      conversationId: '1',
      senderId: 'user1',
      senderName: 'You',
      text: 'We are making good progress on the mobile app',
      timestamp: Date.now() - 3000000,
      status: 'read',
      type: 'text',
    },
    {
      id: '1-3',
      conversationId: '1',
      senderId: 'user2',
      senderName: 'John',
      text: 'Let me check the latest update',
      timestamp: Date.now() - 300000,
      status: 'delivered',
      type: 'text',
    },
  ],
  '2': [
    {
      id: '2-1',
      conversationId: '2',
      senderId: 'user3',
      senderName: 'Sarah Johnson',
      text: 'The document is ready for review',
      timestamp: Date.now() - 3600000,
      status: 'delivered',
      type: 'text',
    },
  ],
  '3': [
    {
      id: '3-1',
      conversationId: '3',
      senderId: 'hr',
      senderName: 'HR Department',
      text: 'Your leave request has been approved',
      timestamp: Date.now() - 86400000,
      status: 'read',
      type: 'text',
    },
  ],
};
