import { useState } from "react";
import { eventBus } from "@core/eventBus";
import type { CivicReport, LatLng } from "@core/types";
import { submitCivicReport } from "./api";

export function useReportSubmit() {
  const [submitting, setSubmitting] = useState(false);
  const [lastReport, setLastReport] = useState<CivicReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (imageBase64: string, location: LatLng, gpsAccuracy: number) => {
    setSubmitting(true);
    setError(null);
    try {
      const report = await submitCivicReport({
        imageBase64,
        location,
        gpsAccuracy,
      });
      setLastReport(report);
      eventBus.emit("toast:show", {
        message: report.is_real
          ? `Verified & routed to ${report.department} (severity ${report.severity})`
          : "Photo rejected by anti-fake AI check.",
        kind: report.is_real ? "success" : "warning",
      });
      return report;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to submit report.";
      setError(message);
      eventBus.emit("toast:show", { message, kind: "error" });
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  return { submit, submitting, lastReport, error };
}
