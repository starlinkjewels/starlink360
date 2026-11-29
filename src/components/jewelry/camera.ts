/**
 * The piece's extent, structurally identical to `Fit` in Model.tsx.
 *
 * Declared here rather than imported so this module stays free of JSX: the test
 * suite compiles it standalone, and importing a type out of a .tsx file drags
 * the whole component in with it.
 */
export interface FitExtent {
  /** Bounding-sphere radius. */
  radius: number;
  /** Footprint radius in XZ; the turntable spins about Y. */
  radiusXZ: number;
  /** Half extent in Y. */
  halfHeight: number;
  /**
   * Half extents in X and Z, about the centre. With these the piece is framed
   * by its box, which hugs a ring standing on edge (thin front to back) far
   * more closely than the cylinder about Y. Optional: without them, the
   * cylinder.
   */
  halfX?: number;
  halfZ?: number;
  /**
   * Points on the piece itself (x, y, z triples, a few thousand at most), so
   * a still view frames its real silhouette. A box is a poor stand-in for a
   * ring: its top corners stand well clear of a narrow head and a round band,
   * and fitting them left the ring filling barely 60% of the frame.
   */
  points?: Float32Array;
}

/*
 * Framing, in one place.
 *
 * This maths existed twice — once in the viewer for the live camera, once in
 * studio.ts for exports — with the same constants copied into both. That is
 * survivable while there is one projection, and a guaranteed divergence the
 * moment there are two: an orthographic still that does not match the viewport
 * is not obviously wrong until a client lays it beside a perspective one.
 *
 * So both call sites now come here, and the orthographic branch lives next to
 * the perspective branch where the difference is visible.
 */

export type Projection = "perspective" | "orthographic";

export interface CameraSettings {
  projection: Projection;
  /** Vertical field of view, degrees. Perspective only. */
  fov: number;
  /**
   * Clipping planes, as fractions of the distance to the piece.
   *
   * Absolute distances would be meaningless here: every piece is normalised to
   * a unit sphere on load, so a near plane of "11" — what a CAD tool shows —
   * would be far behind the model. As a fraction, raising it slices into the
   * front of the piece, which is what a clipping plane is actually used for.
   */
  nearFactor: number;
  farFactor: number;
  /**
   * Which axis the source file treats as up.
   *
   * Rhino and most CAD exports are Z-up; three.js is Y-up. A piece from an OBJ
   * or STL therefore arrives lying on its side, which reads as a broken import
   * rather than a convention mismatch. Correcting it here rather than at upload
   * matters because nobody knows which convention a file used until they see it
   * on screen.
   */
  upAxis: "y" | "z" | "x";
  /**
   * Exactly where the camera sits, or null to let the framing decide.
   *
   * Null is the normal state: the camera is placed on the standard three-quarter
   * direction at whatever distance frames the piece, and orbiting moves it from
   * there. A number here pins it, which is what a jeweller reproducing a shot
   * across twenty pieces needs — "the same angle" is a position, not a gesture.
   */
  position: [number, number, number] | null;
  /** Shows the bare mesh with no materials, for checking a model before styling. */
  rawGeometry: boolean;
  /** Spins the piece itself, independently of the camera. */
  spinAxis: "none" | "x" | "y" | "z";
  /** Turns per second at 1.0. */
  spinSpeed: number;
}

export const DEFAULT_CAMERA: CameraSettings = {
  projection: "perspective",
  fov: 38,
  nearFactor: 0.001,
  farFactor: 20,
  upAxis: "y",
  // Framed, not pinned — the behaviour every piece has had.
  position: null,
  rawGeometry: false,
  spinAxis: "none",
  spinSpeed: 0.5,
};

/** Breathing room around the piece so it never touches the viewport edge. */
export const FIT_MARGIN = 1.12;

