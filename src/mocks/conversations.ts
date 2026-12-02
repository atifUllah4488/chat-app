import { Conversation } from '../store/slices/messagesSlice';

export const mockConversations: Conversation[] = [
  {
    id: '1',
    name: 'Project Team',
    avatar: undefined,
    lastMessage: 'Let me check the latest update',
    lastMessageTime: Date.now() - 300000,
    unreadCount: 3,
    isOnline: true,
    lastSeen: Date.now(),
  },
  {
    id: '2',
    name: 'Sarah Johnson',
    avatar: undefined,
    lastMessage: 'The document is ready for review',
    lastMessageTime: Date.now() - 3600000,
    unreadCount: 1,
    isOnline: false,
    lastSeen: Date.now() - 7200000,
  },
  {
    id: '3',
    name: 'HR Department',
    avatar: undefined,
    lastMessage: 'Your leave request has been approved',
    lastMessageTime: Date.now() - 86400000,
    unreadCount: 0,
    isOnline: false,
    lastSeen: Date.now() - 90000000,
  },
];
