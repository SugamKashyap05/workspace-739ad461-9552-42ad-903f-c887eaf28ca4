import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface RecordingState {
  isRecording: boolean;
  scheduleId: string | null;
  recordingChannelIds: string[];
}

interface RecordingActions {
  setRecording: (isRecording: boolean, scheduleId?: string) => void;
  setChannelIds: (ids: string[]) => void;
  reset: () => void;
}

type RecordingStore = RecordingState & RecordingActions;

export const useRecordingStore = create<RecordingStore>()(
  persist(
    (set) => {
      // Auto-start polling on store initialization
      if (typeof window !== 'undefined') {
        const poll = async () => {
          try {
            const res = await fetch('/api/dvr/recording-status');
            if (res.ok) {
              const data = await res.json();
              set({ recordingChannelIds: data.recordingChannelIds || [] });
            }
          } catch {
            // Silently ignore fetch errors
          }
        };
        poll();
        const interval = setInterval(poll, 5000);
        // Store interval id on window for cleanup
        (window as unknown as Record<string, unknown>).__recordingPollInterval = interval;
      }

      return {
        isRecording: false,
        scheduleId: null,
        recordingChannelIds: [],

        setRecording: (isRecording, scheduleId) =>
          set({ isRecording, scheduleId: scheduleId ?? null }),

        setChannelIds: (ids) =>
          set({ recordingChannelIds: ids }),

        reset: () =>
          set({ isRecording: false, scheduleId: null, recordingChannelIds: [] }),
      };
    },
    {
      name: 'recording-store',
      partialize: (state) => ({ scheduleId: state.scheduleId }),
    }
  )
);