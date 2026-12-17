import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@core/types";
import { Button } from "@ui/Button";
import { useReportSubmit } from "./useReportSubmit";

const FALLBACK_LOCATION: LatLng = { lat: 12.3125, lng: 76.6488 };

export function CameraCapture() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [location, setLocation] = useState<LatLng>(FALLBACK_LOCATION);
  const [accuracy, setAccuracy] = useState<number>(18);
  const { submit, submitting, lastReport, error } = useReportSubmit();

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setAccuracy(pos.coords.accuracy);
      },
      () => {
        // Keep demo coordinates when geolocation permission is denied in browser preview
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraActive(true);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    setSnapshot(dataUrl.split(",")[1] ?? null);
  };

  const handleSubmit = async () => {
    if (!snapshot) return;
    await submit(snapshot, location, accuracy);
  };

  return (
    <div className="ff-card">
      <h2>Live Camera Report (No Gallery Upload)</h2>
      <p className="ff-muted">
        GPS: {location.lat.toFixed(5)}, {location.lng.toFixed(5)} (±{Math.round(accuracy)} m)
      </p>

      <div className="ff-camera-stage">
        <video ref={videoRef} playsInline muted className={cameraActive ? "ff-video" : "ff-hidden"} />
        <canvas ref={canvasRef} className="ff-hidden" />
      </div>

      <div className="ff-actions">
        <Button type="button" variant="secondary" onClick={startCamera}>
          {cameraActive ? "Camera Ready" : "Open Live Camera"}
        </Button>
        <Button type="button" onClick={capturePhoto} disabled={!cameraActive}>
          Snap Photo
        </Button>
        <Button type="button" onClick={handleSubmit} disabled={!snapshot || submitting}>
          {submitting ? "Verifying with AI..." : "Submit Report"}
        </Button>
      </div>

      {error ? <p className="ff-error">{error}</p> : null}
      {lastReport ? (
        <div className="ff-summary">
          <strong>{lastReport.category}</strong> · {lastReport.department} · Priority {lastReport.priority}
          <p>{lastReport.ai_description}</p>
        </div>
      ) : null}
    </div>
  );
}
