import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import { decode } from "base64-arraybuffer";
import { supabase } from "@/lib/supabase";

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

export async function uploadAudioJournal(uri: string, userId: string): Promise<string> {
  const ext = uri.split(".").pop()?.toLowerCase() ?? "m4a";
  const filePath = `${userId}/${Date.now()}.${ext}`;

  const base64Data = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const arrayBuffer = decode(base64Data);

  const { error } = await supabase.storage
    .from("audio-journals")
    .upload(filePath, arrayBuffer, {
      contentType: getAudioContentType(ext),
      upsert: false,
    });

  if (error) throw new Error(error.message);
  return filePath;
}

export async function copyAudioJournalLocally(uri: string): Promise<string> {
  const root = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!root) {
    throw new Error("Local storage is not available on this device.");
  }

  const ext = uri.split(".").pop()?.split("?")[0]?.toLowerCase() || "m4a";
  const dir = `${root}sage-audio-journals/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});

  const localPath = `${dir}sage_audio_${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to: localPath });
  return localPath;
}

function getAudioContentType(ext: string): string {
  switch (ext) {
    case "m4a":
      return "audio/mp4";
    case "caf":
      return "audio/x-caf";
    case "3gp":
      return "audio/3gpp";
    case "wav":
      return "audio/wav";
    default:
      return `audio/${ext}`;
  }
}

export async function getSignedAudioUrl(filePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("audio-journals")
    .createSignedUrl(filePath, 300);

  if (error || !data?.signedUrl) {
    throw new Error("Could not load audio. Please try again.");
  }
  return data.signedUrl;
}

export async function saveAudioJournalEntry(params: {
  userId: string;
  filePath: string;
  durationSeconds: number;
  title?: string;
}): Promise<void> {
  const { userId, filePath, durationSeconds, title } = params;
  const { error } = await supabase.from("journals").insert({
    user_id: userId,
    type: "audio",
    audio_path: filePath,
    duration_seconds: durationSeconds,
    title: title || null,
    content: null,
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function saveTextJournalEntry(params: {
  userId: string;
  content: string;
  title?: string;
}): Promise<void> {
  const { error } = await supabase.from("journals").insert({
    user_id: params.userId,
    type: "text",
    content: params.content,
    title: params.title || null,
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