/**
 * The view the studio opens on: the jewellery photographer's three-quarter.
 *
 * Product-photo guides put the hero shot of a ring at about 45° to the side
 * and a little above, so the face of the stone, the depth of the setting and
 * the profile of the shank show at once. This is the Photos section's own
 * "Three-quarter" angle (studio.ts ANGLE_PRESETS, [0.55, 0.42, 1]): 29° to the
 * side, 20° above. It used to open at 13° and 10°, nearly straight on, where a
 * solitaire's head was a small bump on top of a thin oval of band.
 * Pre-normalised.
 */
export const VIEW_DIR: readonly [number, number, number] = [0.4522653, 0.3453662, 0.8223006];

export interface Framing {
  /** How far the camera sits from the centre of the piece. */
  distance: number;
  near: number;
  far: number;
  /**
   * Half-height of the orthographic frustum, in world units. Undefined for a
   * perspective camera, which gets its extent from the field of view instead.
   */
  orthoHalfHeight?: number;
}

/*
 * How much of the frame the piece fills, when the camera direction is known.
 *
 * Product-photo practice (Amazon's main-image rule, the marketplace guides)
 * is for the piece to fill about 85% of the frame. A downloaded photo gets
 * that. The live screen stops a little short, because the floating toolbar
 * sits over the bottom of the stage and would otherwise cover the shank.
 *
 * The fill is of the piece's own points (or, without them, its bounding box,
 * or the cylinder about Y). It is exact for that shape, seen
 * from that direction, so nothing is ever cut off.
 */
export const PHOTO_FILL = 0.86;
export const SCREEN_FILL = 0.76;

export interface FitOptions {
  /** Direction from the piece to the camera; length is ignored. */
  dir?: readonly [number, number, number];
  /** Share of the frame the piece fills, 0-1. Only used with `dir`. */
  fill?: number;
}

/**
 * The exact fit of the bounding cylinder seen from `dir`.
 *
 * Without a direction the framing has to hold from anywhere (a turntable, a
 * camera move), so it allows for the worst case, which on the three-quarter
 * view left the piece filling barely 70% of the frame. With one, each corner
 * of the box (or each point of the cylinder's two rims) is projected into the
 * camera's own axes and the camera stands just far enough back that the
 * furthest one lands on the edge of the fill.
 */
function directedFit(
  fit: FitExtent,
  settings: CameraSettings,
  aspect: number,
  dir: readonly [number, number, number],
  fill: number,
): { distance: number; orthoHalfHeight: number } {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const f = [dir[0] / len, dir[1] / len, dir[2] / len];
  // Right = worldUp × forward; looking straight down, any horizontal will do.
  let rx = f[2];
  let rz = -f[0];
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-6) {
    rx = 1;
    rz = 0;
  } else {
    rx /= rl;
    rz /= rl;
  }
  // Up = forward × right.
  const u = [f[1] * rz, f[2] * rx - f[0] * rz, -f[1] * rx];

  const tanV = Math.tan((settings.fov * Math.PI) / 360) * fill;
  const tanH = tanV * Math.max(aspect, 1e-6);
  const h = fit.halfHeight;
  const points: [number, number, number][] = [];
  if (fit.points && fit.points.length >= 3) {
    const p = fit.points;
    for (let i = 0; i + 2 < p.length; i += 3) points.push([p[i], p[i + 1], p[i + 2]]);
  } else if (fit.halfX !== undefined && fit.halfZ !== undefined) {
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1]) points.push([sx * fit.halfX, sy * h, sz * fit.halfZ]);
  } else {
    const STEPS = 72;
    for (let i = 0; i < STEPS; i++) {
      const a = (i / STEPS) * Math.PI * 2;
      const px = fit.radiusXZ * Math.cos(a);
      const pz = fit.radiusXZ * Math.sin(a);
      points.push([px, -h, pz], [px, h, pz]);
    }
  }
  let distance = 0;
  let halfH = 0;
  for (const [px, py, pz] of points) {
    const depth = px * f[0] + py * f[1] + pz * f[2];
    const x = Math.abs(px * rx + pz * rz);
    const y = Math.abs(px * u[0] + py * u[1] + pz * u[2]);
    distance = Math.max(distance, depth + y / tanV, depth + x / tanH);
    halfH = Math.max(halfH, y, x / Math.max(aspect, 1e-6));
  }
  return { distance, orthoHalfHeight: halfH / fill };
}

