import React, { useEffect, useRef } from "react";
import worldLandDots from "../../data/worldLandDots.json";

// Map our region codes to GeoJSON country codes & center coordinates
const REGION_MAP = {
  IN: { code: "IN", lat: 20.59, lon: 78.96, name: "India" },
  MY: { code: "MY", lat: 4.21, lon: 101.97, name: "Malaysia" },
  SG: {
    code: "SG",
    lat: 1.35,
    lon: 103.82,
    name: "Singapore",
    extraDots: [
      [1.35, 103.82], [1.30, 103.75], [1.40, 103.85], [1.35, 103.95], [1.28, 103.83]
    ]
  },
  UAE: {
    code: "AE",
    lat: 24.45,
    lon: 54.37,
    name: "United Arab Emirates",
    extraDots: [
      [25.2, 55.27], [24.45, 54.37], [25.35, 55.4], [25.0, 55.0], [24.0, 53.0], [23.5, 54.0], [24.2, 55.7]
    ]
  },
  US: { code: "US", lat: 37.09, lon: -95.71, name: "United States" },
  UK: {
    code: "GB",
    lat: 54.5,
    lon: -2.5,
    name: "United Kingdom",
    extraDots: [
      [51.5, -0.12], [52.48, -1.9], [53.48, -2.24], [55.95, -3.19], [55.86, -4.25],
      [54.6, -5.9], [53.35, -6.26], [50.8, -1.0], [52.2, 0.12], [53.8, -1.55],
      [51.45, -2.58], [50.37, -4.14], [57.15, -2.1], [56.46, -2.97], [52.6, 1.3],
      [54.0, -2.8], [51.6, -3.9], [53.2, -4.1], [56.0, -4.5], [58.0, -4.0]
    ]
  },
  PH: { code: "PH", lat: 12.87, lon: 121.77, name: "Philippines" },
  GLOBAL: { code: "GLOBAL", lat: 20.0, lon: 0.0, name: "Global" }
};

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
const DOTS_CODE = new Array(DOTS_COUNT);

for (let i = 0; i < DOTS_COUNT; i++) {
  const [lat, lon, code] = worldLandDots[i];
  const p = latLonTo3D(lat, lon, 1.0);
  DOTS_X[i] = p.x;
  DOTS_Y[i] = p.y;
  DOTS_Z[i] = p.z;
  DOTS_CODE[i] = code;
}

// Generate 3D Geodesic Icosahedron Mesh (42 vertices, 120 interconnected edges)
function createGeodesicMesh() {
  const t = (1.0 + Math.sqrt(5.0)) / 2.0;

  let baseVertices = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
  ];

  const normalize = (v, r = 1.13) => {
    const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [(v[0] / len) * r, (v[1] / len) * r, (v[2] / len) * r];
  };

  const vertices = baseVertices.map(v => normalize(v, 1.13));

  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];

  const edgeMap = new Map();
  const getMidpoint = (i1, i2) => {
    const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
    if (edgeMap.has(key)) return edgeMap.get(key);
    const v1 = vertices[i1];
    const v2 = vertices[i2];
    const mid = normalize([(v1[0] + v2[0]) / 2, (v1[1] + v2[1]) / 2, (v1[2] + v2[2]) / 2], 1.13);
    const index = vertices.length;
    vertices.push(mid);
    edgeMap.set(key, index);
    return index;
  };

  const edges = [];
  const addEdge = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!edgeMap.has(`edge_${key}`)) {
      edgeMap.set(`edge_${key}`, true);
      edges.push({
        v1: a,
        v2: b,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 1.4
      });
    }
  };

  faces.forEach(([a, b, c]) => {
    const ab = getMidpoint(a, b);
    const bc = getMidpoint(b, c);
    const ca = getMidpoint(c, a);

    addEdge(a, ab); addEdge(ab, b);
    addEdge(b, bc); addEdge(bc, c);
    addEdge(c, ca); addEdge(ca, a);
    addEdge(ab, bc); addEdge(bc, ca); addEdge(ca, ab);
  });

  return { vertices, edges };
}

const GEODESIC_MESH = createGeodesicMesh();

