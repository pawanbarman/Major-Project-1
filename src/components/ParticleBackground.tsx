"use client";

import { useEffect, useRef } from "react";

type Particle = {
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  size: number;
  accent: boolean;
};

type DriftParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
};

const PARTICLE_DENSITY = 0.00012;
const DRIFT_DENSITY = 0.00004;
const MOUSE_RADIUS = 180;
const SPRING = 0.08;
const DAMPING = 0.9;
const REPULSION = 1.2;

const randomRange = (min: number, max: number) =>
  Math.random() * (max - min) + min;

// Fixed, full-viewport particle field behind every page. The canvas never
// scrolls and never takes pointer events; the cursor is tracked on the window
// so links and buttons above it stay fully clickable.
export default function ParticleBackground() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const driftRef = useRef<DriftParticle[]>([]);
  const mouseRef = useRef({ x: -1e4, y: -1e4, active: false });

  useEffect(() => {
    const el = containerRef.current as HTMLDivElement;
    const surface = canvasRef.current as HTMLCanvasElement;
    if (!el || !surface) return;
    const g = surface.getContext("2d") as CanvasRenderingContext2D;
    if (!g) return;

    let width = 0;
    let height = 0;
    let frameId = 0;

    function init() {
      const count = Math.floor(width * height * PARTICLE_DENSITY);
      const particles: Particle[] = [];
      for (let i = 0; i < count; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        particles.push({
          x,
          y,
          originX: x,
          originY: y,
          vx: 0,
          vy: 0,
          size: randomRange(1, 2.5),
          accent: Math.random() > 0.9,
        });
      }
      particlesRef.current = particles;

      const driftCount = Math.floor(width * height * DRIFT_DENSITY);
      const drift: DriftParticle[] = [];
      for (let i = 0; i < driftCount; i++) {
        drift.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.2,
          vy: (Math.random() - 0.5) * 0.2,
          size: randomRange(0.5, 1.5),
          alpha: randomRange(0.1, 0.4),
          phase: Math.random() * Math.PI * 2,
        });
      }
      driftRef.current = drift;
    }

    function draw(time: number) {
      g.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const glow = Math.sin(time * 0.0008) * 0.02 + 0.05;
      const gradient = g.createRadialGradient(
        cx,
        cy,
        0,
        cx,
        cy,
        Math.max(width, height) * 0.7,
      );
      gradient.addColorStop(0, `rgba(255, 255, 255, ${glow})`);
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = gradient;
      g.fillRect(0, 0, width, height);

      const drift = driftRef.current;
      g.fillStyle = "#ffffff";
      for (const p of drift) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;
        const twinkle = Math.sin(time * 0.002 + p.phase) * 0.5 + 0.5;
        g.globalAlpha = p.alpha * (0.3 + 0.7 * twinkle);
        g.beginPath();
        g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      const particles = particlesRef.current;
      const mouse = mouseRef.current;

      for (const p of particles) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const distance = Math.hypot(dx, dy);
        if (mouse.active && distance < MOUSE_RADIUS && distance > 0.01) {
          const force = (MOUSE_RADIUS - distance) / MOUSE_RADIUS;
          p.vx -= (dx / distance) * force * REPULSION * 5;
          p.vy -= (dy / distance) * force * REPULSION * 5;
        }
        p.vx += (p.originX - p.x) * SPRING;
        p.vy += (p.originY - p.y) * SPRING;
      }

      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const distSq = dx * dx + dy * dy;
          const minDist = p1.size + p2.size;
          if (distSq >= minDist * minDist) continue;
          const dist = Math.sqrt(distSq);
          if (dist <= 0.01) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          p1.x -= nx * overlap;
          p1.y -= ny * overlap;
          p2.x += nx * overlap;
          p2.y += ny * overlap;

          const along = (p1.vx - p2.vx) * nx + (p1.vy - p2.vy) * ny;
          if (along <= 0) continue;
          const impulse = (-(1 + 0.85) * along) / (1 / p1.size + 1 / p2.size);
          p1.vx += (impulse * nx) / p1.size;
          p1.vy += (impulse * ny) / p1.size;
          p2.vx -= (impulse * nx) / p2.size;
          p2.vy -= (impulse * ny) / p2.size;
        }
      }

      for (const p of particles) {
        p.vx *= DAMPING;
        p.vy *= DAMPING;
        p.x += p.vx;
        p.y += p.vy;
        const opacity = Math.min(0.35 + Math.hypot(p.vx, p.vy) * 0.12, 1);
        g.beginPath();
        g.arc(p.x, p.y, p.accent ? p.size * 1.5 : p.size, 0, Math.PI * 2);
        g.fillStyle = p.accent
          ? `rgba(255, 255, 255, ${Math.min(opacity + 0.35, 1)})`
          : `rgba(255, 255, 255, ${opacity})`;
        g.fill();
      }
    }

    function loop(time: number) {
      draw(time);
      frameId = requestAnimationFrame(loop);
    }

    function resize() {
      const rect = el.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const dpr = window.devicePixelRatio || 1;
      surface.width = width * dpr;
      surface.height = height * dpr;
      surface.style.width = `${width}px`;
      surface.style.height = `${height}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      init();
    }

    function onMove(event: MouseEvent) {
      mouseRef.current = {
        x: event.clientX,
        y: event.clientY,
        active: true,
      };
    }

    function onLeave() {
      mouseRef.current.active = false;
    }

    resize();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(0);
    } else {
      frameId = requestAnimationFrame(loop);
    }

    window.addEventListener("mousemove", onMove);
    document.addEventListener("mouseleave", onLeave);
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-black"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