/**
 * Where to put the camera, and how deep to make it, to frame the whole piece.
 *
 * `aspect` is width / height of whatever is being rendered into — the viewport
 * live, the export dimensions when downloading. They differ constantly: a 9:16
 * reel taken from a landscape window.
 *
 * With `options.dir` (a still view from a known angle) the piece is framed
 * exactly to `options.fill`; without, it is framed to hold from any angle.
 */
export function frameFit(
  fit: FitExtent,
  settings: CameraSettings,
  aspect: number,
  options: FitOptions = {},
): Framing {
  if (options.dir) {
    const d = directedFit(fit, settings, aspect, options.dir, options.fill ?? PHOTO_FILL);
    if (settings.projection === "orthographic") {
      const distance = Math.max(fit.radius * 4, MIN_DISTANCE);
      return {
        distance,
        orthoHalfHeight: Math.max(d.orthoHalfHeight, MIN_DISTANCE),
        ...clipPlanes(distance, settings, fit.radius),
      };
    }
    const distance = Math.max(d.distance, MIN_DISTANCE);
    return { distance, ...clipPlanes(distance, settings, fit.radius) };
  }
  if (settings.projection === "orthographic") {
    /*
     * An orthographic camera has no perspective, so distance does not change
     * the size of anything — it only decides what falls inside the clipping
     * planes. Stand off by a fixed multiple of the piece and size the frustum
     * to the piece instead.
     */
    const halfHeight =
      Math.max(fit.halfHeight, aspect > 0 ? fit.radiusXZ / aspect : fit.radiusXZ) * FIT_MARGIN;
    const distance = Math.max(fit.radius * 4, MIN_DISTANCE);
    return {
      distance,
      orthoHalfHeight: halfHeight,
      // Generous either side: the piece must never clip against its own
      // standoff, and depth precision is not a concern without perspective.
      ...clipPlanes(distance, settings, fit.radius),
    };
  }

  /*
   * `fov` is the VERTICAL field of view. A wide necklace in a portrait frame is
   * limited horizontally instead, so solve both and take whichever is tighter.
   *
   * The `+ radiusXZ` clears the half of the footprint nearest the camera, which
   * a centre-only fit would push out of frame.
   */
  const tanV = Math.tan((settings.fov * Math.PI) / 360);
  const tanH = tanV * aspect;
  const forHeight = fit.halfHeight / tanV + fit.radiusXZ;
  const forWidth = (aspect > 0 ? fit.radiusXZ / tanH : 0) + fit.radiusXZ;
  /*
   * Floored, because a degenerate model - every vertex at one point - gives a
   * distance of zero, and a zero distance gives a far plane of zero while near
   * still clamps to 1e-5. That is near > far: not an exception, just a broken
   * projection matrix and a black viewport.
   */
  const distance = Math.max(Math.max(forHeight, forWidth) * FIT_MARGIN, MIN_DISTANCE);

  return { distance, ...clipPlanes(distance, settings, fit.radius) };
}

/** Smallest camera standoff that still yields a usable frustum. */
const MIN_DISTANCE = 1e-4;

/** Clipping planes for a camera already at `distance`, without re-framing. */
export function clipPlanes(
  distance: number,
  settings: CameraSettings,
  fitRadius: number,
): { near: number; far: number } {
  const near = Math.max(
    settings.projection === "orthographic"
      ? distance - fitRadius * 4
      : distance * settings.nearFactor,
    1e-5,
  );
  const far =
    settings.projection === "orthographic"
      ? distance + fitRadius * 4
      : distance * settings.farFactor;
  // far must clear near even for a degenerate model, or the depth buffer is
  // undefined and nothing draws.
  return { near, far: Math.max(far, near * 1000) };
}

