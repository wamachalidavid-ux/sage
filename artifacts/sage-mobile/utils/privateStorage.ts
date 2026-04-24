import * as FileSystem from "expo-file-system/legacy";

const ROOT = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? "file:///"}sage-private/`;
const DATA_DIR = `${ROOT}data/`;
const MEDIA_DIR = `${ROOT}media/`;

function getExtension(uri: string, fallback: string) {
  const match = uri.split("?")[0].match(/\.([a-zA-Z0-9]+)$/);
  return (match?.[1] ?? fallback).toLowerCase();
}

async function ensureDirectory(dir: string) {
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
}

export function getPrivateRoot() {
  return ROOT;
}

export function isPrivateAppUri(uri: string | null | undefined) {
  return !!uri && uri.startsWith(ROOT);
}

export async function readPrivateJsonOrNull<T>(fileName: string): Promise<T | null> {
  await ensureDirectory(DATA_DIR);
  const path = `${DATA_DIR}${fileName}`;
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) return null;
  const raw = await FileSystem.readAsStringAsync(path);
  return JSON.parse(raw) as T;
}

export async function writePrivateJson(fileName: string, value: unknown): Promise<void> {
  await ensureDirectory(DATA_DIR);
  const path = `${DATA_DIR}${fileName}`;
  await FileSystem.writeAsStringAsync(path, JSON.stringify(value));
}

export async function copyIntoPrivateMedia(uri: string, prefix: string, fallbackExt = "bin"): Promise<string> {
  await ensureDirectory(MEDIA_DIR);
  const ext = getExtension(uri, fallbackExt);
  const target = `${MEDIA_DIR}${prefix}_${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to: target });
  return target;
}

export async function deletePrivateFile(uri: string | null | undefined): Promise<void> {
  if (!isPrivateAppUri(uri)) return;
  await FileSystem.deleteAsync(uri!, { idempotent: true }).catch(() => {});
}

export async function clearPrivateStorage(): Promise<void> {
  await FileSystem.deleteAsync(ROOT, { idempotent: true }).catch(() => {});
}
