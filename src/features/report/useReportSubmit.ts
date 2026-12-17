import { useCallback, useState } from 'react';
import type {
  CategoryId,
  GeoStatus,
  SubmitReportResult,
  SubmitState,
} from '../../core/types';
import { submitReport, uploadImage } from './api';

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

  const submit = useCallback(async () => {
    if (!photoBlob || !confirmedPhoto) {
      setError('Capture and confirm a live photo first.');
      return;
    }
    if (gpsStatus !== 'ready' || lat === null || lng === null || accuracy === null) {
      setError('Waiting for accurate GPS lock (under 100 m).');
      return;
    }
    if (!selectedCategory) {
      setError('Select a category chip before submitting.');
      return;
    }

    setState('uploading');
    setError(null);

    try {
      const imageUrl = await uploadImage(photoBlob, userId);
      const saved = await submitReport({
        image_url: imageUrl,
        lat,
        lng,
        accuracy,
        category: selectedCategory,
      });
      setResult(saved);
      setState('done');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Upload failed. Please retry.');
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
