import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, useWindowDimensions, Alert, Platform, ActivityIndicator, TextInput, KeyboardAvoidingView, Image, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppDispatch, useAppSelector } from '../../src/store/hooks';
import { setActiveConversation } from '../../src/store/slices/messagesSlice';
import { useTheme } from '../../src/contexts/ThemeContext';
import { useAuth } from '../../src/contexts/AuthContext';
import { useConversations, useMessages, useMarkAsRead, useUnreadCounts } from '../../src/hooks/useMessaging';
import { isIncomingMessage } from '../../src/services/unreadStorage';
import { sendDmMessage, sendChannelMessage, deleteDmMessage, deleteChannelMessage, clearDmChat, clearChannelChat } from '../../src/services/messagingFirestore';
import { useAudioPlayer } from '../../src/hooks/useAudioPlayer';
import { useVoiceRecorder } from '../../src/hooks/useVoiceRecorder';
import { uploadFileToStorage, generateVoiceMessagePath } from '../../src/services/storage';
import EmojiPicker from '../../src/components/EmojiPicker';
import { spacing, borderRadius, typography } from '../../src/theme';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Space, SpaceMessage, SpaceAttachment } from '../../src/types/messaging';

const WAVEFORM_BARS = [6, 10, 14, 18, 16, 12, 8, 16, 22, 18, 14, 10, 6, 12, 18, 20, 16, 12, 8, 14, 18, 14, 10, 6, 10, 8, 4];

