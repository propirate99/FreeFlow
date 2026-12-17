import { useMemo, useState } from 'react';
import { CATEGORIES } from '../../config/categories';
import type { CategoryId, ReportType } from '../../core/types';

interface CategoryChipsProps {
  selectedCategory: CategoryId | null;
  onSelect: (category: CategoryId | null) => void;
}

type TypeFilter = 'all' | ReportType;

export function CategoryChips({ selectedCategory, onSelect }: CategoryChipsProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  const visibleCategories = useMemo(() => {
    if (typeFilter === 'all') return CATEGORIES;
    return CATEGORIES.filter((cat) => cat.type === typeFilter);
  }, [typeFilter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-primary-ink text-xs font-semibold uppercase tracking-wider">
            Optional Hint
          </p>
          <p className="text-secondary-ink text-[11px]">
            AI verifies category, severity &amp; department automatically in background
          </p>
        </div>

        {/* Blockage / Cleanliness Toggle */}
        <div
          className="glass-control inline-flex items-center p-1"
          role="group"
          aria-label="Blockage or Cleanliness filter"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'blockage', label: 'Blockage' },
              { id: 'cleanliness', label: 'Cleanliness' },
            ] as const
          ).map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-white/85 text-slate-900 shadow-sm'
                    : 'text-secondary-ink hover:text-primary-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Chips — Nothing pre-selected */}
      <div className="flex flex-wrap gap-2">
        {visibleCategories.map((item) => {
          const isSelected = selectedCategory === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(isSelected ? null : item.id)}
              aria-pressed={isSelected}
              className={`spring-press flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition ${
                isSelected
                  ? 'border-sky-500 bg-sky-600 text-white shadow-md shadow-sky-600/25'
                  : 'glass-control text-primary-ink hover:bg-white/60'
              }`}
            >
              <span className="text-base leading-none">{item.emoji}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
