// UI 아이콘(2026-12-15, 기획 md 15장 「UI」). 24칸 선 아이콘. 모양은 Claude가 그렸다.
export const ICON = {
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 1-4 0"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2.5-6.5L15 17v4M9 11l3-3.5 3 2.5 3 1M12.5 14.5L11 8"/>',
  bike: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l2 8h-6M14 5h3"/>',
  car: '<path d="M3.5 16.5v-3.6l2-.9 1.9-4.3A2 2 0 0 1 9.2 6.5h5.6a2 2 0 0 1 1.8 1.2l1.9 4.3 2 .9v3.6z"/><path d="M5.5 12h13"/><circle cx="7.6" cy="16.7" r="1.9"/><circle cx="16.4" cy="16.7" r="1.9"/>', // 2026-12-17
  home: '<path d="M3.5 11.5L12 4.5l8.5 7"/><path d="M6 9.8V19h12V9.8"/><path d="M10.2 19v-5.2h3.6V19"/>', // 집으로 2026-12-29
  bed: '<path d="M3 6v13M3 15.5h18V19M21 15.5v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11.7" r="1.9"/>', // 침대차 2026-12-25
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  gear: '<path d="M18.95 10.14 L21.49 10.58 L21.49 13.42 L18.95 13.86 L18.24 15.60 L19.72 17.71 L17.71 19.72 L15.60 18.24 L13.86 18.95 L13.42 21.49 L10.58 21.49 L10.14 18.95 L8.40 18.24 L6.29 19.72 L4.28 17.71 L5.76 15.60 L5.05 13.86 L2.51 13.42 L2.51 10.58 L5.05 10.14 L5.76 8.40 L4.28 6.29 L6.29 4.28 L8.40 5.76 L10.14 5.05 L10.58 2.51 L13.42 2.51 L13.86 5.05 L15.60 5.76 L17.71 4.28 L19.72 6.29 L18.24 8.40z"/><circle cx="12" cy="12" r="3.2"/>', // 톱니 8개(2026-12-15, 예오스: 예전 모양은 해처럼 보였다)
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M2 12s3.6-6.5 10-6.5c2 0 3.7.6 5.1 1.5M22 12s-3.6 6.5-10 6.5c-2 0-3.7-.6-5.1-1.5"/><path d="M4 20L20 4"/>',
};
export const svg = (k, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
