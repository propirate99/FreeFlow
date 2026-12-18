import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isIosSafariNotInstalled, urlBase64ToUint8Array } from '../src/features/alerts/webPush';
import { isAppleDevice } from '../src/features/routing/mapsHandoff';

describe('Web Push VAPID decoding & companion Maps helpers', () => {
  it('decodes a valid 65-byte uncompressed P-256 VAPID public key', () => {
    const samplePub =
      'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    const bytes = urlBase64ToUint8Array(samplePub);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(0x04);
  });

  it('detects Apple platforms cleanly and keeps iOS Safari install check SSR-safe', () => {
    expect(
      isAppleDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15'),
    ).toBe(true);
    expect(isAppleDevice('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe(false);
    expect(isIosSafariNotInstalled()).toBe(false);
  });

  it('includes push-sw.js handler for push and notificationclick actions', () => {
    const swPath = resolve(process.cwd(), 'public/push-sw.js');
    expect(existsSync(swPath)).toBe(true);
    const swSource = readFileSync(swPath, 'utf8');
    expect(swSource).toContain("addEventListener('push'");
    expect(swSource).toContain("addEventListener('notificationclick'");
    expect(swSource).toContain('google-maps');
    expect(swSource).toContain('apple-maps');
  });
});
