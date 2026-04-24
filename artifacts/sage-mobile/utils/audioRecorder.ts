import { Audio } from "expo-av";
import { copyIntoPrivateMedia } from "@/utils/privateStorage";

export async function requestAudioPermission(): Promise<boolean> {
  const { status } = await Audio.requestPermissionsAsync();
  return status === "granted";
}

export async function startRecording(): Promise<Audio.Recording> {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
    shouldDuckAndroid: false,
    playThroughEarpieceAndroid: false,
  });
  const recordingOptions: Audio.RecordingOptions = {
    ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
    android: {
      ...Audio.RecordingOptionsPresets.HIGH_QUALITY.android,
      sampleRate: 48000,
      numberOfChannels: 1,
      bitRate: 192000,
    },
    ios: {
      ...Audio.RecordingOptionsPresets.HIGH_QUALITY.ios,
      sampleRate: 48000,
      numberOfChannels: 1,
      bitRate: 192000,
    },
    web: {
      ...Audio.RecordingOptionsPresets.HIGH_QUALITY.web,
      bitsPerSecond: 192000,
    },
    isMeteringEnabled: true,
  };
  const { recording } = await Audio.Recording.createAsync(recordingOptions);
  return recording;
}

export async function stopRecording(recording: Audio.Recording): Promise<string | null> {
  await recording.stopAndUnloadAsync();
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
  return recording.getURI() ?? null;
}

export async function copyAudioJournalLocally(uri: string): Promise<string> {
  return copyIntoPrivateMedia(uri, "audio_journal", "m4a");
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
