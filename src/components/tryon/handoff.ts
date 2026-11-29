import type { StudioPieceSource } from "./studioFit";
import type { ProceduralSpec } from "./studioPieces";
import type { Product } from "@/data/products";

/**
 * The studio's own link parameters, carried to the try-on and back, so the
 * studio reopens exactly as it was (same file, name, embed mode, key) rather
 * than falling back to the built-in piece.
 */
export interface StudioLink {
  file?: string;
  name?: string;
  ref?: string;
  embed?: boolean;
  key?: string;
}

/*
 * The piece on the studio's stage, handed to the try-on.
 *
 * In memory, because a loaded or uploaded piece exists nowhere else: an
 * upload has no URL to pass in a link. The studio keeps this up to date
 * as its piece changes; the try-on reads it when it opens. A full page load
 * of the try-on starts with nothing here, which is why the Try On link
 * also carries a `?file=` when the piece came from one.
 */
export type TryOnHandoff =
  /**
   * A loaded file. `product` is the studio's own record of it, kept so that
   * coming back from the try-on restores the piece from memory, without
   * downloading or decoding it again; `metalId` is the metal it was shown in.
   */
  | {
      kind: "studio";
      piece: StudioPieceSource;
      fileUrl?: string;
      product?: Product;
      metalId?: string;
    }
  /**
   * One of the try-on's own catalogue pieces: the studio's built-in piece on
   * the way in, or the style chosen in the try-on on the way back, so the
   * studio's 3D view opens on that piece in that metal.
   */
  | { kind: "catalogue"; spec: ProceduralSpec; metalId?: string };

/**
 * The stone choice that keeps every stone as its file set it (a yellow centre
 * stone stays yellow). Here rather than in studioFit.ts so the try-on page can
 * use it without loading the 3D code up front.
 */
export const FILE_STONES = "file";

let current: TryOnHandoff | null = null;

export function setTryOnHandoff(handoff: TryOnHandoff | null): void {
  current = handoff;
}

export function getTryOnHandoff(): TryOnHandoff | null {
  return current;
}
