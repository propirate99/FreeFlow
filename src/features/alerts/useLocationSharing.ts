import { useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type { LatLng } from '../../core/types';

const ANON_USER_KEY = 'freeflow_anon_user_uuid';
const UPSERT_THROTTLE_MS = 30_000;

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
  permissionDenied: boolean;
}

export function useLocationSharing(enabled = true): SharedLocationState {
  const [position, setPosition] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const lastUpsertAtRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || !('geolocation' in navigator)) return;

    const userId = getOrCreateAnonymousUserId();

    const maybeUpsert = async (
      lat: number,
      lng: number,
      nextHeading: number | null,
    ) => {
      if (!isSupabaseConfigured || !supabase) return;
      const now = Date.now();
      if (now - lastUpsertAtRef.current < UPSERT_THROTTLE_MS) return;
      lastUpsertAtRef.current = now;

      try {
        await supabase.rpc('upsert_location', {
          p_user: userId,
          p_lat: lat,
          p_lng: lng,
          p_heading: nextHeading,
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

        setPosition(nextPos);
        setHeading(validHeading);
        void maybeUpsert(nextPos.lat, nextPos.lng, validHeading);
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

  return { position, heading, permissionDenied };
}
