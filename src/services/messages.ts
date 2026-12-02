// Messages service interface for future backend integration
// This is a placeholder that will be replaced with actual message handling

import { Message, Conversation } from '../store/slices/messagesSlice';

export interface MessagesService {
  getConversations: () => Promise<Conversation[]>;
  getMessages: (conversationId: string) => Promise<Message[]>;
  sendMessage: (conversationId: string, text: string, attachment?: any) => Promise<Message>;
  markAsRead: (conversationId: string, messageId: string) => Promise<void>;
  onNewMessage: (callback: (message: Message) => void) => () => void;
  onTypingStatus: (conversationId: string, callback: (isTyping: boolean) => void) => () => void;
}

class MockMessagesService implements MessagesService {
  async getConversations(): Promise<Conversation[]> {
    // Mock implementation - replace with backend calls
    return [];
  }

  async getMessages(conversationId: string): Promise<Message[]> {
    // Mock implementation - replace with backend calls
    return [];
  }

  async sendMessage(conversationId: string, text: string, attachment?: any): Promise<Message> {
    // Mock implementation - replace with backend calls
    throw new Error('Messages service not connected yet');
  }

  async markAsRead(conversationId: string, messageId: string): Promise<void> {
    // Mock implementation - replace with backend calls
  }

  onNewMessage(callback: (message: Message) => void): () => void {
    // Mock implementation - replace with Socket.IO or real-time listener
    return () => {};
  }

  onTypingStatus(conversationId: string, callback: (isTyping: boolean) => void): () => void {
    // Mock implementation - replace with Socket.IO or real-time listener
    return () => {};
  }
}

export const messagesService = new MockMessagesService();
