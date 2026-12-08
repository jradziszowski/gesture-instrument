import { useEffect, useRef, useState } from 'react';
import { DrawingUtils, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { createHandLandmarker } from '../hand-tracking/handLandmarker';

type Props = {
  onLandmarks?: (landmarks: NormalizedLandmark[] | null) => void;
};

const WIDTH = 640;
const HEIGHT = 480;

export default function HandTracker({ onLandmarks }: Props) {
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

          
          if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const result = landmarker.detectForVideo(video, performance.now());
            const hand = result.landmarks[0] ?? null;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (hand) {
              drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, {
                color: '#00FF88',
                lineWidth: 3,
              });
              drawing.drawLandmarks(hand, { color: '#FF3366', radius: 3 });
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

 
  const mirrored = { transform: 'scaleX(-1)' } as const;

  return (
    <div>
      <div style={{ position: 'relative', width: WIDTH, height: HEIGHT, background: '#000' }}>
        <video
          ref={videoRef}
          playsInline
          muted
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', ...mirrored }}
        />
        <canvas
          ref={canvasRef}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', ...mirrored }}
        />
      </div>
      <p>
        Status: {status} | FPS: {fps}
      </p>
    </div>
  );
}
