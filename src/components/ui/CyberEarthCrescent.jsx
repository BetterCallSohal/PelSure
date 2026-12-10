import React, { useEffect, useRef } from "react";
import worldLandDots from "../../data/worldLandDots.json";

// Convert (lat, lon) to 3D Cartesian coordinates on unit sphere
const latLonTo3D = (lat, lon, r = 1.0) => {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return {
    x: -r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.cos(phi),
    z: r * Math.sin(phi) * Math.sin(theta)
  };
};

// Pre-compute 3D Cartesian coordinates in high-speed typed arrays
const DOTS_COUNT = worldLandDots.length;
const DOTS_X = new Float32Array(DOTS_COUNT);
const DOTS_Y = new Float32Array(DOTS_COUNT);
const DOTS_Z = new Float32Array(DOTS_COUNT);

for (let i = 0; i < DOTS_COUNT; i++) {
  const [lat, lon] = worldLandDots[i];
  const p = latLonTo3D(lat, lon, 1.0);
  DOTS_X[i] = p.x;
  DOTS_Y[i] = p.y;
  DOTS_Z[i] = p.z;
}

// Precompute a beautiful Fibonacci sphere for the "Oceans"
// 900 dots provides a dense, solid holographic boundary touching the laser rim
const OCEAN_DOTS_COUNT = 900;
const OCEAN_X = new Float32Array(OCEAN_DOTS_COUNT);
const OCEAN_Y = new Float32Array(OCEAN_DOTS_COUNT);
const OCEAN_Z = new Float32Array(OCEAN_DOTS_COUNT);
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

for (let i = 0; i < OCEAN_DOTS_COUNT; i++) {
  const y = 1 - (i / (OCEAN_DOTS_COUNT - 1)) * 2; // y from 1 to -1
  const radiusAtY = Math.sqrt(1 - y * y);
  const theta = goldenAngle * i;
  OCEAN_X[i] = Math.cos(theta) * radiusAtY;
  OCEAN_Y[i] = y;
  OCEAN_Z[i] = Math.sin(theta) * radiusAtY;
}

