import { haversineDistanceMeters } from './geo';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AdTier,
  BusinessSize,
  LatLng,
  ShopCategory,
  ShopOffer,
} from './types';

let demoShops: ShopOffer[] = [
  {
    id: 'shop-001',
    name: 'Third Wave Coffee',
    offer: '15% off iced coffee while your route clears',
    offer_title: '15% off iced coffee while your route clears',
    promo_code: 'FLOW15',
    category: 'cafe',
    business_size: 'medium',
    radius_m: 1500,
    ad_tier: 'promoted',
    price_inr: 999,
    active: true,
    lat: 12.9732,
    lng: 77.5964,
  },
  {
    id: 'shop-002',
    name: 'Anand Cycle & Auto Repair',
    offer: 'Free puncture & tyre air check on detour lane',
    offer_title: 'Free puncture & tyre air check on detour lane',
    promo_code: 'SAFEWAY',
    category: 'repair',
    business_size: 'small',
    radius_m: 1200,
    ad_tier: 'promoted',
    price_inr: 299,
    active: true,
    lat: 12.9699,
    lng: 77.5928,
  },
  {
    id: 'shop-003',
    name: 'MedPlus Health Hub',
    offer: '10% off first-aid & hydration kits',
    offer_title: '10% off first-aid & hydration kits',
    promo_code: 'CARE10',
    category: 'pharmacy',
    business_size: 'enterprise',
    radius_m: 1800,
    ad_tier: 'enterprise',
    price_inr: 2499,
    active: true,
    lat: 12.9756,
    lng: 77.5991,
  },
];

const listeners = new Set<() => void>();

export function subscribeShops(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getDemoShops(): ShopOffer[] {
  return demoShops;
}

export function findNearestDemoShop(position: LatLng): ShopOffer | null {
  let nearest: ShopOffer | null = null;
  let bestDist = Infinity;

  for (const shop of demoShops) {
    const dist = haversineDistanceMeters(position, { lat: shop.lat, lng: shop.lng });
    if (dist <= shop.radius_m && dist < bestDist) {
      bestDist = dist;
      nearest = { ...shop, distance_m: Math.round(dist) };
    }
  }

  return nearest;
}

export async function fetchAllShops(): Promise<ShopOffer[]> {
  if (!isSupabaseConfigured || !supabase) {
    return demoShops;
  }

  const { data, error } = await supabase
    .from('shops_view')
    .select('*')
    .eq('active', true)
    .order('created_at', { ascending: false });

  if (error || !data || data.length === 0) return demoShops;
  return data.map((row) => ({
    ...row,
    offer: row.offer ?? row.offer_title ?? '',
    offer_title: row.offer_title ?? row.offer ?? '',
    promo_code: row.promo_code ?? 'FLOW15',
  }));
}

export interface CreateShopPromotionInput {
  name: string;
  offer_title: string;
  promo_code: string;
  category: ShopCategory;
  business_size: BusinessSize;
  radius_m: number;
  ad_tier: AdTier;
  price_inr: number;
  lat: number;
  lng: number;
}

export async function createShopPromotion(
  input: CreateShopPromotionInput,
): Promise<ShopOffer> {
  const newShop: ShopOffer = {
    id: `shop-${Date.now().toString(36)}`,
    name: input.name,
    offer: input.offer_title,
    offer_title: input.offer_title,
    promo_code: input.promo_code,
    category: input.category,
    business_size: input.business_size,
    radius_m: input.radius_m,
    ad_tier: input.ad_tier,
    price_inr: input.price_inr,
    active: true,
    lat: input.lat,
    lng: input.lng,
  };

  if (!isSupabaseConfigured || !supabase) {
    demoShops = [newShop, ...demoShops];
    listeners.forEach((fn) => fn());
    return newShop;
  }

  const { data, error } = await supabase
    .from('shops')
    .insert({
      name: input.name,
      offer: input.offer_title,
      offer_title: input.offer_title,
      promo_code: input.promo_code,
      category: input.category,
      business_size: input.business_size,
      radius_m: input.radius_m,
      ad_tier: input.ad_tier,
      price_inr: input.price_inr,
      active: true,
      geom: `SRID=4326;POINT(${input.lng} ${input.lat})`,
    })
    .select(
      'id, name, offer, offer_title, promo_code, category, business_size, radius_m, ad_tier, price_inr, active',
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not create promotion.');
  }

  const created: ShopOffer = {
    id: data.id,
    name: data.name,
    offer: data.offer,
    offer_title: data.offer_title ?? data.offer,
    promo_code: data.promo_code ?? input.promo_code,
    category: data.category ?? input.category,
    business_size: data.business_size ?? input.business_size,
    radius_m: data.radius_m ?? input.radius_m,
    ad_tier: data.ad_tier ?? input.ad_tier,
    price_inr: data.price_inr ?? input.price_inr,
    active: data.active ?? true,
    lat: input.lat,
    lng: input.lng,
  };
  listeners.forEach((fn) => fn());
  return created;
}
