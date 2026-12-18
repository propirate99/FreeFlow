import { useCallback, useState } from 'react';
import type {
  CategoryId,
  GeoStatus,
  LanesBlocked,
  SubmitReportResult,
  SubmitState,
} from '../../core/types';
import { getClientId, sha256 } from './hash';
import { blobToBase64Payload, saveReportAsync, uploadImage } from './api';

interface UseReportSubmitParams {
  photoBlob: Blob | null;
  confirmedPhoto: boolean;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  gpsStatus: GeoStatus;
  selectedCategory: CategoryId | null;
  userLanesBlocked?: LanesBlocked;
  userId?: string;
}

export function useReportSubmit({
  photoBlob,
  confirmedPhoto,
  lat,
  lng,
  accuracy,
  gpsStatus,
  selectedCategory,
  userLanesBlocked = 'unknown',
  userId,
}: UseReportSubmitParams) {
  const [state, setState] = useState<SubmitState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitReportResult | null>(null);

  // Instant capture & save: category chip is optional (AI classifies asynchronously)
  const canSubmit = Boolean(
    photoBlob &&
      confirmedPhoto &&
      gpsStatus === 'ready' &&
      lat !== null &&
      lng !== null &&
      accuracy !== null &&
      state !== 'uploading',
  );

  const submit = useCallback(async (): Promise<boolean> => {
    if (!photoBlob || !confirmedPhoto) {
      setError('Capture and confirm a live photo first.');
      return false;
    }
    if (gpsStatus !== 'ready' || lat === null || lng === null || accuracy === null) {
      setError('Waiting for accurate GPS lock (under 100 m).');
      return false;
    }

    setState('uploading');
    setError(null);

    try {
      const [imageUrl, imageHash, imageBase64] = await Promise.all([
        uploadImage(photoBlob, userId),
        sha256(photoBlob),
        blobToBase64Payload(photoBlob),
      ]);

      const saved = await saveReportAsync({
        blob: photoBlob,
        image_url: imageUrl,
        image_base64: imageBase64,
        lat,
        lng,
        accuracy,
        category: selectedCategory,
        user_lanes_blocked: userLanesBlocked,
        image_hash: imageHash,
        client_id: getClientId(),
        user_id: userId ?? null,
      });

      setResult(saved);
      setState('done');
      return true;
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Upload failed. Please retry.');
      return false;
    }
  }, [
    photoBlob,
    confirmedPhoto,
    gpsStatus,
    lat,
    lng,
    accuracy,
    selectedCategory,
    userLanesBlocked,
    userId,
  ]);

  const reset = useCallback(() => {
    setState('idle');
    setError(null);
    setResult(null);
  }, []);

  return {
    state,
    error,
    result,
    canSubmit,
    submit,
    reset,
  };
}
