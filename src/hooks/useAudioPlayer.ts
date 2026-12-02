import { useCallback, useEffect, useState } from 'react';
import {
  setAudioModeAsync,
  useAudioPlayer as useExpoAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';

export function useAudioPlayer() {
  const player = useExpoAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [currentUri, setCurrentUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Clean up audio playback when unmounting
  useEffect(() => {
    return () => {
      try {
        player.pause();
      } catch {}
    };
  }, [player]);

  const playSound = useCallback(async (uri: string) => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });

      if (currentUri === uri) {
        if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) {
          await player.seekTo(0);
        }
        player.play();
      } else {
        player.replace({ uri });
        setCurrentUri(uri);
        player.play();
      }
      setError(null);
    } catch (err) {
      console.error('[useAudioPlayer] Failed to play sound:', err);
      setError(err instanceof Error ? err.message : 'Failed to play sound');
    }
  }, [currentUri, player, status.currentTime, status.didJustFinish, status.duration]);

  const pauseSound = useCallback(() => {
    try {
      player.pause();
    } catch (err) {
      console.error('[useAudioPlayer] Failed to pause sound:', err);
      setError(err instanceof Error ? err.message : 'Failed to pause sound');
    }
  }, [player]);

  const resumeSound = useCallback(() => {
    try {
      player.play();
      setError(null);
    } catch (err) {
      console.error('[useAudioPlayer] Failed to resume sound:', err);
      setError(err instanceof Error ? err.message : 'Failed to resume sound');
    }
  }, [player]);

  const stopSound = useCallback(() => {
    try {
      player.pause();
      player.replace(null);
      setCurrentUri(null);
    } catch (err) {
      console.error('[useAudioPlayer] Failed to stop sound:', err);
      setError(err instanceof Error ? err.message : 'Failed to stop sound');
    }
  }, [player]);

  const togglePlaySound = useCallback(async (uri: string) => {
    if (currentUri === uri && status.playing) {
      pauseSound();
    } else {
      await playSound(uri);
    }
  }, [currentUri, status.playing, pauseSound, playSound]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    if (!status.didJustFinish) return;

    player.seekTo(0).catch((err: unknown) => {
      console.error('[useAudioPlayer] Failed to reset playback position:', err);
      setError(err instanceof Error ? err.message : 'Failed to reset playback position');
    });
  }, [player, status.didJustFinish]);

  return {
    isPlaying: status.playing,
    currentUri,
    duration: status.duration * 1000,
    position: status.currentTime * 1000,
    error: error ?? status.error,
    playSound,
    pauseSound,
    resumeSound,
    stopSound,
    togglePlaySound,
    clearError,
  };
}
