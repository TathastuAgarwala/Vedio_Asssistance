import React, { useEffect, useRef } from 'react';

function HolocronFaceSvg() {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="88" height="88" rx="8" className="cube-stroke" strokeWidth="1.5" strokeOpacity="0.75" />
      <path d="M6 22 H22 V6 M78 6 V22 H94 M6 78 H22 V94 M78 94 V78 H94" className="cube-stroke" strokeWidth="1.5" strokeOpacity="0.9" />
      <polygon points="50,12 88,50 50,88 12,50" className="cube-fill-soft cube-stroke" strokeWidth="1.5" />
      <polygon points="50,22 78,50 50,78 22,50" className="cube-stroke" strokeWidth="1.2" strokeOpacity="0.85" />
      <circle cx="50" cy="50" r="19" className="cube-stroke" strokeWidth="1.5" />
      <circle cx="50" cy="50" r="11" className="cube-fill-soft cube-stroke" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="4" className="cube-fill-solid" />
    </svg>
  );
}

const FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'];

export default function HolocronCube() {
  const stageRef = useRef(null);
  const cubeRef = useRef(null);

  useEffect(() => {
    const stageEl = stageRef.current;
    const cubeEl = cubeRef.current;
    if (!stageEl || !cubeEl) return;

    let rotX = -22;
    let rotY = 34;
    let velX = 0.14;
    let velY = 0.38;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let rafId = 0;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyTransform = () => {
      cubeEl.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    };

    const tick = () => {
      if (!isDragging && !prefersReduced) {
        rotX += velX;
        rotY += velY;
        velX += (0.12 - velX) * 0.02;
        velY += (0.36 - velY) * 0.02;
      }
      applyTransform();
      rafId = requestAnimationFrame(tick);
    };

    const onPointerDown = (e) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      if (stageEl.setPointerCapture) stageEl.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      rotY += dx * 0.65;
      rotX -= dy * 0.65;
      velY = dx * 0.25;
      velX = -dy * 0.25;
      lastX = e.clientX;
      lastY = e.clientY;
      applyTransform();
    };

    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      if (stageEl.releasePointerCapture && e.pointerId !== undefined) {
        try {
          stageEl.releasePointerCapture(e.pointerId);
        } catch (_) {}
      }
    };

    stageEl.addEventListener('pointerdown', onPointerDown);
    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    applyTransform();
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      stageEl.removeEventListener('pointerdown', onPointerDown);
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerup', endDrag);
      stageEl.removeEventListener('pointercancel', endDrag);
    };
  }, []);

  return (
    <div id="cube-stage" ref={stageRef} className="cube-stage" title="Drag to rotate 3D cube">
      <div className="cube-ambient-halo" aria-hidden="true" />
      <div id="cube-3d" ref={cubeRef} className="cube-3d">
        <div className="cube-core" aria-hidden="true">
          {FACES.map((face) => (
            <div key={face} className={`cube-core-face core-${face}`} />
          ))}
        </div>
        {FACES.map((face) => (
          <div key={face} className={`cube-face cube-face-${face}`}>
            <HolocronFaceSvg />
          </div>
        ))}
      </div>
    </div>
  );
}
