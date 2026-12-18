import { useState, type ChangeEvent } from 'react';
import { getCategoryMeta } from '../../config/categories';
import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { updateDemoReport } from '../../core/demoStore';
import { eventBus } from '../../core/eventBus';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type { Report } from '../../core/types';

interface ResolveModalProps {
  report: Report | null;
  onClose: () => void;
  onResolvedOptimistic: (reportId: string, afterUrl: string | null) => void;
  onRollback: () => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read photo file.'));
    };
    reader.onerror = () => reject(new Error('Photo read error.'));
    reader.readAsDataURL(file);
  });
}

export function ResolveModal({
  report,
  onClose,
  onResolvedOptimistic,
  onRollback,
}: ResolveModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!report) return null;

  const meta = getCategoryMeta(report.category);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    setError(null);
    if (selected) {
      setPreview(URL.createObjectURL(selected));
    } else {
      setPreview(null);
    }
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);

    let afterUrl: string | null = null;

    try {
      if (file) {
        if (isSupabaseConfigured && supabase) {
          const path = `resolved/${report.id}-${Date.now()}.jpg`;
          const { error: uploadErr } = await supabase.storage
            .from('report-images')
            .upload(path, file, { contentType: file.type || 'image/jpeg' });
          if (uploadErr) {
            throw new Error(`Photo upload failed: ${uploadErr.message}`);
          }
          afterUrl = supabase.storage.from('report-images').getPublicUrl(path)
            .data.publicUrl;
        } else {
          afterUrl = await fileToDataUrl(file);
        }
      }

      onResolvedOptimistic(report.id, afterUrl);

      if (isSupabaseConfigured && supabase) {
        const { error: rpcErr } = await supabase.rpc('resolve_report', {
          p_id: report.id,
          p_after_url: afterUrl,
        });
        if (rpcErr) {
          onRollback();
          throw new Error(rpcErr.message);
        }
      } else {
        updateDemoReport(report.id, {
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          after_image_url: afterUrl,
          payout_status: 'paid',
        });
      }

      const resolvedReport: Report = {
        ...report,
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        after_image_url: afterUrl,
        payout_status: 'paid',
      };
      eventBus.emit('report:resolved', resolvedReport);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Resolve report with proof"
    >
      <div
        className="glass-surface-elevated w-full max-w-md rounded-[32px] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-primary-ink text-lg font-bold">
              Confirm Clearance & Resolve
            </h2>
            <p className="text-secondary-ink mt-0.5 text-xs">
              {meta.emoji} {meta.label} • {report.department ?? 'Dispatch Crew'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resolve modal"
            className="glass-control flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-secondary-ink mb-1 text-[11px] font-semibold uppercase">
                Before
              </p>
              <PrivacySafeImage
                report={report}
                allowRevealForAdmin
                className="h-28 w-full rounded-2xl border border-white/60 object-cover"
              />
            </div>
            <div>
              <p className="text-secondary-ink mb-1 text-[11px] font-semibold uppercase">
                After (Optional)
              </p>
              {preview ? (
                <img
                  src={preview}
                  alt="After clearance preview"
                  className="h-28 w-full rounded-2xl border border-white/60 object-cover"
                />
              ) : (
                <label className="glass-control flex h-28 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-dashed text-center text-xs font-medium text-sky-700">
                  <span>+ Upload Proof</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {error ? (
            <div className="rounded-2xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          ) : null}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="glass-control spring-press flex-1 rounded-full py-2.5 text-xs font-semibold text-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={submitting}
              className="spring-press flex-1 rounded-full bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-700 disabled:opacity-55"
            >
              {submitting ? 'Resolving…' : 'Confirm Resolved'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
