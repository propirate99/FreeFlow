import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoState, GeoStatus } from '../../core/types';

const ACCURACY_THRESHOLD_METERS = 100;

export function useGeolocation(): GeoState {
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [speed, setSpeed] = useState<number | null>(null);
  const [status, setStatus] = useState<GeoStatus>('improving');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);

  const clearWatcher = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setErrorMessage('Geolocation is not supported on this device.');
      return;
    }

    clearWatcher();
    setStatus('improving');
    setErrorMessage(null);

    const handlePosition = (pos: GeolocationPosition) => {
      const nextAcc = Math.round(pos.coords.accuracy);
      setLat(pos.coords.latitude);
      setLng(pos.coords.longitude);
      setAccuracy(nextAcc);
      setSpeed(
        typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
          ? pos.coords.speed
          : null,
      );

      if (nextAcc <= ACCURACY_THRESHOLD_METERS) {
        setStatus('ready');
      } else {
        setStatus('improving');
      }
    };

    const handleError = (err: GeolocationPositionError) => {
      if (err.code === err.PERMISSION_DENIED) {
        setStatus('denied');
        setErrorMessage(
          'Location permission denied. Enable GPS access in browser settings so municipal crews receive exact coordinates.',
        );
      } else if (err.code === err.TIMEOUT) {
        setStatus((prev) => (prev === 'ready' ? 'ready' : 'improving'));
        setErrorMessage('GPS signal is weak — move outdoors or tap Retry.');
      } else {
        setStatus('error');
        setErrorMessage('Unable to lock onto GPS signal. Tap Retry to try again.');
      }
    };

    const geoOptions: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    };

    navigator.geolocation.getCurrentPosition(handlePosition, handleError, geoOptions);
    watchIdRef.current = navigator.geolocation.watchPosition(
      handlePosition,
      handleError,
      geoOptions,
    );
  }, [clearWatcher]);

  useEffect(() => {
    startTracking();
    return () => {
      clearWatcher();
    };
  }, [startTracking, clearWatcher]);

  return {
    lat,
    lng,
    accuracy,
    speed,
    status,
    errorMessage,
    retry: startTracking,
  };
}
