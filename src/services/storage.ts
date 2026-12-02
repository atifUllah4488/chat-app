import { ref, uploadBytes, getDownloadURL, type StorageReference } from 'firebase/storage';
import { getFirebaseStorage } from '../lib/firebase';

/**
 * Upload an audio recording file to Firebase Storage with automatic base64 fallback.
 * If Firebase Storage quota is exceeded (HTTP 402 / storage/quota-exceeded), this seamlessly
 * falls back to encoding the audio as a self-contained Base64 Data URL (matching ERP Web spaceAttachments pattern).
 *
 * @param fileUri - Local file URI or blob URI from the audio recording
 * @param path - Storage path conforming to security rules (e.g., 'tenants/{tenantId}/documents/{docId}/{fileName}')
 * @param defaultContentType - Fallback MIME type (defaults to 'audio/m4a')
 * @returns Download URL or Data URL of the audio file
 */
export async function uploadFileToStorage(
  fileUri: string,
  path: string,
  defaultContentType = 'audio/m4a',
): Promise<string> {
  // Fetch the file as a blob
  console.log('[uploadFileToStorage] Fetching recording blob from:', fileUri);
  const response = await fetch(fileUri);
  const blob = await response.blob();
  const contentType = blob.type || defaultContentType;

  try {
    console.log('[uploadFileToStorage] Attempting upload to Firebase Storage path:', path);
    const storage = getFirebaseStorage();
    const storageRef: StorageReference = ref(storage, path);

    const metadata = {
      contentType,
    };

    const snapshot = await uploadBytes(storageRef, blob, metadata);
    console.log('[uploadFileToStorage] Firebase Storage upload successful:', snapshot.metadata.fullPath);

    const downloadURL = await getDownloadURL(snapshot.ref);
    console.log('[uploadFileToStorage] Download URL obtained:', downloadURL);
    return downloadURL;
  } catch (storageError: any) {
    const errorMsg = storageError?.message || String(storageError);
    console.warn(
      '[uploadFileToStorage] Firebase Storage upload failed (quota exceeded or unpermitted). Using base64 Data URL fallback:',
      errorMsg,
    );

    // If Firebase Storage quota is exceeded (402 storage/quota-exceeded) or unavailable,
    // convert the recording blob to a Base64 Data URL so the user can send voice messages without disruption
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          console.log('[uploadFileToStorage] Successfully generated base64 audio data URL, length:', reader.result.length);
          resolve(reader.result);
        } else {
          reject(storageError);
        }
      };
      reader.onerror = () => reject(storageError);
      reader.readAsDataURL(blob);
    });
  }
}

/**
 * Generate a unique storage path for voice messages.
 * Conforms to the project's deployed Firebase Storage security rules:
 *   match /tenants/{tenantId}/documents/{documentId}/{fileName}
 *
 * @param conversationId - Space ID or thread ID
 * @param messageId - Message ID
 * @param tenantId - Tenant ID of the user or workspace
 * @returns Storage path adhering to storage rules
 */
export function generateVoiceMessagePath(
  conversationId: string,
  messageId: string,
  tenantId?: string,
): string {
  const timestamp = Date.now();
  const safeTenantId = (tenantId || 'general').replace(/[/:]/g, '_');
  const safeDocId = (conversationId || 'voice-messages').replace(/[/:]/g, '_');
  return `tenants/${safeTenantId}/documents/${safeDocId}/${messageId}-${timestamp}.m4a`;
}