export default function InteractiveCyberGlobe({ selectedRegion = "" }) {
  const canvasRef = useRef(null);
  const regionRef = useRef(selectedRegion);

  // Update regionRef synchronously without restarting animation loop
  useEffect(() => {
    regionRef.current = selectedRegion;
  }, [selectedRegion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId;
    let width = 0;
    let height = 0;

    const handleResize = () => {
      if (!canvas.parentElement) return;
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      width = rect.width || 600;
      height = rect.height || 600;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.resetTransform?.();
      ctx.scale(dpr, dpr);
    };
    handleResize();
    window.addEventListener("resize", handleResize);

    // Camera & Sphere state
    let currentZoom = 1.0;
    let targetZoom = 1.0;
    let rotationY = -1.2;
    let rotationX = 0.22;
    let targetRotationY = -1.2;
    let targetRotationX = 0.22;
    let rippleRadius = 0;

    let globalTime = 0;
    let lastTime = performance.now();

    const render = (time) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      globalTime += dt;

      const activeRegion = regionRef.current;
      const activePreset = activeRegion ? REGION_MAP[activeRegion] : null;

      if (activePreset && activeRegion !== "GLOBAL") {
        // Fast, responsive orbit towards target country
        targetRotationY = -(activePreset.lon * (Math.PI / 180)) - Math.PI / 2;
        targetRotationX = (activePreset.lat * (Math.PI / 180));
        targetZoom = 1.25;

        let diffY = (targetRotationY - rotationY) % (Math.PI * 2);
        if (diffY > Math.PI) diffY -= Math.PI * 2;
        if (diffY < -Math.PI) diffY += Math.PI * 2;
        rotationY += diffY * 0.14; // Snappy responsiveness!
        rotationX += (targetRotationX - rotationX) * 0.14;
      } else {
        // Smooth 360° ambient revolution
        rotationY += dt * 0.32;
        rotationX += (0.22 - rotationX) * 0.08;
        targetZoom = 1.0;
      }

      currentZoom += (targetZoom - currentZoom) * 0.12;
      rippleRadius = (rippleRadius + dt * 26) % 36;

      const cx = width / 2;
      const cy = height / 2;
      const radius = (Math.min(width, height) * 0.30) * currentZoom;

      ctx.clearRect(0, 0, width, height);

      // Pre-compute 3D rotation trigonometric constants once per frame
      const cosY = Math.cos(rotationY);
      const sinY = Math.sin(rotationY);
      const cosX = Math.cos(rotationX);
      const sinX = Math.sin(rotationX);

      // 1. Atmosphere Outer Cyan Glow (#00C0EB)
      const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.85, cx, cy, radius * 1.32);
      glowGrad.addColorStop(0, "rgba(0, 192, 235, 0.35)");
      glowGrad.addColorStop(0.5, "rgba(0, 160, 230, 0.10)");
      glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // 2. PelSure Solid Theme Planet Disk (#0d1322 / #131b2e)
      const planetGrad = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.35, 0, cx, cy, radius);
      planetGrad.addColorStop(0, "#131b2e");
      planetGrad.addColorStop(0.65, "#0d1322");
      planetGrad.addColorStop(1, "#070c18");
      ctx.fillStyle = planetGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Sharp Neon Atmosphere Rim
      ctx.strokeStyle = "rgba(0, 192, 235, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 3. Render 3D Interconnected Geodesic Constellation Mesh
      const rotatedMeshVerts = GEODESIC_MESH.vertices.map((v) => {
        const x1 = v[0] * cosY + v[2] * sinY;
        const z1 = -v[0] * sinY + v[2] * cosY;
        const y2 = v[1] * cosX - z1 * sinX;
        const z2 = v[1] * sinX + z1 * cosX;
        return {
          x: x1,
          y: y2,
          z: z2,
          sx: cx + x1 * radius,
          sy: cy - y2 * radius
        };
      });

      // Draw all connecting lines with traveling shine shimmer
      GEODESIC_MESH.edges.forEach((edge) => {
        const v1 = rotatedMeshVerts[edge.v1];
        const v2 = rotatedMeshVerts[edge.v2];
        if (v1.z > -0.22 || v2.z > -0.22) {
          const avgZ = (v1.z + v2.z) / 2;
          const depthFade = Math.max(0.18, (avgZ + 0.35) * 0.6);

          const shinePos = (globalTime * 0.38 * edge.speed + edge.phase) % 1.0;
          const s0 = Math.max(0, shinePos - 0.2);
          const s1 = shinePos;
          const s2 = Math.min(1, shinePos + 0.2);

          const grad = ctx.createLinearGradient(v1.sx, v1.sy, v2.sx, v2.sy);
          const baseAlpha = 0.16 * depthFade;
          const peakAlpha = 0.75 * depthFade;

          grad.addColorStop(0, `rgba(0, 192, 235, ${baseAlpha})`);
          if (s0 > 0) grad.addColorStop(s0, `rgba(0, 192, 235, ${baseAlpha})`);
          grad.addColorStop(s1, `rgba(160, 240, 255, ${peakAlpha})`);
          if (s2 < 1) grad.addColorStop(s2, `rgba(0, 192, 235, ${baseAlpha})`);
          grad.addColorStop(1, `rgba(0, 192, 235, ${baseAlpha})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(v1.sx, v1.sy);
          ctx.lineTo(v2.sx, v2.sy);
          ctx.stroke();
        }
      });

      // Draw white connecting node circles
      rotatedMeshVerts.forEach((v, idx) => {
        if (v.z > -0.15) {
          const nodePulse = 0.8 + 0.2 * Math.sin(globalTime * 2.5 + idx * 1.3);
          const alpha = Math.max(0.35, (v.z + 0.3) * nodePulse);
          const nodeRadius = 3.0 * nodePulse;

          // Outer halo
          ctx.fillStyle = `rgba(0, 192, 235, ${alpha * 0.45})`;
          ctx.beginPath();
          ctx.arc(v.sx, v.sy, nodeRadius + 2.2, 0, Math.PI * 2);
          ctx.fill();

          // Bright center
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1.0, alpha * 0.95)})`;
          ctx.shadowColor = "#00C0EB";
          ctx.shadowBlur = 8 * nodePulse;
          ctx.beginPath();
          ctx.arc(v.sx, v.sy, nodeRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      });

      // 4. Ultra-Fast Batched 8,900+ Natural Earth GeoJSON Dotted Matrix Rendering
      const targetCountryCode = activePreset ? activePreset.code : null;

      // Pass A: Standard continent dots (Batched into ONE single draw call for 60+ FPS!)
      ctx.beginPath();
      for (let i = 0; i < DOTS_COUNT; i++) {
        const x = DOTS_X[i];
        const y = DOTS_Y[i];
        const z = DOTS_Z[i];
        const code = DOTS_CODE[i];

        // 3D vector rotation matrix multiplication
        const x1 = x * cosY + z * sinY;
        const z1 = -x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        if (z2 > 0.01) {
          const isSelected = targetCountryCode === "GLOBAL" || (targetCountryCode && code === targetCountryCode);
          if (!isSelected) {
            const sx = cx + x1 * radius;
            const sy = cy - y2 * radius;
            const dotSize = 0.75 + Math.max(0, z2) * 1.15;
            ctx.moveTo(sx + dotSize, sy);
            ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
          }
        }
      }
      ctx.fillStyle = "rgba(0, 192, 235, 0.75)";
      ctx.fill();

      // Pass B: Selected Country Glow Dots (Batched with luminous neon blur)
      if (targetCountryCode) {
        ctx.beginPath();
        for (let i = 0; i < DOTS_COUNT; i++) {
          const code = DOTS_CODE[i];
          const isSelected = targetCountryCode === "GLOBAL" || (targetCountryCode && code === targetCountryCode);

          if (isSelected) {
            const x = DOTS_X[i];
            const y = DOTS_Y[i];
            const z = DOTS_Z[i];

            const x1 = x * cosY + z * sinY;
            const z1 = -x * sinY + z * cosY;
            const y2 = y * cosX - z1 * sinX;
            const z2 = y * sinX + z1 * cosX;

            if (z2 > 0.01) {
              const sx = cx + x1 * radius;
              const sy = cy - y2 * radius;
              const dotSize = 1.4 + Math.max(0, z2) * 1.8;
              ctx.moveTo(sx + dotSize, sy);
              ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
            }
          }
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = "#00C0EB";
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0; // reset
      }

      // Extra dots for Singapore city-state if selected
      if (activePreset && activePreset.extraDots) {
        ctx.beginPath();
        activePreset.extraDots.forEach(([lat, lon]) => {
          const p = latLonTo3D(lat, lon, 1.0);
          const x1 = p.x * cosY + p.z * sinY;
          const z1 = -p.x * sinY + p.z * cosY;
          const y2 = p.y * cosX - z1 * sinX;
          const z2 = p.y * sinX + z1 * cosX;
          if (z2 > 0.01) {
            const sx = cx + x1 * radius;
            const sy = cy - y2 * radius;
            ctx.moveTo(sx + 3.2, sy);
            ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          }
        });
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = "#00C0EB";
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // 5. Render Active Country Spotlight & Multi-Ring Beacon Pin
      if (activePreset && activeRegion !== "GLOBAL") {
        const p = latLonTo3D(activePreset.lat, activePreset.lon, 1.0);
        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;

        if (z2 > 0.05) {
          const sx = cx + x1 * radius;
          const sy = cy - y2 * radius;

          // Country Spotlight Disc
          const spotGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, 45);
          spotGrad.addColorStop(0, "rgba(0, 192, 235, 0.45)");
          spotGrad.addColorStop(0.5, "rgba(0, 192, 235, 0.15)");
          spotGrad.addColorStop(1, "rgba(0, 192, 235, 0)");
          ctx.fillStyle = spotGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, 45, 0, Math.PI * 2);
          ctx.fill();

          // Outer Ripple Ring 1
          ctx.strokeStyle = `rgba(0, 192, 235, ${Math.max(0, 1 - rippleRadius / 36)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, 6 + rippleRadius, 0, Math.PI * 2);
          ctx.stroke();

          // Outer Ripple Ring 2
          ctx.strokeStyle = `rgba(0, 192, 235, ${Math.max(0, 0.7 - rippleRadius / 50)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(sx, sy, 14 + rippleRadius * 0.75, 0, Math.PI * 2);
          ctx.stroke();

          // Solid Luminous White Core Pin
          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = "#00C0EB";
          ctx.shadowBlur = 20;
          ctx.beginPath();
          ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0; // reset
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div className="w-full h-full flex items-center justify-center pointer-events-none select-none relative overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
