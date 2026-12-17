import { useRef, useState, type FormEvent } from 'react';
import { SearchIcon } from '../../components/Icons';
import type { NominatimPlace } from '../../core/types';

interface RawNominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface DestinationSearchProps {
  selectedDestination: NominatimPlace | null;
  onSelectDestination: (place: NominatimPlace) => void;
  onClearDestination: () => void;
}

const MIN_INTERVAL_MS = 1000;

export function DestinationSearch({
  selectedDestination,
  onSelectDestination,
  onClearDestination,
}: DestinationSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NominatimPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  const lastRequestAtRef = useRef<number>(0);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setStatusMessage('Enter a street, landmark, or destination to search.');
      setHasError(false);
      setResults([]);
      return;
    }

    // Enforce Nominatim policy: max 1 request per second
    const now = Date.now();
    const elapsed = now - lastRequestAtRef.current;
    if (elapsed < MIN_INTERVAL_MS) {
      setStatusMessage('Please wait 1 second between searches.');
      setHasError(false);
      return;
    }

    lastRequestAtRef.current = now;
    setSearching(true);
    setStatusMessage(null);
    setHasError(false);

    try {
      const baseUrl =
        import.meta.env.VITE_NOMINATIM_BASE_URL ?? 'https://nominatim.openstreetmap.org';
      const url = `${baseUrl}/search?format=json&q=${encodeURIComponent(
        trimmed,
      )}&limit=5`;

      const response = await fetch(url, {
        headers: {
          'Accept-Language': navigator.language || 'en',
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Search service error (${response.status})`);
      }

      const data = (await response.json()) as RawNominatimItem[];
      const parsed: NominatimPlace[] = data.map((item) => ({
        place_id: item.place_id,
        display_name: item.display_name,
        lat: Number(item.lat),
        lng: Number(item.lon),
      }));

      setResults(parsed);
      if (parsed.length === 0) {
        setStatusMessage(`No destinations found for "${trimmed}". Try a nearby landmark.`);
      }
    } catch (err) {
      setResults([]);
      setHasError(true);
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Could not reach Nominatim search service.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handlePickPlace = (place: NominatimPlace) => {
    setQuery(place.display_name.split(',').slice(0, 2).join(','));
    setResults([]);
    setStatusMessage(null);
    onSelectDestination(place);
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setStatusMessage(null);
    setHasError(false);
    onClearDestination();
  };

  return (
    <div className="w-full">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="glass-surface-elevated flex items-center gap-2 rounded-full px-3.5 py-2 shadow-lg"
      >
        <SearchIcon className="text-secondary-ink h-4 w-4 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Where to? (press Enter to search)"
          aria-label="Destination search"
          className="text-primary-ink placeholder:text-secondary-ink min-w-0 flex-1 bg-transparent text-sm outline-none"
        />

        {query || selectedDestination ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear destination"
            className="glass-control flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-700"
          >
            ✕
          </button>
        ) : null}

        <button
          type="submit"
          disabled={searching}
          className="spring-press shrink-0 rounded-full bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm disabled:opacity-60"
        >
          {searching ? 'Finding…' : 'Go'}
        </button>
      </form>

      {statusMessage ? (
        <div
          className={`glass-surface-elevated mt-2 rounded-2xl px-4 py-2.5 text-xs font-medium shadow-lg ${
            hasError ? 'border-rose-300 text-rose-800' : 'text-primary-ink'
          }`}
        >
          {statusMessage}
        </div>
      ) : null}

      {results.length > 0 ? (
        <ul
          aria-label="Destination search results"
          className="glass-surface-elevated mt-2 divide-y divide-white/40 overflow-hidden rounded-3xl shadow-xl"
        >
          {results.map((place) => (
            <li key={place.place_id}>
              <button
                type="button"
                onClick={() => handlePickPlace(place)}
                className="text-primary-ink block w-full px-4 py-3 text-left text-xs font-medium transition hover:bg-white/45"
              >
                <span className="line-clamp-2 leading-snug">{place.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
