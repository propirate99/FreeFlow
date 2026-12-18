import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraIcon, CheckIcon } from '../../components/Icons';
import { detectAndBlurFacesOnCanvas } from './privacyBlur';

const MAX_CAPTURE_WIDTH = 1024;
const JPEG_QUALITY = 0.7;

export async function captureVideoSnapshot(
  video: HTMLVideoElement,
): Promise<Blob> {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    throw new Error('Camera frame not ready yet. Please try again.');
  }

  const scale = Math.min(1, MAX_CAPTURE_WIDTH / video.videoWidth);
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }

  ctx.drawImage(video, 0, 0, width, height);

  const privacy = await detectAndBlurFacesOnCanvas(canvas);
  if (privacy.isPortraitSelfie) {
    throw new Error(
      'Human portrait detected — point camera at the outdoor street hazard, not people.',
    );
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode JPEG photo.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

type CameraErrorKind =
  | 'insecure'
  | 'denied'
  | 'no-camera'
  | 'in-use'
  | 'portrait-blocked'
  | 'unknown';

interface CameraCaptureProps {
  capturedBlob: Blob | null;
  confirmedPhoto: boolean;
  onCaptureDraft: (blob: Blob, previewUrl: string) => void;
  onConfirmPhoto: () => void;
  onRetake: () => void;
}

export function CameraCapture({
  capturedBlob,
  confirmedPhoto,
  onCaptureDraft,
  onConfirmPhoto,
  onRetake,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [errorKind, setErrorKind] = useState<CameraErrorKind | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setErrorKind(null);
    setErrorText(null);
    setCameraReady(false);

    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    if (!window.isSecureContext && !isLocalhost) {
      setErrorKind('insecure');
      setErrorText('Live camera capture requires HTTPS. Open the deployed Vercel URL.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorKind('no-camera');
      setErrorText('No live camera API available in this browser.');
      return;
    }

    let cancelled = false;
    stopTracks();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {
          // Safari may finish play on loadedmetadata
        });
        setCameraReady(true);
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorKind('denied');
        setErrorText(
          'Camera access was denied. Live photos cannot come from gallery — allow camera permission to report.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorKind('no-camera');
        setErrorText('No rear camera detected on this device.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setErrorKind('in-use');
        setErrorText('Camera is currently in use by another app. Close it and tap Retry.');
      } else {
        setErrorKind('unknown');
        setErrorText('Could not start live camera preview.');
      }
    }

    return () => {
      cancelled = true;
    };
  }, [stopTracks]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!capturedBlob && active) {
        await startCamera();
      }
    };
    void init();
    return () => {
      active = false;
      stopTracks();
    };
  }, [capturedBlob, startCamera, stopTracks]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    setCapturing(true);
    try {
      const blob = await captureVideoSnapshot(video);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      const nextUrl = URL.createObjectURL(blob);
      setPreviewUrl(nextUrl);
      stopTracks();
      onCaptureDraft(blob, nextUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Snapshot failed.';
      setErrorKind(msg.includes('Human portrait detected') ? 'portrait-blocked' : 'unknown');
      setErrorText(msg);
    } finally {
      setCapturing(false);
    }
  };

  const handleRetake = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    onRetake();
  };

  if (capturedBlob && previewUrl) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-slate-950">
        <img
          src={previewUrl}
          alt="Captured road blockage preview"
          className="h-full w-full object-cover"
        />

        {!confirmedPhoto ? (
          <div className="absolute inset-x-0 bottom-8 z-20 flex items-center justify-center gap-4 px-5">
            <button
              type="button"
              onClick={handleRetake}
              className="glass-surface-elevated spring-press rounded-full px-6 py-3.5 text-sm font-semibold text-slate-900 shadow-lg"
            >
              Retake
            </button>
            <button
              type="button"
              onClick={onConfirmPhoto}
              className="spring-press flex items-center gap-2 rounded-full bg-sky-600 px-7 py-3.5 text-sm font-semibold text-white shadow-xl shadow-sky-600/35"
            >
              <CheckIcon className="h-4 w-4" />
              Use Photo
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleRetake}
            className="glass-surface-elevated spring-press absolute right-4 top-20 z-20 rounded-full px-4 py-2 text-xs font-semibold text-slate-900"
          >
            Retake photo
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {/* Live Camera Preview — strictly no file input or gallery */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="h-full w-full object-cover"
      />

      {!cameraReady && !errorKind ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 px-6 text-center text-white">
          <div className="mb-3 h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          <p className="text-sm font-medium">Opening live camera…</p>
        </div>
      ) : null}

      {errorKind ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 px-6 backdrop-blur-md">
          <div className="glass-surface-elevated max-w-sm rounded-3xl p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-600">
              <CameraIcon className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {errorKind === 'portrait-blocked'
                ? 'Point Camera at Street Hazard'
                : 'Camera Required'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{errorText}</p>
            <button
              type="button"
              onClick={() => {
                if (errorKind === 'portrait-blocked') {
                  setErrorKind(null);
                  setErrorText(null);
                  return;
                }
                void startCamera();
              }}
              className="spring-press mt-5 w-full rounded-full bg-sky-600 py-3 text-sm font-semibold text-white shadow-md"
            >
              {errorKind === 'portrait-blocked' ? 'Retake Photo' : 'Retry Camera'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Big Round Shutter Button */}
      {cameraReady && !errorKind ? (
        <div className="absolute inset-x-0 bottom-10 z-20 flex flex-col items-center gap-3">
          <span className="rounded-full bg-black/45 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-md">
            Live camera only • Tap to capture
          </span>
          <button
            type="button"
            onClick={() => void handleSnap()}
            disabled={capturing}
            aria-label="Capture photo"
            className="spring-press flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/25 p-1.5 shadow-2xl backdrop-blur-md transition disabled:opacity-60"
          >
            <span className="h-full w-full rounded-full bg-white" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
