import { useState, useCallback, useEffect } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

export interface VoiceRecording {
  uri: string;
  duration: number;
}

export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Release recording resources when unmounting
  useEffect(() => {
    return () => {
      if (recorder.isRecording) {
        recorder.stop().catch(() => {});
        setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    };
  }, [recorder]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    try {
      const { status } = await requestRecordingPermissionsAsync();
      if (status !== 'granted') {
        const errorMsg = 'Microphone permission denied. Please allow microphone access to record voice messages.';
        setError(errorMsg);
        return false;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();

      setIsRecording(true);
      setIsPaused(false);
      setError(null);
      setAudioUri(null);
      setDuration(0);
      return true;
    } catch (err) {
      console.error('[useVoiceRecorder] Failed to start recording:', err);
      const errorMsg = err instanceof Error ? err.message : 'Failed to start recording';
      setError(errorMsg);
      setIsRecording(false);
      return false;
    }
  }, [recorder]);

  const pauseRecording = useCallback(async () => {
    if (!isRecording) return;

    try {
      const currentDuration = Math.max(
        1,
        Math.floor(recorderState.durationMillis / 1000) || Math.floor(recorder.currentTime),
      );
      recorder.pause();
      setDuration(currentDuration);
      setIsPaused(true);
    } catch (err) {
      console.error('[useVoiceRecorder] Failed to pause recording:', err);
      setError(err instanceof Error ? err.message : 'Failed to pause recording');
    }
  }, [isRecording, recorder, recorderState.durationMillis]);

  const resumeRecording = useCallback(async () => {
    if (!isPaused) return;

    try {
      recorder.record();
      setIsPaused(false);
      setIsRecording(true);
    } catch (err) {
      console.error('[useVoiceRecorder] Failed to resume recording:', err);
      setError(err instanceof Error ? err.message : 'Failed to resume recording');
    }
  }, [isPaused, recorder]);

  const stopRecording = useCallback(async (): Promise<VoiceRecording | null> => {
    if (!isRecording && !isPaused) {
      if (audioUri) {
        return { uri: audioUri, duration: Math.max(1, duration) };
      }
      return null;
    }

    try {
      // Capture duration before stopping to avoid any reset to 0
      const recordedDuration = Math.max(
        1,
        Math.floor(recorderState.durationMillis / 1000) || Math.floor(recorder.currentTime) || duration,
      );

      await recorder.stop();
      const uri = recorder.uri;

      setIsRecording(false);
      setIsPaused(false);

      if (uri) {
        setAudioUri(uri);
        setDuration(recordedDuration);
      }

      await setAudioModeAsync({ allowsRecording: false });
      return uri ? { uri, duration: recordedDuration } : null;
    } catch (err) {
      console.error('[useVoiceRecorder] Failed to stop recording:', err);
      setError(err instanceof Error ? err.message : 'Failed to stop recording');
      setIsRecording(false);
      setIsPaused(false);
      return null;
    }
  }, [audioUri, duration, isPaused, isRecording, recorder, recorderState.durationMillis]);

  const cancelRecording = useCallback(async () => {
    if (!isRecording && !isPaused && !audioUri) return;

    try {
      if (recorder.isRecording) {
        await recorder.stop();
      }
      setIsRecording(false);
      setIsPaused(false);
      setAudioUri(null);
      setDuration(0);
      setError(null);
      await setAudioModeAsync({ allowsRecording: false });
    } catch (err) {
      console.error('[useVoiceRecorder] Failed to cancel recording:', err);
      setError(err instanceof Error ? err.message : 'Failed to cancel recording');
      setIsRecording(false);
      setIsPaused(false);
      setAudioUri(null);
      setDuration(0);
    }
  }, [audioUri, isPaused, isRecording, recorder]);

  const resetRecording = useCallback(() => {
    setAudioUri(null);
    setDuration(0);
    setError(null);
    setIsPaused(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const currentDuration = isRecording || isPaused
    ? Math.max(1, Math.floor(recorderState.durationMillis / 1000))
    : duration;

  return {
    isRecording,
    isPaused,
    audioUri,
    duration: currentDuration,
    error,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
    resetRecording,
    clearError,
  };
}
