import AsyncStorage from '@react-native-async-storage/async-storage';

const LAST_READ_KEY = 'codsyn-last-read-timestamps';

export async function getLastReadTimestamps(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(LAST_READ_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function setLastReadTimestamp(spaceId: string, timestamp: string): Promise<void> {
  try {
    const timestamps = await getLastReadTimestamps();
    timestamps[spaceId] = timestamp;
    await AsyncStorage.setItem(LAST_READ_KEY, JSON.stringify(timestamps));
  } catch (error) {
    console.error('[unreadStorage] Failed to set last read timestamp:', error);
  }
}

export async function setAllMessagesRead(): Promise<void> {
  try {
    const timestamps = await getLastReadTimestamps();
    timestamps.__all__ = new Date().toISOString();
    await AsyncStorage.setItem(LAST_READ_KEY, JSON.stringify(timestamps));
  } catch (error) {
    console.error('[unreadStorage] Failed to set all messages read:', error);
  }
}

export function isIncomingMessage(message: any, userId: string): boolean {
  if (message.senderId) return message.senderId !== userId;
  return message.self !== true;
}
