import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DrawingUtils, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { createHandLandmarker } from '../hand-tracking/handLandmarker';

type Props = {
  /** Wywoływane dla każdej nowej klatki: 21 landmarków lub null, gdy brak dłoni. */
  onLandmarks?: (landmarks: NormalizedLandmark[] | null) => void;
  /** Element rysowany na obrazie z kamery (np. etykieta rozpoznanego gestu). */
  overlay?: ReactNode;
};

const WIDTH = 640;
const HEIGHT = 480;

export default function HandTracker({ onLandmarks, overlay }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onLandmarksRef = useRef(onLandmarks);
  onLandmarksRef.current = onLandmarks;

  const [status, setStatus] = useState('Ładowanie modelu...');
  const [fps, setFps] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let landmarker: HandLandmarker | null = null;

    async function init() {
      try {
        landmarker = await createHandLandmarker();
        if (cancelled) {
          landmarker.close();
          landmarker = null;
          return;
        }

        setStatus('Uruchamianie kamery...');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: WIDTH, height: HEIGHT, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current!;
        const canvas = canvasRef.current!;
        video.srcObject = stream;
        await video.play();
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext('2d')!;
        const drawing = new DrawingUtils(ctx);
        let lastVideoTime = -1;
        let frames = 0;
        let lastFpsTime = performance.now();

        setStatus('Działa');

        const loop = () => {
          if (cancelled || !landmarker) return;

          // przetwarzamy tylko nowe klatki z kamery
          if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const result = landmarker.detectForVideo(video, performance.now());
            const hand = result.landmarks[0] ?? null;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (hand) {
              drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, {
                color: '#7cf5b8',
                lineWidth: 3,
              });
              drawing.drawLandmarks(hand, { color: '#ff5c8a', radius: 3 });
            }
            onLandmarksRef.current?.(hand);

            frames++;
            const now = performance.now();
            if (now - lastFpsTime >= 1000) {
              setFps(frames);
              frames = 0;
              lastFpsTime = now;
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        setStatus(`Błąd: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
    };
  }, []);

  return (
    <div className="card flush">
      <div className="stage">
        <video ref={videoRef} playsInline muted />
        <canvas ref={canvasRef} />
        {overlay}
      </div>
      <div className="stage-status">
        <span>{status}</span>
        <span>{fps} FPS</span>
      </div>
    </div>
  );
}
