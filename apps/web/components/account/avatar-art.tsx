import type { Avatar } from "@pylab/contracts";
import type { ReactNode } from "react";

/**
 * The fixed set of avatars (board K1), drawn here: nothing is uploaded and no image is stored or fetched. Each is a
 * 64×64 picture with its own ground, so it reads the same on a light or a dark page. The first of the set, the
 * initials, has no picture: it is the person's letters on the kit's disc (ProfileAvatar).
 */
const ART: Record<Exclude<Avatar, "initials">, ReactNode> = {
  rings: (
    <>
      <rect width="64" height="64" fill="#1d293d" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#e2e8f0" strokeWidth="4" />
      <circle cx="32" cy="32" r="7" fill="#e2e8f0" />
    </>
  ),
  brackets: (
    <>
      <rect width="64" height="64" fill="#dff4ff" />
      <path
        d="M24 18 14 32l10 14M40 18l10 14-10 14"
        fill="none"
        stroke="#0069a8"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  triangle: (
    <>
      <rect width="64" height="64" fill="#62748e" />
      <path d="M32 15 50 47H14z" fill="#ffffff" />
    </>
  ),
  bars: (
    <>
      <rect width="64" height="64" fill="#e2e8f0" />
      <rect x="15" y="30" width="9" height="19" rx="2" fill="#1d293d" />
      <rect x="27.5" y="20" width="9" height="29" rx="2" fill="#1d293d" />
      <rect x="40" y="12" width="9" height="37" rx="2" fill="#1d293d" />
    </>
  ),
  dots: (
    <>
      <rect width="64" height="64" fill="#052f4a" />
      <g fill="#74d4ff">
        {[20, 32, 44].flatMap((y) => [20, 32, 44].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" />))}
      </g>
    </>
  ),
  diamond: (
    <>
      <rect width="64" height="64" fill="#45556c" />
      <path d="M32 12 52 32 32 52 12 32z" fill="#f1f5f9" />
    </>
  ),
  wave: (
    <>
      <rect width="64" height="64" fill="#f1f5f9" />
      <path
        d="M10 36c5-12 10-12 15 0s10 12 15 0 10-12 14-4"
        fill="none"
        stroke="#45556c"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  ),
  moons: (
    <>
      <rect width="64" height="64" fill="#cad5e2" />
      <path d="M32 14a18 18 0 0 0 0 36z" fill="#1d293d" />
      <path d="M36 14a18 18 0 0 1 0 36z" fill="none" stroke="#1d293d" strokeWidth="4" />
    </>
  ),
};

/** The picture of an avatar other than the initials, for the disc to clip round. Decorative: the name beside it says who. */
export function AvatarArt({ id }: { id: Exclude<Avatar, "initials"> }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="absolute inset-0 size-full!">
      {ART[id]}
    </svg>
  );
}
