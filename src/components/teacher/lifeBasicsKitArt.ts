// Minimal precision-measured cutout helper for Month 8 analog clock hands.
// Sized natively for B3 wall calendar (124mm clock face, 62mm radius).
// A3 (0.814) and A4 (0.576) print scaling shrinks clock face and hands identically for 1:1 fit.

export function renderClockHandsCutoutSvg(): string {
  // - Hour hand: 44mm total length (8mm tail + pin hole + 36mm reach)
  // - Minute hand: 60mm total length (8mm tail + pin hole + 52mm reach)
  return `<div class="clock-hands-1to1">
    <div class="clock-hand-item">
      <svg width="48mm" height="16mm" viewBox="0 0 48 16" style="width:48mm;height:16mm;display:block;overflow:visible;">
        <path d="M3 4.2 H36 L45.5 8 L36 11.8 H3 Z" fill="#2b2723" stroke="#2b2723" stroke-width="0.9" stroke-linejoin="round" stroke-dasharray="2.4 1.4"/>
        <circle cx="10.5" cy="8" r="2.1" fill="#ffffff"/>
      </svg>
      <span class="hand-dim-label">시침 · 짧은 바늘</span>
    </div>
    <div class="clock-hand-item">
      <svg width="64mm" height="16mm" viewBox="0 0 64 16" style="width:64mm;height:16mm;display:block;overflow:visible;">
        <path d="M3 5.2 H51.5 L61.5 8 L51.5 10.8 H3 Z" fill="#3b6982" stroke="#2d5266" stroke-width="0.9" stroke-linejoin="round" stroke-dasharray="2.4 1.4"/>
        <circle cx="10.5" cy="8" r="2.1" fill="#ffffff"/>
      </svg>
      <span class="hand-dim-label">분침 · 긴 바늘</span>
    </div>
  </div>`;
}
