/**
 * Preset camera positions for the orbit camera (an ArcRotateCamera).
 * alpha: angle around the vertical axis, beta: angle down from straight above,
 * radius: distance from the target. Angles are in radians.
 */
export type CameraView = "iso" | "front" | "side" | "top";

export const CAMERA_VIEWS: Record<CameraView, { label: string; alpha: number; beta: number; radius: number }> = {
  iso: { label: "Iso", alpha: Math.PI / 4, beta: Math.PI / 2.7, radius: 8 },
  front: { label: "Front", alpha: -Math.PI / 2, beta: Math.PI / 2.1, radius: 8.5 },
  side: { label: "Side", alpha: 0, beta: Math.PI / 2.1, radius: 8.5 },
  top: { label: "Top", alpha: -Math.PI / 2, beta: 0.01, radius: 10 },
};
