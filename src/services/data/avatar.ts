import type { ImagePickerAsset } from 'expo-image-picker';

import { supabase } from '@/services/supabase/client';

const BUCKET = 'avatars';

/**
 * Upload a picked image as the user's avatar and return a URL to store on the
 * profile.
 *
 * When Supabase is configured the file goes to the public `avatars` bucket
 * under the user's own folder (`<uid>/avatar-<n>.<ext>`) and we return its
 * public URL. Without a backend (demo/mock mode) there's nowhere to upload, so
 * we just return the local file URI — it renders fine on-device and persists in
 * the mock session. Never throws for the mock path.
 */
export async function uploadAvatar(userId: string, asset: ImagePickerAsset): Promise<string> {
  if (!supabase) return asset.uri;

  const ext = extensionFor(asset);
  // A fresh filename each time busts any CDN/image cache so the new photo shows
  // immediately. The old file in the folder is overwritten-by-replacement below.
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const contentType = asset.mimeType ?? `image/${ext === 'jpg' ? 'jpeg' : ext}`;

  // fetch(uri).arrayBuffer() is the cross-platform way to read the picked file
  // on both native (file://) and web (blob:/data:) — this is the pattern in
  // Supabase's own Expo storage guide.
  const arrayBuffer = await fetch(asset.uri).then((r) => r.arrayBuffer());

  const { error } = await supabase.storage.from(BUCKET).upload(path, arrayBuffer, {
    contentType,
    upsert: true,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

function extensionFor(asset: ImagePickerAsset): string {
  const fromType = asset.mimeType?.split('/')[1];
  if (fromType) return fromType === 'jpeg' ? 'jpg' : fromType;
  const fromName = asset.fileName?.split('.').pop()?.toLowerCase();
  return fromName || 'jpg';
}
