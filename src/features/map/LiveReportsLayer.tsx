import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { getCategoryMeta, ROUTE_COLORS } from '../../config/categories';
import type { Report } from '../../core/types';

interface LiveReportsLayerProps {
  reports: Report[];
  blockingReportIds: ReadonlySet<string>;
  selectedReport: Report | null;
  onSelectReport: (report: Report) => void;
  onCloseSheet?: () => void;
}

function buildPinIcon(report: Report, isBlocking: boolean, isSelected: boolean): L.DivIcon {
  const meta = getCategoryMeta(report.category);
  const pulseRing = isBlocking
    ? `<span class="ff-pin-pulse" style="border-color:${ROUTE_COLORS.blockingPulse};"></span>`
    : '';

  return L.divIcon({
    className: 'ff-live-pin-wrapper',
    iconSize: L.point(38, 38),
    iconAnchor: L.point(19, 19),
    html: `<div class="relative flex h-[38px] w-[38px] items-center justify-center">
      ${pulseRing}
      <div style="
        position:relative;
        z-index:2;
        width:${isSelected ? 38 : 34}px;
        height:${isSelected ? 38 : 34}px;
        border-radius:9999px;
        background:${meta.color};
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:17px;
        border:2.5px solid ${ROUTE_COLORS.pinBorder};
        box-shadow:0 6px 14px rgba(15, 23, 42, 0.28);
      ">${meta.emoji}</div>
    </div>`,
  });
}

export function LiveReportsLayer({
  reports,
  blockingReportIds,
  selectedReport,
  onSelectReport,
}: LiveReportsLayerProps) {
  return (
    <>
      {reports.map((report) => {
        const isBlocking = blockingReportIds.has(report.id);
        const isSelected = selectedReport?.id === report.id;

        return (
          <Marker
            key={report.id}
            position={[report.lat, report.lng]}
            icon={buildPinIcon(report, isBlocking, isSelected)}
            eventHandlers={{
              click: () => onSelectReport(report),
            }}
          />
        );
      })}
    </>
  );
}

interface ReportBottomSheetProps {
  report: Report | null;
  onClose: () => void;
}

export function ReportBottomSheet({ report, onClose }: ReportBottomSheetProps) {
  if (!report) return null;

  const meta = getCategoryMeta(report.category);

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl px-3 pb-3"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      role="dialog"
      aria-label="Report details"
    >
      <div className="glass-surface-elevated rounded-[30px] p-4 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-900/20" />

        <div className="flex items-start gap-3.5">
          <img
            src={report.image_url}
            alt={meta.label}
            className="h-24 w-28 shrink-0 rounded-2xl border border-white/60 object-cover shadow-sm"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-sm text-white shadow-sm"
                  style={{ backgroundColor: meta.color }}
                >
                  {meta.emoji}
                </span>
                <div>
                  <h3 className="text-primary-ink text-sm font-bold leading-tight">
                    {meta.label}
                  </h3>
                  <span className="text-secondary-ink text-[11px] font-medium capitalize">
                    Status: {report.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close report details"
                className="glass-control flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                style={{ backgroundColor: meta.color }}
              >
                Severity {report.severity}/5
              </span>
              {report.department ? (
                <span className="glass-control rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                  {report.department}
                </span>
              ) : null}
            </div>

            <p className="text-secondary-ink mt-2 text-xs leading-relaxed">
              {report.ai_description ?? 'Live photo report captured at scene.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
