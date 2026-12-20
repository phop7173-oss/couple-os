import * as ImagePicker from "expo-image-picker";
import { toLocalMediaSource, type LocalMediaPick } from "./localMedia";

/**
 * Launches the platform's picker restricted to the media the current playback
 * capability can actually play (local videos) and turns the result into a
 * stable {@link LocalMediaPick}.
 *
 * Permission is requested only when needed: iOS needs the media-library
 * permission to read the original asset, so it is requested up front, before
 * the picker opens, to avoid surprising the user with a dialog after they
 * already made a selection. A denial is reported as `permissionDenied` and
 * never crashes the Movie Date.
 *
 * The library picker is intentionally the ONLY surface used to choose media:
 * the filesystem is never enumerated, arbitrary directories are never
 * scanned, and arbitrary filesystem paths are never accepted as input.
 */
export async function pickLocalVideo(): Promise<LocalMediaPick> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return {
      status: "permissionDenied",
      reason: "Couple OS needs access to your media library so you can choose the video for your Movie Date.",
    };
  }

  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      allowsEditing: false,
    });
  } catch {
    return { status: "unavailable", reason: "The media picker could not be opened on this device." };
  }

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: "cancelled" };
  }

  const asset = result.assets[0];
  const validation = toLocalMediaSource({
    uri: asset.uri,
    type: asset.type,
    mimeType: asset.mimeType,
    fileName: asset.fileName,
    duration: asset.duration,
  });
  if (!validation.ok) {
    return { status: "unsupported", reason: validation.reason };
  }
  return { status: "success", source: validation.source };
}