/**
 * Rotation, in radians, that brings a file's up-axis onto three's Y.
 *
 * Returned as a tuple rather than applied, so the caller can set it on the
 * group and let the existing bounding-box fit re-measure the rotated piece —
 * rotating after the fit would leave the camera framing the old orientation.
 */
export function upAxisRotation(axis: CameraSettings["upAxis"]): [number, number, number] {
  switch (axis) {
    case "z":
      // Z-up to Y-up: tip the model backwards a quarter turn about X.
      return [-Math.PI / 2, 0, 0];
    case "x":
      return [0, 0, Math.PI / 2];
    default:
      return [0, 0, 0];
  }
}

/** Minimal shape of the two camera types, so this module needs no three import. */
export interface CameraLike {
  isOrthographicCamera?: boolean;
  fov?: number;
  aspect?: number;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  near: number;
  far: number;
  updateProjectionMatrix(): void;
}

/**
 * Reshapes a camera for a given output aspect ratio.
 *
 * A perspective camera takes the ratio directly; an orthographic one has no
 * concept of it and needs its frustum rebuilt. Getting this wrong is invisible
 * on screen and obvious in a downloaded file, which is why it lives here rather
 * than being written out at each call site.
 */
export function applyAspect(camera: CameraLike, aspect: number, orthoHalfHeight?: number): void {
  if (camera.isOrthographicCamera) {
    const halfH = orthoHalfHeight ?? camera.top ?? 1;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
  } else {
    camera.aspect = aspect;
  }
  camera.updateProjectionMatrix();
}

/**
 * Where the camera should be, given a framing and any explicit override.
 *
 * One function answers this so the viewport and an export cannot disagree about
 * a pinned camera — the failure being a download taken from the framed angle
 * while the screen shows the pinned one.
 *
 * A pinned position at the origin is rejected rather than honoured: the camera
 * would be inside the piece looking at itself, `lookAt` would have no direction
 * to work with, and the result is a blank frame that looks like a broken render.
 */
export function cameraPosition(
  settings: CameraSettings,
  distance: number,
): [number, number, number] {
  const p = settings.position;
  if (p && (p[0] !== 0 || p[1] !== 0 || p[2] !== 0)) return [p[0], p[1], p[2]];
  return [VIEW_DIR[0] * distance, VIEW_DIR[1] * distance, VIEW_DIR[2] * distance];
}

/** True when the camera is pinned rather than framed. */
export function isPinned(settings: CameraSettings): boolean {
  const p = settings.position;
  return !!p && (p[0] !== 0 || p[1] !== 0 || p[2] !== 0);
}

/**
 * Which way up a file's contents will stand, described rather than drawn.
 *
 * Used by the import prompt. The point of asking at all is that nobody knows
 * which convention a file used until they see it: Rhino and most CAD exports
 * are Z-up, three is Y-up, so a Z-up piece arrives lying on its side and reads
 * as a broken import rather than a convention mismatch.
 */
export const UP_AXES: { value: CameraSettings["upAxis"]; label: string; hint: string }[] = [
  { value: "y", label: "Y up", hint: "Already upright — GLB, and most web formats" },
  { value: "z", label: "Z up", hint: "Rhino, and most CAD exports" },
  { value: "x", label: "X up", hint: "Rare; try it if the piece lies on its side the other way" },
];

/**
 * The up-axis a file most likely uses, from its extension.
 *
 * A guess, applied on load without asking. It is right often enough to save the
 * common case; the Studio panel's camera section has the choice for a file it
 * gets wrong.
 */
export function guessUpAxis(fileName: string): CameraSettings["upAxis"] {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  // .3dm is decoded to Y-up by our own worker; the CAD interchange formats are
  // written by tools that are almost all Z-up.
  return ext === "obj" || ext === "stl" ? "z" : "y";
}
