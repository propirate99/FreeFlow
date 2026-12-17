import { useCallback, useState } from 'react';
import { eventBus } from '../../core/eventBus';
import type {
  CategoryId,
  GeoStatus,
  SubmitReportResult,
  SubmitState,
} from '../../core/types';
import { getClientId, sha256 } from './hash';
import { blobToBase64Payload, submitReport, uploadImage } from './api';

interface UseReportSubmitParams {
  photoBlob: Blob | null;
  confirmedPhoto: boolean;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  gpsStatus: GeoStatus;
  selectedCategory: CategoryId | null;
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
  userId,
}: UseReportSubmitParams) {
  const [state, setState] = useState<SubmitState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitReportResult | null>(null);

  const canSubmit = Boolean(
    photoBlob &&
      confirmedPhoto &&
      gpsStatus === 'ready' &&
      lat !== null &&
      lng !== null &&
      accuracy !== null &&
      selectedCategory !== null &&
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
    if (!selectedCategory) {
      setError('Select a category chip before submitting.');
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
      const clientId = getClientId();
      const saved = await submitReport({
        image_url: imageUrl,
        image_base64: imageBase64,
        lat,
        lng,
        accuracy,
        category: selectedCategory,
        image_hash: imageHash,
        client_id: clientId,
      });
      eventBus.emit('report:created', saved.report);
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
