import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTheme } from '../../src/contexts/ThemeContext';
import { useAppDispatch } from '../../src/store/hooks';
import { setActiveConversation } from '../../src/store/slices/messagesSlice';
import { useConversations, useMessages, useMarkAsRead } from '../../src/hooks/useMessaging';
import { useVoiceRecorder } from '../../src/hooks/useVoiceRecorder';
import { useAudioPlayer } from '../../src/hooks/useAudioPlayer';
import { isIncomingMessage } from '../../src/services/unreadStorage';
import { sendDmMessage, sendChannelMessage, deleteDmMessage, deleteChannelMessage, clearDmChat, clearChannelChat } from '../../src/services/messagingFirestore';
import { uploadFileToStorage, generateVoiceMessagePath } from '../../src/services/storage';
import { spacing, borderRadius, typography } from '../../src/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import EmojiPicker from '../../src/components/EmojiPicker';
import type { Space, SpaceMessage, SpaceAttachment } from '../../src/types/messaging';

const WAVEFORM_BARS = [6, 10, 14, 18, 16, 12, 8, 16, 22, 18, 14, 10, 6, 12, 18, 20, 16, 12, 8, 14, 18, 14, 10, 6, 10, 8, 4];

export default function ChatScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [lastSentTime, setLastSentTime] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const { conversations } = useConversations();
  const { markAsRead } = useMarkAsRead();
  const {
    isRecording,
    isPaused,
    audioUri,
    duration,
    error: recordingError,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
    resetRecording,
  } = useVoiceRecorder();

  const {
    isPlaying: isAudioPlaying,
    currentUri: playingUri,
    position: audioPosition,
    playSound,
    pauseSound,
    stopSound,
  } = useAudioPlayer();

  // Find the space by ID
  const space = conversations.find(c => c.id === id) || null;
  const { messages, loading: messagesLoading } = useMessages(space);

  // Clear active conversation and release audio resources when unmounting
  useEffect(() => {
    return () => {
      console.log('[ChatScreen] Clearing active conversation and stopping audio on unmount');
      dispatch(setActiveConversation(null));
      stopSound();
    };
  }, [dispatch, stopSound]);

  // Generate avatar colors based on conversation name
  const getAvatarColors = (name: string): string[] => {
    const avatarPalette = ['#FFD93D', '#6BCB77', '#128C7E', '#25D366', '#5C6BC0', '#7986CB', '#8D6E63', '#A1887F', '#26A69A', '#4DB6AC'];
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return [avatarPalette[hash % avatarPalette.length], avatarPalette[(hash + 1) % avatarPalette.length]];
  };

  const getInitials = (name: string): string => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Mark messages as read when conversation is opened and when new messages arrive
  useEffect(() => {
    if (space && user) {
      markAsRead(space);
    }
  }, [space, user, markAsRead]);

  // Also mark as read when messages update
  useEffect(() => {
    if (space && user && messages.length > 0) {
      const unreadMessages = messages.filter(
        (msg) => isIncomingMessage(msg, user.id) && (msg.deliveryStatus === 'sent' || msg.deliveryStatus === 'delivered')
      );
      if (unreadMessages.length > 0) {
        console.log('[ChatScreen] Marking unread messages as read:', unreadMessages.length);
        markAsRead(space);
      }
    }
  }, [messages, space, user, markAsRead]);

  const formatTime = (timestamp: string | any) => {
    let date: Date;
    if (timestamp && typeof timestamp === 'object' && 'toDate' in timestamp) {
      date = timestamp.toDate();
    } else if (typeof timestamp === 'string') {
      date = new Date(timestamp);
    } else if (typeof timestamp === 'number') {
      date = new Date(timestamp);
    } else {
      date = new Date();
    }

    if (isNaN(date.getTime())) {
      return '';
    }

    const hours = date.getHours();
    const minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, '0');
    return `${displayHours}:${displayMinutes} ${ampm}`;
  };

  const handleSend = async () => {
    const now = Date.now();
    if (!messageText.trim() || !space || !user || sending) return;

    if (now - lastSentTime < 1000) {
      console.log('[ChatScreen] Preventing duplicate submission');
      return;
    }

    const textToSend = messageText.trim();
    setSending(true);
    setLastSentTime(now);

    try {
      if (space.type === 'dm' && space.threadId) {
        await sendDmMessage(space.threadId, user.id, user.name || 'User', textToSend);
      } else if (space.type === 'channel') {
        await sendChannelMessage(space.id, user.id, user.name || 'User', textToSend);
      }
      setMessageText('');
    } catch (error) {
      console.error('[ChatScreen] Failed to send message:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      Alert.alert('Error', errorMessage);
    } finally {
      setSending(false);
    }
  };

  // SEND VOICE MESSAGE
  const handleSendVoiceMessage = async () => {
    if (!space || !user || sending) return;

    // Stop preview playback before sending
    stopSound();

    let targetUri = audioUri;
    let targetDuration = duration;

    // If still in recording or paused state, finalize it first
    if (isRecording || isPaused) {
      const stopResult = await stopRecording();
      if (!stopResult?.uri) {
        Alert.alert('Error', 'Could not complete audio recording.');
        return;
      }
      targetUri = stopResult.uri;
      targetDuration = stopResult.duration;
    }

    if (!targetUri) {
      Alert.alert('Error', 'No audio recorded to send.');
      return;
    }

    const now = Date.now();
    if (now - lastSentTime < 1000) {
      console.log('[ChatScreen] Preventing duplicate voice submission');
      return;
    }

    setSending(true);
    setLastSentTime(now);

    try {
      const safeDuration = Math.max(1, targetDuration);
      const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const conversationId = space.type === 'dm' ? space.threadId : space.id;
      const tenantId = user.tenantId || space.tenantId || 'general';

      console.log('[ChatScreen] Uploading voice message to Storage...');
      const storagePath = generateVoiceMessagePath(conversationId || '', messageId, tenantId);
      const downloadURL = await uploadFileToStorage(targetUri, storagePath);

      const voiceData = { uri: downloadURL, duration: safeDuration };
      const audioAttachment: SpaceAttachment = {
        id: `satt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: `voice-${Date.now()}.m4a`,
        dataUrl: downloadURL,
        mimeType: 'audio/m4a',
        size: safeDuration * 3000,
        uploadedAt: new Date().toISOString(),
      };

      // Empty text string matches ERP Web requirement:
      // !message.text.trim() && message.attachments?.some(a => a.mimeType.startsWith('audio/'))
      if (space.type === 'dm' && space.threadId) {
        await sendDmMessage(space.threadId, user.id, user.name || 'User', '', voiceData, [audioAttachment]);
      } else if (space.type === 'channel') {
        await sendChannelMessage(space.id, user.id, user.name || 'User', '', voiceData, [audioAttachment]);
      }
      resetRecording();
    } catch (error) {
      console.error('[ChatScreen] Failed to send voice message:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send voice message';
      Alert.alert('Error', errorMessage);
    } finally {
      setSending(false);
    }
  };

  const handleStartVoiceRecording = async () => {
    stopSound();
    const success = await startRecording();
    if (!success) {
      Alert.alert(
        'Microphone Permission Required',
        recordingError || 'Unable to access microphone. Please enable microphone permissions in your settings to record audio.',
      );
    }
  };

  const handleTogglePause = async () => {
    stopSound();
    if (isRecording && !isPaused) {
      await pauseRecording();
    } else if (isPaused) {
      await resumeRecording();
    }
  };

  const handleCancelRecording = () => {
    stopSound();
    cancelRecording();
  };

  // Check if current recording preview is playing
  const isPreviewPlaying = Boolean(
    isAudioPlaying && audioUri && playingUri === audioUri
  );

  const handleTogglePreview = async () => {
    let uriToPlay = audioUri;
    // If paused without audioUri yet, stop to acquire audioUri
    if (!uriToPlay && isPaused) {
      const result = await stopRecording();
      uriToPlay = result?.uri || null;
    }

    if (uriToPlay) {
      if (isPreviewPlaying) {
        pauseSound();
      } else {
        playSound(uriToPlay);
      }
    }
  };

  const handleEmojiSelected = (emoji: string) => {
    setMessageText(prev => prev + emoji);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!space) return;

    Alert.alert(
      'Delete Message',
      'Are you sure you want to delete this message?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              if (space.type === 'dm' && space.threadId) {
                await deleteDmMessage(space.threadId, messageId);
              } else if (space.type === 'channel') {
                await deleteChannelMessage(space.id, messageId);
              }
            } catch (error) {
              console.error('[ChatScreen] Failed to delete message:', error);
              const errorMessage = error instanceof Error ? error.message : 'Failed to delete message';
              Alert.alert('Error', errorMessage);
            }
          },
        },
      ],
    );
  };

  const handleClearChat = async () => {
    if (!space) return;

    Alert.alert(
      'Clear Chat',
      'Do you want to clear the entire chat?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              if (space.type === 'dm' && space.threadId) {
                await clearDmChat(space.threadId);
              } else if (space.type === 'channel') {
                await clearChannelChat(space.id);
              }
            } catch (error) {
              console.error('[ChatScreen] Failed to clear chat:', error);
              const errorMessage = error instanceof Error ? error.message : 'Failed to clear chat';
              Alert.alert('Error', errorMessage);
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  const renderMessage = ({ item }: { item: SpaceMessage }) => {
    const isOwn = item.senderId === user?.id;
    const deliveryIcon = item.deliveryStatus === 'delivered' || item.deliveryStatus === 'read' ? '✓✓' : '✓';
    const deliveryColor = item.deliveryStatus === 'read' ? '#34B7F1' : '#64748B';

    const audioAttachment = item.attachments?.find(a => a.mimeType?.startsWith('audio/'));
    const voiceUri = item.voiceMessage?.uri || audioAttachment?.dataUrl || '';
    const hasAudio = Boolean(voiceUri);
    const isVoiceMessage = hasAudio || (item.text && item.text.startsWith('[Voice Message'));
    const effectiveDuration = item.voiceMessage?.duration || 0;

    const isThisVoicePlaying = Boolean(
      isVoiceMessage && isAudioPlaying && voiceUri && playingUri === voiceUri
    );

    const handlePlayVoice = () => {
      if (voiceUri) {
        if (isThisVoicePlaying) {
          pauseSound();
        } else {
          playSound(voiceUri);
        }
      }
    };

    // Calculate progress ratio for waveform
    const progressRatio = isThisVoicePlaying && effectiveDuration > 0
      ? Math.min(1, (audioPosition / 1000) / effectiveDuration)
      : 0;
    const activeBarsCount = Math.floor(progressRatio * WAVEFORM_BARS.length);
    const displayDuration = formatDuration(
      isThisVoicePlaying ? Math.floor(audioPosition / 1000) : effectiveDuration
    );

    return (
      <TouchableOpacity
        onLongPress={() => handleDeleteMessage(item.id)}
        delayLongPress={500}
        activeOpacity={1}
      >
        <View
          style={[
            styles.messageContainer,
            isOwn ? styles.ownMessage : styles.otherMessage,
          ]}
        >
          {!isOwn && (
            <View style={[styles.messageAvatar, { backgroundColor: colors.success }]}>
              <Text style={styles.avatarInitials}>{item.author[0]}</Text>
            </View>
          )}

          {isVoiceMessage ? (
            /* WhatsApp-style Voice Note Card from screenshot */
            <View
              style={[
                styles.voiceNoteCard,
                { backgroundColor: isOwn ? '#D9FDD3' : '#F0F2F5' },
              ]}
            >
              <View style={styles.voiceNoteTopRow}>
                {/* Play / Pause button */}
                <TouchableOpacity
                  onPress={handlePlayVoice}
                  style={styles.voiceNotePlayBtn}
                  activeOpacity={0.7}
                  accessibilityLabel={isThisVoicePlaying ? 'Pause audio' : 'Play audio'}
                >
                  <Ionicons
                    name={isThisVoicePlaying ? 'pause' : 'play'}
                    size={22}
                    color="#111B21"
                  />
                </TouchableOpacity>

                {/* Waveform & Scrubber */}
                <View style={styles.waveformContainer}>
                  <View style={styles.waveformBarsRow}>
                    {WAVEFORM_BARS.map((barHeight, idx) => {
                      const isPlayed = isThisVoicePlaying && idx <= activeBarsCount;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.waveformBar,
                            {
                              height: barHeight,
                              backgroundColor: isPlayed ? '#34B7F1' : '#94A3B8',
                            },
                          ]}
                        />
                      );
                    })}
                  </View>
                  <View
                    style={[
                      styles.waveformScrubberDot,
                      { left: `${Math.min(94, Math.max(0, progressRatio * 100))}%` },
                    ]}
                  />
                </View>
              </View>

              {/* Bottom Row: Duration on left, Timestamp + checkmarks on right */}
              <View style={styles.voiceNoteBottomRow}>
                <Text style={styles.voiceNoteDurationText}>{displayDuration}</Text>
                <View style={styles.voiceNoteTimeWrapper}>
                  <Text style={styles.voiceNoteTimeText}>
                    {formatTime(item.createdAt || item.time)}
                  </Text>
                  {isOwn && (
                    <Text style={[styles.voiceNoteStatusCheck, { color: deliveryColor }]}>
                      {deliveryIcon}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          ) : (
            /* Standard text message bubble */
            <View
              style={[
                styles.messageBubble,
                {
                  backgroundColor: isOwn ? colors.messageSent : colors.messageReceived,
                },
              ]}
            >
              <Text style={[styles.messageText, { color: isOwn ? '#FFFFFF' : colors.text }]}>
                {item.text}
              </Text>
              <View style={styles.messageFooter}>
                <Text style={[styles.messageTime, { color: isOwn ? '#FFFFFF' : colors.textSecondary }]}>
                  {formatTime(item.createdAt || item.time)}
                </Text>
                {isOwn && (
                  <Text style={[styles.messageStatus, { color: deliveryColor }]}>
                    {deliveryIcon}
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const isVoiceRecordingActive = isRecording || isPaused || Boolean(audioUri);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={[styles.backText, { color: colors.text }]}>←</Text>
        </TouchableOpacity>
        {space && (
          <>
            <View style={[styles.avatarContainer, { backgroundColor: getAvatarColors(space.name)[0] }]}>
              <Text style={styles.avatarInitials}>{getInitials(space.name)}</Text>
            </View>
            <View style={styles.headerContent}>
              <Text style={[styles.headerName, { color: colors.text }]}>{space.name}</Text>
              <Text style={[styles.headerStatus, { color: colors.textSecondary }]}>
                {space.type === 'dm' ? 'Direct message' : 'Workspace channel'}
              </Text>
            </View>
          </>
        )}
        <TouchableOpacity
          onPress={handleClearChat}
          disabled={deleting}
          style={styles.headerIcon}
        >
          <Ionicons
            name="trash-outline"
            size={24}
            color={deleting ? colors.textSecondary : colors.text}
          />
        </TouchableOpacity>
      </View>

      {messagesLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading messages...
          </Text>
        </View>
      ) : (
        <FlatList
          data={messages}
          renderItem={renderMessage}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messagesList}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No messages yet
              </Text>
            </View>
          }
        />
      )}

      {/* INPUT AREA */}
      <View style={[styles.inputContainer, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: insets.bottom }]}>
        {/* Emoji Button */}
        <TouchableOpacity
          style={styles.attachButton}
          onPress={() => setShowEmojiPicker(prev => !prev)}
          disabled={isVoiceRecordingActive}
          accessibilityLabel="Select Emoji"
        >
          <Ionicons
            name="happy-outline"
            size={24}
            color={showEmojiPicker ? colors.primary : colors.textSecondary}
          />
        </TouchableOpacity>

        {/* Text Input (or Placeholder when recording) */}
        <View style={[styles.inputWrapper, { backgroundColor: colors.surface }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder={isVoiceRecordingActive ? 'Recording voice message...' : 'Message...'}
            placeholderTextColor={colors.textSecondary}
            value={messageText}
            onChangeText={setMessageText}
            editable={!sending && !isVoiceRecordingActive}
            multiline
          />
        </View>

        {/* VOICE RECORDING CONTROLS OR SEND BUTTON */}
        {isVoiceRecordingActive ? (
          <View style={styles.recordingContainer}>
            {/* 1. Cancel / Trash Button */}
            <TouchableOpacity
              style={[styles.cancelRecordingButton, { backgroundColor: colors.error }]}
              onPress={handleCancelRecording}
              disabled={sending}
              accessibilityLabel="Cancel recording"
            >
              <Ionicons name="trash" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            {/* 2. Recording Status & Controls Pill */}
            <View style={[styles.recordingInfo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {/* If paused or stopped, allow preview playback */}
              {(isPaused || audioUri) ? (
                <TouchableOpacity
                  onPress={handleTogglePreview}
                  style={styles.previewButton}
                  accessibilityLabel={isPreviewPlaying ? 'Pause preview' : 'Play preview'}
                >
                  <Ionicons
                    name={isPreviewPlaying ? 'pause' : 'play'}
                    size={18}
                    color={colors.primary}
                  />
                </TouchableOpacity>
              ) : (
                <Ionicons name="mic" size={18} color={colors.error} />
              )}

              <Text style={[styles.recordingDuration, { color: colors.text }]}>
                {formatDuration(duration)}
              </Text>

              {/* Pause / Resume Button while actively recording */}
              {!audioUri && (
                <TouchableOpacity
                  onPress={handleTogglePause}
                  style={styles.pauseResumeButton}
                  accessibilityLabel={isPaused ? 'Resume recording' : 'Pause recording'}
                >
                  <Ionicons
                    name={isPaused ? 'radio-button-on' : 'pause-circle-outline'}
                    size={22}
                    color={isPaused ? colors.error : colors.textSecondary}
                  />
                </TouchableOpacity>
              )}
            </View>

            {/* 3. SEND BUTTON (Replaces the start/stop toggling button highlighted by user) */}
            <TouchableOpacity
              style={[styles.sendButton, { backgroundColor: colors.primary }]}
              onPress={handleSendVoiceMessage}
              disabled={sending}
              accessibilityLabel="Send voice message"
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="send" size={20} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        ) : (
          /* Normal Message Input Button (Send or Mic) */
          <TouchableOpacity
            style={[
              styles.sendButton,
              { backgroundColor: colors.primary }
            ]}
            onPress={messageText.trim() ? handleSend : handleStartVoiceRecording}
            disabled={sending}
            accessibilityLabel={messageText.trim() ? 'Send message' : 'Start voice recording'}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={messageText.trim() ? 'send' : 'mic'}
                size={22}
                color="#FFFFFF"
              />
            )}
          </TouchableOpacity>
        )}
      </View>

      <EmojiPicker
        visible={showEmojiPicker}
        onClose={() => setShowEmojiPicker(false)}
        onEmojiSelected={handleEmojiSelected}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
  },
  backButton: {
    marginRight: spacing.md,
  },
  backText: {
    fontSize: 24,
  },
  avatarContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  headerContent: {
    flex: 1,
  },
  headerName: {
    ...typography.body,
    fontWeight: '600',
  },
  headerStatus: {
    ...typography.small,
  },
  headerIcon: {
    padding: spacing.sm,
  },
  messagesList: {
    padding: spacing.md,
    flexGrow: 1,
  },
  messageContainer: {
    flexDirection: 'row',
    marginBottom: spacing.md,
  },
  ownMessage: {
    justifyContent: 'flex-end',
  },
  otherMessage: {
    justifyContent: 'flex-start',
  },
  messageAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  messageBubble: {
    maxWidth: '75%',
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  messageText: {
    ...typography.body,
    marginBottom: spacing.xs,
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  messageTime: {
    ...typography.small,
    marginRight: spacing.xs,
  },
  messageStatus: {
    ...typography.small,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  emptyText: {
    ...typography.body,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  loadingText: {
    ...typography.body,
    marginTop: spacing.md,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    marginBottom: spacing.lg,
  },
  attachButton: {
    padding: spacing.sm,
    marginRight: spacing.xs,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginRight: spacing.xs,
  },
  input: {
    flex: 1,
    fontSize: 16,
    maxHeight: 100,
    paddingLeft: spacing.sm,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  cancelRecordingButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  recordingDuration: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 36,
  },
  previewButton: {
    padding: 2,
  },
  pauseResumeButton: {
    padding: 2,
    marginLeft: spacing.xs,
  },
  voiceNoteCard: {
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: 4,
    minWidth: 210,
    maxWidth: 280,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  voiceNoteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  voiceNotePlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveformContainer: {
    flex: 1,
    height: 28,
    justifyContent: 'center',
    position: 'relative',
    marginHorizontal: spacing.xs,
  },
  waveformBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 24,
  },
  waveformBar: {
    width: 2.5,
    borderRadius: 1.5,
  },
  waveformScrubberDot: {
    position: 'absolute',
    top: 9,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#34B7F1',
    zIndex: 2,
    marginLeft: -5,
  },
  voiceNoteBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    paddingHorizontal: 2,
  },
  voiceNoteDurationText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  voiceNoteTimeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  voiceNoteTimeText: {
    fontSize: 11,
    color: '#64748B',
  },
  voiceNoteStatusCheck: {
    fontSize: 11,
    marginLeft: 2,
  },
  voiceMessageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playPauseIconWrapper: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceMessageInfo: {
    flex: 1,
    marginLeft: spacing.xs,
  },
  voiceDuration: {
    fontSize: 12,
    marginTop: 2,
    marginLeft: spacing.sm,
  },
});