function CyberEarthCrescent() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
    if (!ctx) return;

    let animationFrameId;
    const width = 250;
    const height = 500;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.resetTransform?.();
    ctx.scale(dpr, dpr);

    let rotationY = -0.6;
    let rotationX = 0.22;
    let lastTime = performance.now();
    let lastRenderTime = 0;
    const TARGET_FRAME_MS = 28; // ~35 FPS: silky smooth animation while freeing 70% CPU for instantaneous typing

    const render = (time) => {
      animationFrameId = requestAnimationFrame(render);

      // Throttle rendering so UI event loop has plenty of idle time for keyboard input
      if (time - lastRenderTime < TARGET_FRAME_MS) {
        return;
      }

      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      lastRenderTime = time;

      // Gentle ambient revolution
      rotationY += dt * 0.42;

      ctx.clearRect(0, 0, width, height);

      const radius = 248;
      const cx = 0;
      const cy = 250;

      // Pre-compute 3D trigonometric constants
      const cosY = Math.cos(rotationY);
      const sinY = Math.sin(rotationY);
      const cosX = Math.cos(rotationX);
      const sinX = Math.sin(rotationX);

      // 1. Natural Spherical Radial Ambient Shading
      const diskGrad = ctx.createRadialGradient(cx + radius * 0.8, cy, 0, cx + radius * 0.5, cy, radius * 0.55);
      diskGrad.addColorStop(0, "rgba(16, 32, 56, 0.90)");
      diskGrad.addColorStop(0.5, "rgba(10, 20, 36, 0.40)");
      diskGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Right-Edge Atmospheric Scatter Glow
      const scatterGrad = ctx.createRadialGradient(cx + radius * 0.95, cy, 0, cx + radius * 0.75, cy, radius * 0.5);
      scatterGrad.addColorStop(0, "rgba(0, 192, 235, 0.4)");
      scatterGrad.addColorStop(0.5, "rgba(0, 160, 220, 0.15)");
      scatterGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = scatterGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 3. Faint Ocean Grid
      ctx.beginPath();
      for (let i = 0; i < OCEAN_DOTS_COUNT; i++) {
        const x = OCEAN_X[i];
        const y = OCEAN_Y[i];
        const z = OCEAN_Z[i];

        const x1 = x * cosY + z * sinY;
        if (x1 <= -0.5) continue; // Early culling

        const z1 = -x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        if (z2 > -0.05) {
          const sx = cx + x1 * radius;
          const sy = cy - y2 * radius;

          const zFade = Math.max(0, Math.min(1.0, (z2 + 0.05) * 10.0));
          const rimProtection = Math.max(0, Math.min(1.0, (x1 + 0.2) * 3.0)); 
          const edgeFade = Math.max(zFade, rimProtection);
          
          const dotSize = (0.3 + Math.max(0, x1) * 0.4) * edgeFade;

          if (dotSize > 0.15) {
            ctx.rect(sx - dotSize, sy - dotSize, dotSize * 2, dotSize * 2);
          }
        }
      }
      const oceanGrad = ctx.createLinearGradient(0, 0, 250, 0);
      oceanGrad.addColorStop(0.0, "rgba(0, 192, 235, 0.0)"); 
      oceanGrad.addColorStop(0.6, "rgba(0, 192, 235, 0.15)"); 
      oceanGrad.addColorStop(1.0, "rgba(100, 230, 255, 0.4)"); 
      
      ctx.fillStyle = oceanGrad;
      ctx.fill();

      // 4. Batched Dotted Landmass Matrix (Continents on top)
      ctx.beginPath();
      for (let i = 0; i < DOTS_COUNT; i++) {
        const x = DOTS_X[i];
        const y = DOTS_Y[i];
        const z = DOTS_Z[i];

        const x1 = x * cosY + z * sinY;
        if (x1 <= -0.5) continue; // Early culling

        const z1 = -x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        if (z2 > -0.05) { 
          const sx = cx + x1 * radius;
          const sy = cy - y2 * radius;

          const zFade = Math.max(0, Math.min(1.0, (z2 + 0.05) * 10.0));
          const rimProtection = Math.max(0, Math.min(1.0, (x1 + 0.2) * 3.0)); 
          const edgeFade = Math.max(zFade, rimProtection);
          
          const dotSize = (0.5 + Math.max(0, x1) * 1.1) * edgeFade;

          if (dotSize > 0.15) {
            ctx.rect(sx - dotSize, sy - dotSize, dotSize * 2, dotSize * 2);
          }
        }
      }
      
      // Zero-shadow direct alpha gradient: eliminates GPU rasterizer bottleneck entirely
      const dotsGrad = ctx.createLinearGradient(0, 0, 250, 0);
      dotsGrad.addColorStop(0.0, "rgba(0, 192, 235, 0.0)");
      dotsGrad.addColorStop(0.3, "rgba(0, 192, 235, 0.0)");
      dotsGrad.addColorStop(0.6, "rgba(0, 192, 235, 0.35)");
      dotsGrad.addColorStop(0.85, "rgba(0, 192, 235, 0.85)");
      dotsGrad.addColorStop(1.0, "rgba(230, 250, 255, 1.0)");
      
      ctx.fillStyle = dotsGrad;
      ctx.fill();
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="relative w-[250px] h-[500px] pointer-events-none select-none">
      {/* 3D Halftone Earth Canvas */}
      <canvas 
        ref={canvasRef} 
        style={{ 
          width: 250, 
          height: 500, 
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)', 
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)' 
        }} 
        className="absolute inset-0 block" 
      />

      {/* Glowing Laser Edge */}
      <svg 
        width="250" 
        height="500" 
        viewBox="0 0 250 500" 
        fill="none" 
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 pointer-events-none overflow-visible"
      >
        <path 
           d="M 0 2 A 248 248 0 0 1 0 498" 
           fill="none"
           stroke="url(#rimGlow)" 
           strokeWidth="3.0" 
           strokeLinecap="round"
           style={{ filter: "drop-shadow(0 0 8px rgba(0, 192, 235, 0.8))" }}
        />
        <defs>
          <linearGradient id="rimGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="transparent" />
            <stop offset="25%" stopColor="#00C0EB" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#E0FBFF" stopOpacity="1.0" />
            <stop offset="75%" stopColor="#00C0EB" stopOpacity="0.7" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export default React.memo(CyberEarthCrescent);
