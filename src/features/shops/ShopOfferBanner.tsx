import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../../core/AppContext';
import type { ShopOffer } from '../../core/types';

export function ShopOfferBanner({ offer }: { offer: ShopOffer | null }) {
  const { pushToast } = useApp();
  const navigate = useNavigate();
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  if (!offer || offer.id === dismissedId) return null;

  const sizeLabel =
    offer.business_size === 'small'
      ? 'Local Small Biz'
      : offer.business_size === 'medium'
        ? 'Neighborhood Biz'
        : 'Partner Store';

  const promoCode = offer.promo_code ?? 'FLOW15';
  const headline = offer.offer_title ?? offer.offer;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promoCode);
      pushToast(`Promo code ${promoCode} copied!`, 'success');
    } catch {
      pushToast(`Use code: ${promoCode}`, 'info');
    }
  };

  return (
    <div className="glass-surface-elevated pointer-events-auto mt-2 flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-lg">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-900">
            {sizeLabel}
          </span>
          <span className="text-primary-ink truncate text-xs font-bold">
            {offer.name}
          </span>
          {typeof offer.distance_m === 'number' ? (
            <span className="text-secondary-ink text-[11px]">
              • {Math.round(offer.distance_m)} m
            </span>
          ) : null}
        </div>
        <p className="text-secondary-ink truncate text-[11px]">{headline}</p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="spring-press rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-white shadow-sm"
        >
          {promoCode}
        </button>
        <button
          type="button"
          onClick={() => navigate('/offers')}
          className="glass-control rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-800"
        >
          Promote
        </button>
        <button
          type="button"
          onClick={() => setDismissedId(offer.id)}
          aria-label="Hide offer"
          className="text-secondary-ink px-1 text-xs font-bold"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
