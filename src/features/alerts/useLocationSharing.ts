import { useEffect, useRef, useState } from 'react';
import { haversineDistanceMeters } from '../../core/geo';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import { coarse } from '../../core/tiles';
import type { LatLng } from '../../core/types';
import { getStoredConsent } from '../privacy/PrivacyConsentModal';

const ANON_USER_KEY = 'freeflow_anon_user_uuid';
const UPSERT_THROTTLE_MS = 30_000;
const MIN_MOVE_METERS = 100;

export function getOrCreateAnonymousUserId(): string {
  try {
    const existing = localStorage.getItem(ANON_USER_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `00000000-0000-4000-8000-${Date.now().toString().padStart(12, '0').slice(-12)}`;
    localStorage.setItem(ANON_USER_KEY, generated);
    return generated;
  } catch {
    return '00000000-0000-4000-8000-000000000001';
  }
}

export interface SharedLocationState {
  position: LatLng | null;
  heading: number | null;
  speed: number | null;
  permissionDenied: boolean;
}

export function useLocationSharing(enabled = true): SharedLocationState {
  const [position, setPosition] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [speed, setSpeed] = useState<number | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const lastUpsertAtRef = useRef<number>(0);
  const lastUploadedPosRef = useRef<LatLng | null>(null);

  useEffect(() => {
    if (!enabled || !('geolocation' in navigator)) return;

    const userId = getOrCreateAnonymousUserId();

    const maybeUpsert = async (
      lat: number,
      lng: number,
      nextHeading: number | null,
      nextSpeed: number | null,
    ) => {
      const consent = getStoredConsent();
      if (!consent.locationSharing) return;
      if (!isSupabaseConfigured || !supabase) return;

      const now = Date.now();
      const elapsed = now - lastUpsertAtRef.current;
      const movedMeters = lastUploadedPosRef.current
        ? haversineDistanceMeters(lastUploadedPosRef.current, { lat, lng })
        : Infinity;

      // Adaptive privacy & scale upload: only write when moved > 100 m or >= 30 s elapsed
      if (movedMeters <= MIN_MOVE_METERS && elapsed < UPSERT_THROTTLE_MS) {
        return;
      }

      lastUpsertAtRef.current = now;
      lastUploadedPosRef.current = { lat, lng };

      try {
        await supabase.rpc('upsert_location', {
          p_user: userId,
          p_lat: coarse(lat),
          p_lng: coarse(lng),
          p_heading: nextHeading,
          p_speed: nextSpeed,
        });
      } catch {
        // Ignore network / unmigrated RPC failures for background location sharing
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionDenied(false);
        const nextPos: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const rawHeading = pos.coords.heading;
        const validHeading =
          typeof rawHeading === 'number' && !Number.isNaN(rawHeading)
            ? rawHeading
            : null;
        const rawSpeed = pos.coords.speed;
        const validSpeed =
          typeof rawSpeed === 'number' && !Number.isNaN(rawSpeed) && rawSpeed >= 0
            ? rawSpeed
            : null;

        setPosition(nextPos);
        setHeading(validHeading);
        setSpeed(validSpeed);
        void maybeUpsert(nextPos.lat, nextPos.lng, validHeading, validSpeed);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionDenied(true);
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled]);

  return { position, heading, speed, permissionDenied };
}
