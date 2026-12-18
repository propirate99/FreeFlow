import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { getCategoryMeta, ROUTE_COLORS } from '../../config/categories';
import type { Report } from '../../core/types';
import { reportWeight } from '../routing/reportWeight';
import { clusterCoincidentReports } from './pinClustering';

interface LiveReportsLayerProps {
  reports: Report[];
  blockingReportIds: ReadonlySet<string>;
  selectedReport: Report | null;
  onSelectReport: (report: Report) => void;
  onCloseSheet?: () => void;
}

function buildPinIcon(
  report: Report,
  isBlocking: boolean,
  isSelected: boolean,
  stackedCount = 1,
): L.DivIcon {
  const meta = getCategoryMeta(report.category);
  const pulseRing = isBlocking
    ? `<span class="ff-pin-pulse" style="border-color:${ROUTE_COLORS.blockingPulse};"></span>`
    : '';

  const isUnverified =
    report.verified === false ||
    (typeof report.confidence === 'number' &&
      report.confidence < 0.7 &&
      !report.verified &&
      report.cluster_count < 2);
  const weight = reportWeight(report);
  const isFading = weight < 0.45;
  const borderStyle = isUnverified ? `2.5px dashed #F59E0B` : `2.5px solid ${ROUTE_COLORS.pinBorder}`;
  const opacity = isFading ? '0.62' : '1';
  const countBadge =
    stackedCount > 1
      ? `<span style="
          position:absolute;
          top:-3px;
          right:-3px;
          z-index:3;
          min-width:16px;
          height:16px;
          padding:0 4px;
          border-radius:9999px;
          background:#1C1C1E;
          color:#FFFFFF;
          font-size:10px;
          font-weight:700;
          display:flex;
          align-items:center;
          justify-content:center;
          border:1.5px solid #FFFFFF;
        ">${stackedCount}</span>`
      : '';

  return L.divIcon({
    className: 'ff-live-pin-wrapper',
    iconSize: L.point(38, 38),
    iconAnchor: L.point(19, 19),
    html: `<div class="relative flex h-[38px] w-[38px] items-center justify-center" style="opacity:${opacity};">
      ${pulseRing}
      ${countBadge}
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
        border:${borderStyle};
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
  const pins = clusterCoincidentReports(
    reports,
    blockingReportIds,
    selectedReport?.id ?? null,
  );

  return (
    <>
      {pins.map(({ report, count, hasBlocking, isSelected }) => (
        <Marker
          key={report.id}
          position={[report.lat, report.lng]}
          icon={buildPinIcon(report, hasBlocking, isSelected, count)}
          eventHandlers={{
            click: () => onSelectReport(report),
          }}
        />
      ))}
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
      className="w-full"
      role="dialog"
      aria-label="Report details"
    >
      <div className="glass-surface-elevated rounded-[30px] p-4 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-900/20" />

        <div className="flex items-start gap-3.5">
          <PrivacySafeImage
            report={report}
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
              {report.verified || report.cluster_count >= 2 ? (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  ✓ Verified
                </span>
              ) : (report.confidence ?? 0.5) < 0.7 ? (
                <span className="rounded-full border border-dashed border-amber-400 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Unverified
                </span>
              ) : null}
              {typeof report.confidence === 'number' ? (
                <span className="glass-control rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {Math.round(report.confidence * 100)}% AI
                </span>
              ) : null}
              {report.department ? (
                <span className="glass-control rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                  {report.department}
                </span>
              ) : null}
              {(report.confirm_count ?? 0) > 0 || (report.deny_count ?? 0) > 0 ? (
                <span className="glass-control rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  👍 {report.confirm_count ?? 0} • ✅ {report.deny_count ?? 0}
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
