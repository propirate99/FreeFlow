import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../../core/AppContext';
import {
  createShopPromotion,
  fetchAllShops,
  subscribeShops,
} from '../../core/shopsStore';
import type {
  AdTier,
  BusinessSize,
  ShopCategory,
  ShopOffer,
} from '../../core/types';
import { DEMO_FALLBACK_CENTER } from '../../ui/MapView';

const TIER_PRICING: Record<AdTier, { label: string; radius: number; price: number }> = {
  free: { label: 'Starter Listing', radius: 600, price: 0 },
  promoted: { label: 'Corridor Boost (Small Biz)', radius: 1500, price: 299 },
  enterprise: { label: 'District Wide (Enterprise)', radius: 3000, price: 2499 },
};

export function BusinessPortalScreen() {
  const { pushToast } = useApp();
  const [shops, setShops] = useState<ShopOffer[]>([]);
  const [name, setName] = useState('');
  const [offerTitle, setOfferTitle] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [category, setCategory] = useState<ShopCategory>('cafe');
  const [businessSize, setBusinessSize] = useState<BusinessSize>('small');
  const [tier, setTier] = useState<AdTier>('promoted');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchAllShops().then(setShops);
    return subscribeShops(() => {
      void fetchAllShops().then(setShops);
    });
  }, []);

  const handlePublish = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !offerTitle.trim() || !promoCode.trim()) return;
    setSaving(true);
    try {
      const cfg = TIER_PRICING[tier];
      await createShopPromotion({
        name: name.trim(),
        offer_title: offerTitle.trim(),
        promo_code: promoCode.trim().toUpperCase(),
        category,
        business_size: businessSize,
        radius_m: cfg.radius,
        ad_tier: tier,
        price_inr: cfg.price,
        lat: DEMO_FALLBACK_CENTER.lat + (Math.random() - 0.5) * 0.004,
        lng: DEMO_FALLBACK_CENTER.lng + (Math.random() - 0.5) * 0.004,
      });
      setName('');
      setOfferTitle('');
      setPromoCode('');
      pushToast('Local promotion published to nearby drivers!', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to publish', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalAdRevenue = shops.reduce((sum, s) => sum + (s.price_inr ?? 299), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-[28px] px-6 py-5">
        <div>
          <h1 className="text-primary-ink text-2xl font-bold tracking-tight">
            Local Corridor Offers & Revenue
          </h1>
          <p className="text-secondary-ink mt-1 text-sm">
            Small-to-big local businesses reach commuters navigating around nearby detours.
          </p>
        </div>
        <div className="glass-control rounded-2xl px-4 py-2 text-right">
          <p className="text-secondary-ink text-[11px] font-semibold uppercase">
            Platform Revenue
          </p>
          <p className="text-xl font-bold text-emerald-700">₹{totalAdRevenue}</p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="glass-surface space-y-4 rounded-[28px] p-5 lg:col-span-5"
        >
          <h2 className="text-primary-ink text-base font-bold">
            Launch Geo-Fenced Offer
          </h2>

          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Business name (e.g. Sharma Chai Point)"
            className="glass-control text-primary-ink w-full rounded-2xl px-4 py-2.5 text-sm outline-none"
          />

          <input
            type="text"
            required
            value={offerTitle}
            onChange={(e) => setOfferTitle(e.target.value)}
            placeholder="Offer (e.g. 20% off hot snacks on detour)"
            className="glass-control text-primary-ink w-full rounded-2xl px-4 py-2.5 text-sm outline-none"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Code (e.g. DETOUR20)"
              className="glass-control text-primary-ink w-full rounded-2xl px-3.5 py-2.5 text-xs uppercase outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ShopCategory)}
              className="glass-control text-primary-ink w-full rounded-2xl px-3 py-2.5 text-xs font-medium outline-none"
            >
              <option value="cafe">Cafe / Tea</option>
              <option value="restaurant">Restaurant</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="grocery">Grocery</option>
              <option value="repair">Auto / Repair</option>
              <option value="retail">Retail Store</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={businessSize}
              onChange={(e) => setBusinessSize(e.target.value as BusinessSize)}
              className="glass-control text-primary-ink w-full rounded-2xl px-3 py-2.5 text-xs font-medium outline-none"
            >
              <option value="small">Small Business</option>
              <option value="medium">Medium Business</option>
              <option value="enterprise">Large / Enterprise</option>
            </select>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as AdTier)}
              className="glass-control text-primary-ink w-full rounded-2xl px-3 py-2.5 text-xs font-medium outline-none"
            >
              <option value="free">Starter (600m • ₹0)</option>
              <option value="promoted">Boost (1.5km • ₹299)</option>
              <option value="enterprise">District (3km • ₹2,499)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="spring-press w-full rounded-full bg-sky-600 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-600/25 disabled:opacity-50"
          >
            {saving ? 'Publishing…' : 'Publish Offer'}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-7">
          {shops.map((shop) => (
            <div
              key={shop.id}
              className="glass-surface flex items-center justify-between gap-4 rounded-3xl p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-primary-ink text-sm font-bold">{shop.name}</span>
                  <span className="glass-control rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase">
                    {shop.business_size ?? 'small'}
                  </span>
                </div>
                <p className="text-secondary-ink mt-1 text-xs">
                  {shop.offer_title ?? shop.offer}
                </p>
                <p className="text-secondary-ink mt-1 text-[11px]">
                  Radius: {(shop.radius_m / 1000).toFixed(1)} km • Code:{' '}
                  <strong className="text-primary-ink">{shop.promo_code ?? 'FLOW15'}</strong>
                </p>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-800">
                ₹{shop.price_inr ?? 299}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
