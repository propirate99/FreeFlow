import { useEffect, useMemo, useRef } from 'react';
import L from '../../core/leafletGlobal';
import 'leaflet/dist/leaflet.css';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { getCategoryMeta } from '../../config/categories';
import { MAP_CONFIG } from '../../config/maps';
import { hasHumanPrivacyRisk } from '../../core/privacyFilter';
import type { Report } from '../../core/types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface ClusterLayerProps {
  reports: Report[];
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
}

function ClusterLayer({
  reports,
  selectedReportId,
  onSelectReport,
}: ClusterLayerProps) {
  const map = useMap();
  const clusterGroupRef = useRef<MarkerClusterGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    containerRef.current = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (!clusterGroupRef.current) {
      clusterGroupRef.current = new MarkerClusterGroup({
        maxClusterRadius: 46,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        iconCreateFunction: (cluster) => {
          const count = cluster.getChildCount();
          const size = count >= 10 ? 44 : 36;
          return L.divIcon({
            html: `<div class="ff-cluster-bubble" style="width:${size}px;height:${size}px;font-size:13px;">${count}</div>`,
            className: 'ff-cluster-wrapper',
            iconSize: L.point(size, size),
          });
        },
      });
      map.addLayer(clusterGroupRef.current as unknown as L.Layer);
    }

    const group = clusterGroupRef.current;
    group.clearLayers();
    markerMapRef.current.clear();

    reports.forEach((report) => {
      const meta = getCategoryMeta(report.category);
      const isSelected = report.id === selectedReportId;

      const icon = L.divIcon({
        className: 'ff-pin-icon',
        iconSize: L.point(38, 38),
        iconAnchor: L.point(19, 19),
        html: `<div style="
          width:36px;
          height:36px;
          border-radius:9999px;
          background:${meta.color};
          color:#ffffff;
          display:flex;
          align-items:center;
          justify-content:center;
          font-size:17px;
          border:${isSelected ? '3px solid #1C1C1E' : '2.5px solid #FFFFFF'};
          box-shadow:${
            isSelected
              ? '0 0 0 5px rgba(14, 165, 233, 0.35), 0 8px 18px rgba(15,23,42,0.3)'
              : '0 6px 14px rgba(15,23,42,0.28)'
          };
          transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};
        ">${meta.emoji}</div>`,
      });

      const marker = L.marker([report.lat, report.lng], { icon });

      const previewHtml = hasHumanPrivacyRisk(report)
        ? `<div style="width:100%;height:84px;border-radius:12px;margin-bottom:8px;background:rgba(15,23,42,0.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;border:1px solid rgba(255,255,255,0.6);">
            <span style="font-size:18px;">🛡️</span>
            <span style="font-size:11px;font-weight:700;color:#1C1C1E;">Human / Privacy Hidden</span>
          </div>`
        : `<img
            src="${escapeHtml(report.image_url ?? '')}"
            alt="${escapeHtml(meta.label)}"
            style="width:100%;height:110px;object-fit:cover;border-radius:12px;margin-bottom:8px;"
          />`;

      const popupHtml = `
        <div style="min-width:210px;max-width:240px;font-family:Inter,sans-serif;">
          ${previewHtml}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:13px;">${meta.emoji} ${escapeHtml(meta.label)}</strong>
            <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(14,165,233,0.14);color:#0369A1;">
              S${report.severity} • Cluster ${report.cluster_count}
            </span>
          </div>
          <p style="font-size:12px;color:#48484A;margin:6px 0 4px;">
            ${escapeHtml(report.ai_description ?? 'Citizen live submission')}
          </p>
          <div style="font-size:11px;color:#1C1C1E;font-weight:600;margin-top:4px;">
            Dept: ${escapeHtml(report.department ?? 'Unassigned')} • Status: ${escapeHtml(
              report.status.replace('_', ' '),
            )}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        onSelectReport(report.id);
      });

      markerMapRef.current.set(report.id, marker);
      group.addLayer(marker);
    });
  }, [map, reports, selectedReportId, onSelectReport]);

  useEffect(() => {
    if (!selectedReportId) return;
    const marker = markerMapRef.current.get(selectedReportId);
    const group = clusterGroupRef.current;
    if (!marker || !group) return;

    const targetLatLng = marker.getLatLng();
    if (typeof group.zoomToShowLayer === 'function') {
      group.zoomToShowLayer(marker, () => {
        map.panTo(targetLatLng, { animate: true });
        marker.openPopup();
      });
    } else {
      map.flyTo(targetLatLng, Math.max(map.getZoom(), 15), { duration: 0.45 });
      marker.openPopup();
    }
  }, [map, selectedReportId]);

  useEffect(() => {
    return () => {
      if (clusterGroupRef.current) {
        map.removeLayer(clusterGroupRef.current as unknown as L.Layer);
        clusterGroupRef.current = null;
      }
    };
  }, [map]);

  return null;
}

interface ClusterMapProps {
  reports: Report[];
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
}

export function ClusterMap({
  reports,
  selectedReportId,
  onSelectReport,
}: ClusterMapProps) {
  const initialCenter = useMemo<[number, number]>(() => {
    if (reports.length > 0) {
      return [reports[0].lat, reports[0].lng];
    }
    return [12.9716, 77.5946];
  }, [reports]);

  return (
    <div className="glass-surface relative overflow-hidden rounded-3xl p-2">
      <div className="relative z-0 isolate h-[460px] w-full overflow-hidden rounded-[22px] lg:h-[600px]">
        <MapContainer
          center={initialCenter}
          zoom={13}
          scrollWheelZoom
          className="relative z-0 isolate h-full w-full"
        >
          <TileLayer
            attribution={MAP_CONFIG.tileAttribution}
            url={MAP_CONFIG.tileUrl}
          />
          <ClusterLayer
            reports={reports}
            selectedReportId={selectedReportId}
            onSelectReport={onSelectReport}
          />
        </MapContainer>
      </div>
    </div>
  );
}
