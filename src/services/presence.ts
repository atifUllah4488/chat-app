// Presence service interface for future real-time status integration
// This is a placeholder that will be replaced with actual presence handling

export interface PresenceService {
  getOnlineStatus: (userId: string) => Promise<boolean>;
  getLastSeen: (userId: string) => Promise<number>;
  onPresenceChange: (userId: string, callback: (isOnline: boolean) => void) => () => void;
  setOnlineStatus: (isOnline: boolean) => Promise<void>;
}

class MockPresenceService implements PresenceService {
  async getOnlineStatus(userId: string): Promise<boolean> {
    // Mock implementation - replace with real-time presence
    return false;
  }

  async getLastSeen(userId: string): Promise<number> {
    // Mock implementation - replace with real-time presence
    return Date.now();
  }

  onPresenceChange(userId: string, callback: (isOnline: boolean) => void): () => void {
    // Mock implementation - replace with Socket.IO or real-time listener
    return () => {};
  }

  async setOnlineStatus(isOnline: boolean): Promise<void> {
    // Mock implementation - replace with real-time presence
  }
}

export const presenceService = new MockPresenceService();
