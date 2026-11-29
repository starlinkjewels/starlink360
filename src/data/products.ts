import type { Object3D } from "three";
import type { ProceduralSpec } from "@/components/tryon/studioPieces";
import { styleById } from "@/components/tryon/catalog";

export interface Product {
  id: string;
  name: string;
  ref: string;
  glbUrl: string;
  description: string;
  /** In-memory scene for user-uploaded pieces (.3dm / .glb). */
  object?: Object3D;
  /**
   * Built in the browser from the try-on's own jewellery builders instead of
   * loaded from a file, so the studio shows exactly the piece customers try
   * on. Takes priority over `glbUrl`.
   */
  procedural?: ProceduralSpec;
}

export const products: Product[] = [
  {
    id: "rs-001",
    name: "Classic Solitaire",
    ref: "Ref. RS 001",
    glbUrl: "",
    procedural: { category: "ring", style: "solitaire", carat: 1 },
    description:
      "A 1 ct round brilliant in a six-claw head on a comfort-fit court band, the same ring as in the virtual try-on.",
  },
];

/**
 * The studio's record of one of the try-on's catalogue pieces, so the studio
 * can show any of them in 3D (opened from the try-on), not only the built-in
 * solitaire. The built-in record is reused when the spec is the same piece.
 */
export function productForSpec(spec: ProceduralSpec): Product {
  const same = products.find(
    (p) =>
      p.procedural?.category === spec.category &&
      p.procedural.style === spec.style &&
      p.procedural.carat === spec.carat &&
      p.procedural.chain === spec.chain,
  );
  if (same) return same;
  const style = styleById(spec.category, spec.style);
  return {
    id: `proc-${spec.category}-${spec.style}-${spec.carat}-${spec.chain ?? ""}`,
    name: style.name,
    ref: `Ref. ${spec.category.slice(0, 2).toUpperCase()} ${style.id.slice(0, 6).toUpperCase()}`,
    glbUrl: "",
    procedural: spec,
    description: style.blurb,
  };
}