export default function MessagesScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { colors } = useTheme();
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [lastSentTime, setLastSentTime] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const { conversations, loading: conversationsLoading, error: conversationsError } = useConversations();
  const { markAsRead } = useMarkAsRead();
  const unreadCounts = useUnreadCounts(conversations, user?.id);

  const {
    isPlaying: isAudioPlaying,
    currentUri: playingUri,
    position: audioPosition,
    playSound,
    pauseSound,
    stopSound,
  } = useAudioPlayer();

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

  const isVoiceRecordingActive = isRecording || isPaused || Boolean(audioUri);

  // Check if preview of the pending recording is playing
  const isPreviewPlaying = Boolean(isAudioPlaying && audioUri && playingUri === audioUri);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Desktop: selected space from state, Mobile: use URL param
  const isDesktop = width >= 1024;
  const selectedSpace = isDesktop
    ? conversations.find(c => c.id === selectedChatId) || null
    : null;
  const { messages, loading: messagesLoading } = useMessages(selectedSpace);

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to logout?')) {
        logout();
        router.replace('/login');
      }
    } else {
      Alert.alert(
        'Logout',
        'Are you sure you want to logout?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Logout',
            style: 'destructive',
            onPress: () => {
              logout();
              router.replace('/login');
            },
          },
        ],
      );
    }
  };

  const isSmallScreen = width < 768;
  const isMediumScreen = width >= 768 && width <= 1024;
  const isLargeScreen = width > 1024;

  // Generate avatar colors based on conversation name
  const getAvatarColors = (name: string): string[] => {
    const colors = ['#FFD93D', '#6BCB77', '#128C7E', '#25D366', '#5C6BC0', '#7986CB', '#8D6E63', '#A1887F', '#26A69A', '#4DB6AC'];
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return [colors[hash % colors.length], colors[(hash + 1) % colors.length]];
  };

  const getInitials = (name: string): string => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const formatTime = (timestamp: string | any) => {
    // Handle Firestore Timestamp objects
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

    // Check for invalid date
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

  // Clear active conversation when viewing the main messages list
  useEffect(() => {
    console.log('[MessagesScreen] Clearing active conversation on mount');
    dispatch(setActiveConversation(null));
  }, [dispatch]);

  // Mark messages as read when conversation is selected (desktop)
  useEffect(() => {
    if (selectedSpace && user && isDesktop) {
      markAsRead(selectedSpace);
    }
  }, [selectedSpace, user, markAsRead, isDesktop]);

  // Also mark as read when messages update (desktop)
  useEffect(() => {
    if (selectedSpace && user && messages.length > 0 && isDesktop) {
      const unreadMessages = messages.filter(
        (msg) => isIncomingMessage(msg, user.id) && (msg.deliveryStatus === 'sent' || msg.deliveryStatus === 'delivered')
      );
      if (unreadMessages.length > 0) {
        console.log('[MessagesScreen] Marking unread messages as read:', unreadMessages.length);
        markAsRead(selectedSpace);
      }
    }
  }, [messages, selectedSpace, user, markAsRead, isDesktop]);

  const handleSend = async () => {
    const now = Date.now();
    if (!messageText.trim() || !selectedSpace || !user || sending) return;

    if (now - lastSentTime < 1000) {
      console.log('[MessagesScreen] Preventing duplicate submission');
      return;
    }

    const textToSend = messageText.trim();
    setSending(true);
    setLastSentTime(now);

    try {
      if (selectedSpace.type === 'dm' && selectedSpace.threadId) {
        await sendDmMessage(selectedSpace.threadId, user.id, user.name || 'User', textToSend);
      } else if (selectedSpace.type === 'channel') {
        await sendChannelMessage(selectedSpace.id, user.id, user.name || 'User', textToSend);
      }
      setMessageText('');
    } catch (error) {
      console.error('[MessagesScreen] Failed to send message:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      Alert.alert('Error', errorMessage);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!selectedSpace) return;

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
              if (selectedSpace.type === 'dm' && selectedSpace.threadId) {
                await deleteDmMessage(selectedSpace.threadId, messageId);
              } else if (selectedSpace.type === 'channel') {
                await deleteChannelMessage(selectedSpace.id, messageId);
              }
            } catch (error) {
              console.error('[MessagesScreen] Failed to delete message:', error);
              const errorMessage = error instanceof Error ? error.message : 'Failed to delete message';
              Alert.alert('Error', errorMessage);
            }
          },
        },
      ],
    );
  };

  const handleClearChat = async () => {
    if (!selectedSpace) return;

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
              if (selectedSpace.type === 'dm' && selectedSpace.threadId) {
                await clearDmChat(selectedSpace.threadId);
              } else if (selectedSpace.type === 'channel') {
                await clearChannelChat(selectedSpace.id);
              }
            } catch (error) {
              console.error('[MessagesScreen] Failed to clear chat:', error);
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

  const handleCloseChat = () => {
    stopSound();
    setSelectedChatId(null);
    // Clear active conversation in Redux when closing chat
    dispatch(setActiveConversation(null));
  };

  const handleOpenCodsynUrl = () => {
    Linking.openURL('https://www.codsyn.com').catch((err) => {
      console.error('Failed to open URL:', err);
      Alert.alert('Error', 'Unable to open the link');
    });
  };

  // ── VOICE RECORDING HANDLERS (desktop split-view) ──────────────────────────

  const handleStartVoiceRecording = async () => {
    stopSound();
    const success = await startRecording();
    if (!success) {
      Alert.alert(
        'Microphone Permission Required',
        recordingError || 'Unable to access microphone. Please enable microphone permissions.',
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

  const handleTogglePreview = async () => {
    let uriToPlay = audioUri;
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

  const handleSendVoiceMessage = async () => {
    if (!selectedSpace || !user || sending) return;

    stopSound();

    let targetUri = audioUri;
    let targetDuration = duration;

    // Finalize recording if still active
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
    if (now - lastSentTime < 1000) return;

    setSending(true);
    setLastSentTime(now);

    try {
      const safeDuration = Math.max(1, targetDuration);
      const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const conversationId = selectedSpace.type === 'dm' ? selectedSpace.threadId : selectedSpace.id;
      const tenantId = user.tenantId || selectedSpace.tenantId || 'general';

      console.log('[MessagesScreen] Uploading voice message...');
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

      if (selectedSpace.type === 'dm' && selectedSpace.threadId) {
        await sendDmMessage(selectedSpace.threadId, user.id, user.name || 'User', '', voiceData, [audioAttachment]);
      } else if (selectedSpace.type === 'channel') {
        await sendChannelMessage(selectedSpace.id, user.id, user.name || 'User', '', voiceData, [audioAttachment]);
      }
      resetRecording();
    } catch (error) {
      console.error('[MessagesScreen] Failed to send voice message:', error);
      Alert.alert('Error', error instanceof Error ? error.message : 'Failed to send voice message');
    } finally {
      setSending(false);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────

  const filteredConversations = conversations.filter(conv => {
    if (filter === 'unread') {
      return (unreadCounts[conv.id] || 0) > 0;
    }
    return true;
  });

  // Calculate total unread count for the unread filter badge
  const totalUnread = conversations.reduce((sum, conv) => sum + (unreadCounts[conv.id] || 0), 0);

  const renderConversation = ({ item }: { item: Space }) => {
    const avatarColors = getAvatarColors(item.name);
    const initials = getInitials(item.name);
    const isSelected = isDesktop && selectedChatId === item.id;
    const unreadCount = unreadCounts[item.id] || 0;

    const handlePress = async () => {
      // Set active conversation in Redux
      dispatch(setActiveConversation(item.id));
      // Mark messages as read before navigation
      await markAsRead(item);
      // Navigate or select for desktop
      if (isDesktop) {
        setSelectedChatId(item.id);
      } else {
        router.push(`/${item.id}`);
      }
    };

    return (
      <TouchableOpacity
        style={[
          styles.conversationItem,
          isSelected && styles.conversationItemSelected,
        ]}
        onPress={handlePress}
      >
        <View style={[styles.avatarContainer, { backgroundColor: avatarColors[0] }]}>
          <Text style={styles.avatarInitials}>{initials}</Text>
        </View>
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={[styles.conversationName, { color: colors.text }]}>{item.name}</Text>
            <Text style={[styles.conversationTime, { color: colors.textSecondary }]}>
              {item.type === 'dm' ? 'DM' : 'Channel'}
            </Text>
          </View>
          <View style={styles.conversationFooter}>
            <View style={styles.messagePreview}>
              <Text
                style={[styles.conversationMessage, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {item.description || item.type === 'dm' ? 'Direct message' : 'Workspace channel'}
              </Text>
            </View>
            {unreadCount > 0 && (
              <View style={[styles.unreadBadge, unreadCount > 9 ? styles.unreadBadgeLarge : null, { backgroundColor: colors.primary }]}>
                <Text style={unreadCount > 9 ? styles.unreadCountLarge : styles.unreadCount}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // Desktop: Render message in right panel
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
    const displayDuration = (seconds: number) => {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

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
            /* WhatsApp-style Voice Note Card */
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
                      { left: `${Math.min(94, Math.max(0, progressRatio * 100))}%` as any },
                    ]}
                  />
                </View>
              </View>

              {/* Bottom Row: Duration on left, Timestamp + checkmarks on right */}
              <View style={styles.voiceNoteBottomRow}>
                <Text style={styles.voiceNoteDurationText}>
                  {displayDuration(isThisVoicePlaying ? Math.floor(audioPosition / 1000) : effectiveDuration)}
                </Text>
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

  // Desktop: Welcome screen when no chat selected
  const renderWelcomeScreen = () => (
    <View style={[styles.rightPanel, styles.welcomeScreen, { backgroundColor: colors.background }]}>
      <View style={styles.welcomeContent}>
        <View style={[styles.welcomeIcon, { backgroundColor: colors.surface }]}>
          <Ionicons name="chatbubbles-outline" size={40} color={colors.primary} />
        </View>
        <Text style={[styles.welcomeTitle, { color: colors.text }]}>Welcome to ERP App</Text>
        <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>
          Select a conversation to start messaging
        </Text>
        <TouchableOpacity onPress={handleOpenCodsynUrl}>
          <Text style={[{ color: colors.primary, marginTop: 8 }]}>Visit codsyn.com</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Desktop: Render right panel (chat or welcome)
  const renderRightPanel = () => {
    if (!selectedSpace) {
      return renderWelcomeScreen();
    }

    return (
      <KeyboardAvoidingView
        style={[styles.rightPanel, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View style={[styles.chatHeader, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
          <View style={[styles.avatarContainer, { backgroundColor: getAvatarColors(selectedSpace.name)[0] }]}>
            <Text style={styles.avatarInitials}>{getInitials(selectedSpace.name)}</Text>
          </View>
          <View style={styles.headerContent}>
            <Text style={[styles.headerName, { color: colors.text }]}>{selectedSpace.name}</Text>
            <Text style={[styles.headerStatus, { color: colors.textSecondary }]}>
              {selectedSpace.type === 'dm' ? 'Direct message' : 'Workspace channel'}
            </Text>
          </View>
          <View style={styles.chatHeaderActions}>
            <TouchableOpacity
              onPress={handleClearChat}
              disabled={deleting}
              style={styles.chatHeaderIcon}
            >
              <Ionicons
                name="trash-outline"
                size={24}
                color={deleting ? colors.textSecondary : colors.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleCloseChat}
              style={styles.chatHeaderIcon}
            >
              <Ionicons
                name="close-outline"
                size={24}
                color={colors.text}
              />
            </TouchableOpacity>
          </View>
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

          {/* Text Input (placeholder when recording) */}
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

          {/* Voice Recording Controls or Send/Mic Button */}
          {isVoiceRecordingActive ? (
            <View style={styles.recordingContainer}>
              {/* Cancel Button */}
              <TouchableOpacity
                style={[styles.cancelRecordingButton, { backgroundColor: colors.error }]}
                onPress={handleCancelRecording}
                disabled={sending}
                accessibilityLabel="Cancel recording"
              >
                <Ionicons name="trash" size={18} color="#FFFFFF" />
              </TouchableOpacity>

              {/* Recording Status Pill */}
              <View style={[styles.recordingInfo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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

              {/* Send Voice Button */}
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
            /* Normal send / mic button */
            <TouchableOpacity
              style={[styles.sendButton, { backgroundColor: messageText.trim() ? colors.primary : colors.surface }]}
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
                  color={messageText.trim() ? '#FFFFFF' : colors.textSecondary}
                />
              )}
            </TouchableOpacity>
          )}
        </View>

        <EmojiPicker
          visible={showEmojiPicker}
          onClose={() => setShowEmojiPicker(false)}
          onEmojiSelected={(emoji) => setMessageText(prev => prev + emoji)}
        />
      </KeyboardAvoidingView>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Header - visible on both mobile and desktop */}
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>ERP APP</Text>
        </View>
        <View style={styles.headerIcons}>
          <TouchableOpacity onPress={handleLogout} style={styles.headerIconButton}>
            <Ionicons name="log-out-outline" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={[styles.filterContainer, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'all' && styles.filterTabActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterTabText, { color: filter === 'all' ? colors.primary : colors.textSecondary }]}>
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'unread' && styles.filterTabActive]}
          onPress={() => setFilter('unread')}
        >
          <Text style={[styles.filterTabText, { color: filter === 'unread' ? colors.primary : colors.textSecondary }]}>
            Unread {totalUnread > 0 ? `(${totalUnread > 99 ? '99+' : totalUnread})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Body: Conversation list + optional right panel (desktop only) */}
      <View style={styles.body}>
        {/* Left Panel: Conversation List */}
        <View style={[
          styles.leftPanel,
          isDesktop && styles.leftPanelDesktop,
          { backgroundColor: colors.background, borderRightColor: colors.border },
        ]}>
          {conversationsLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                Loading conversations...
              </Text>
            </View>
          ) : conversationsError ? (
            <View style={styles.errorContainer}>
              <Text style={[styles.errorText, { color: colors.error }]}>
                {conversationsError instanceof Error ? conversationsError.message : String(conversationsError)}
              </Text>
            </View>
          ) : filteredConversations.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {filter === 'unread' ? 'No unread messages' : 'No conversations yet'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredConversations}
              renderItem={renderConversation}
              keyExtractor={item => item.id}
              contentContainerStyle={styles.conversationList}
            />
          )}
        </View>

        {/* Right Panel: Chat (desktop only) */}
        {isDesktop && (
          <View style={[styles.rightPanel, { borderLeftColor: colors.border }]}>
            {renderRightPanel()}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 0,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    ...typography.h3,
    fontWeight: 'bold',
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerIconButton: {
    padding: spacing.xs,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
  },
  filterTab: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginRight: spacing.sm,
  },
  filterTabActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#25D366',
  },
  filterTabText: {
    ...typography.body,
    fontWeight: '500',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  leftPanel: {
    flex: 1,
  },
  leftPanelDesktop: {
    maxWidth: 380,
    borderRightWidth: 1,
  },
  rightPanel: {
    flex: 1,
  },
  conversationList: {
    paddingVertical: spacing.xs,
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  conversationItemSelected: {
    backgroundColor: '#2A343C',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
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
  chatHeaderActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  chatHeaderIcon: {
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
    marginRight: spacing.xs,
    alignSelf: 'flex-end',
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  conversationName: {
    ...typography.body,
    fontWeight: '600',
  },
  conversationTime: {
    ...typography.small,
  },
  conversationFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  messagePreview: {
    flex: 1,
  },
  conversationMessage: {
    ...typography.small,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeLarge: {
    minWidth: 28,
    height: 20,
    borderRadius: 10,
  },
  unreadCount: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  unreadCountLarge: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  messageBubble: {
    maxWidth: '75%',
    borderRadius: borderRadius.lg,
    padding: spacing.sm,
  },
  messageText: {
    ...typography.body,
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 2,
  },
  messageTime: {
    ...typography.small,
    marginRight: spacing.xs,
  },
  messageStatus: {
    ...typography.small,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  errorText: {
    ...typography.body,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  emptyText: {
    ...typography.body,
    textAlign: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderTopWidth: 1,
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
  attachButton: {
    padding: spacing.sm,
    marginRight: spacing.xs,
  },
  // ── Voice Recording Input Controls ────────────────────────────────────────
  recordingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  cancelRecordingButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: spacing.xs,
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
  // ── Voice Note Message Bubble (WhatsApp-style) ───────────────────────────
  voiceMessageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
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
  // ── Welcome screen styles ─────────────────────────────────────────────────
  welcomeScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeContent: {
    alignItems: 'center',
    padding: spacing.xxl,
  },
  welcomeIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  welcomeIconImage: {
    width: 64,
    height: 64,
  },
  welcomeTitle: {
    ...typography.h2,
    fontWeight: 'bold',
    marginBottom: spacing.sm,
  },
  welcomeSubtitle: {
    ...typography.body,
    marginBottom: spacing.xl,
  },
  welcomeActions: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  welcomeActionButton: {
    flexDirection: 'column',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: borderRadius.md,
    minWidth: 100,
  },
  welcomeActionText: {
    ...typography.caption,
    marginTop: spacing.sm,
  },
});
