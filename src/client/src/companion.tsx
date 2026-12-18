// Muse, the little travel companion who appears in the photo.
// Hand-authored SVG so it stays transparent, crisp at any size, and can be
// rasterized into the polaroid canvas export. All styling is presentation
// attributes (no CSS) so XMLSerializer output renders standalone.

import type { RefObject } from "react";

export type Pose = "wave" | "camera" | "umbrella" | "icecream" | "map" | "heart";

export const POSES: { id: Pose; label: string }[] = [
  { id: "wave", label: "挥手" },
  { id: "camera", label: "举相机" },
  { id: "umbrella", label: "撑伞" },
  { id: "icecream", label: "冰淇淋" },
  { id: "map", label: "看地图" },
  { id: "heart", label: "比心" },
];

const INK = "#26332f";
const BODY = "#fff1dc";
const CORAL = "#ff7a59";
const CORAL_DARK = "#e85a3c";
const AMBER = "#ffb84d";
const MINT = "#7fd1b9";
const PINK = "#ffb3a0";

function Arm({ d }: { d: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth={25} strokeLinecap="round" />
      <path d={d} fill="none" stroke={BODY} strokeWidth={16} strokeLinecap="round" />
    </>
  );
}

function Star({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.45;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return <polygon points={points.join(" ")} fill={AMBER} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />;
}

export function MuseCompanion({
  pose,
  flip = false,
  svgRef,
  className,
}: {
  pose: Pose;
  flip?: boolean;
  svgRef?: RefObject<SVGSVGElement | null>;
  className?: string;
}) {
  const openMouth = pose === "icecream" || pose === "heart" || pose === "wave";
  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox="0 0 240 262"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Muse 小伙伴"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      {/* ground shadow */}
      <ellipse cx={120} cy={248} rx={62} ry={10} fill="#000000" opacity={0.18} />

      {/* umbrella canopy sits behind the antenna star */}
      {pose === "umbrella" && (
        <g>
          <path
            d="M18 108 A102 102 0 0 1 222 108 Q196 92 170 108 Q144 92 120 108 Q96 92 70 108 Q44 92 18 108 Z"
            fill={CORAL}
            stroke={INK}
            strokeWidth={5}
            strokeLinejoin="round"
          />
          <path d="M120 8 A102 102 0 0 1 170 108 Q144 92 120 108 Z" fill="#fff1dc" opacity={0.55} />
          <path d="M120 8 A102 102 0 0 0 70 108 Q96 92 120 108 Z" fill="#fff1dc" opacity={0.55} />
          <line x1={120} y1={8} x2={120} y2={-2} stroke={INK} strokeWidth={5} strokeLinecap="round" />
        </g>
      )}

      {/* antenna */}
      <path d="M120 62 Q124 44 118 34" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <Star cx={117} cy={24} r={15} />

      {/* feet */}
      <ellipse cx={84} cy={240} rx={22} ry={11} fill="#14524e" stroke={INK} strokeWidth={4} />
      <ellipse cx={156} cy={240} rx={22} ry={11} fill="#14524e" stroke={INK} strokeWidth={4} />

      {/* arms behind body for raised poses */}
      {pose === "wave" && <Arm d="M182 150 Q214 128 210 92" />}
      {pose === "heart" && (
        <>
          <Arm d="M56 148 Q30 112 52 76" />
          <Arm d="M184 148 Q210 112 188 76" />
        </>
      )}
      {pose === "umbrella" && <Arm d="M184 158 Q204 168 196 192" />}

      {/* body */}
      <path
        d="M120 58 C172 58 199 104 197 152 C195 202 164 234 120 234 C76 234 45 202 43 152 C41 104 68 58 120 58 Z"
        fill={BODY}
        stroke={INK}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <ellipse cx={120} cy={196} rx={44} ry={32} fill="#ffffff" opacity={0.55} />

      {/* face */}
      <ellipse cx={94} cy={138} rx={9} ry={13} fill={INK} />
      <ellipse cx={146} cy={138} rx={9} ry={13} fill={INK} />
      <circle cx={97} cy={133} r={3.4} fill="#ffffff" />
      <circle cx={149} cy={133} r={3.4} fill="#ffffff" />
      <ellipse cx={70} cy={160} rx={13} ry={8} fill={PINK} opacity={0.9} />
      <ellipse cx={170} cy={160} rx={13} ry={8} fill={PINK} opacity={0.9} />
      {openMouth ? (
        <path d="M108 156 Q120 172 132 156 Q120 164 108 156 Z" fill="#8c3b2e" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      ) : (
        <path d="M109 157 Q120 166 131 157" fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
      )}

      {/* scarf */}
      <path
        d="M58 188 Q120 210 182 188 L180 206 Q120 228 60 206 Z"
        fill={CORAL}
        stroke={INK}
        strokeWidth={4.5}
        strokeLinejoin="round"
      />
      <path d="M158 202 L172 238 L146 242 L140 208 Z" fill={CORAL_DARK} stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
      <line x1={150} y1={238} x2={149} y2={248} stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
      <line x1={160} y1={237} x2={160} y2={247} stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
      <line x1={170} y1={236} x2={171} y2={245} stroke={INK} strokeWidth={3.5} strokeLinecap="round" />

      {/* pose props + front arms */}
      {pose === "wave" && (
        <>
          <Arm d="M56 156 Q34 176 40 202" />
          <path d="M222 74 Q232 92 224 112" fill="none" stroke={AMBER} strokeWidth={6} strokeLinecap="round" />
          <path d="M206 58 Q222 78 214 104" fill="none" stroke={CORAL} strokeWidth={6} strokeLinecap="round" />
        </>
      )}
      {pose === "camera" && (
        <>
          <Arm d="M58 164 Q44 190 66 202" />
          <Arm d="M182 164 Q196 190 174 202" />
          <g>
            <rect x={72} y={176} width={96} height={58} rx={12} fill="#14524e" stroke={INK} strokeWidth={5} />
            <rect x={72} y={176} width={96} height={16} rx={8} fill={AMBER} stroke={INK} strokeWidth={4} />
            <circle cx={120} cy={208} r={19} fill="#dff3ee" stroke={INK} strokeWidth={5} />
            <circle cx={120} cy={208} r={9} fill={INK} />
            <circle cx={114} cy={202} r={3.5} fill="#ffffff" />
            <circle cx={154} cy={184} r={4} fill={CORAL} stroke={INK} strokeWidth={2.5} />
          </g>
        </>
      )}
      {pose === "umbrella" && (
        <>
          <line x1={196} y1={104} x2={196} y2={196} stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <path d="M196 196 Q196 212 182 210" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <Arm d="M56 156 Q34 176 40 202" />
        </>
      )}
      {pose === "icecream" && (
        <>
          <Arm d="M56 156 Q34 176 40 202" />
          <Arm d="M182 158 Q206 150 202 124" />
          <g>
            <path d="M186 118 L218 118 L202 162 Z" fill="#e8a558" stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
            <line x1={192} y1={130} x2={212} y2={130} stroke="#b97a35" strokeWidth={3} />
            <line x1={196} y1={142} x2={208} y2={142} stroke="#b97a35" strokeWidth={3} />
            <circle cx={202} cy={104} r={21} fill={MINT} stroke={INK} strokeWidth={4.5} />
            <circle cx={202} cy={80} r={16} fill="#ff9db0" stroke={INK} strokeWidth={4.5} />
            <circle cx={202} cy={60} r={6} fill={CORAL_DARK} stroke={INK} strokeWidth={3} />
          </g>
        </>
      )}
      {pose === "map" && (
        <>
          <g>
            <path
              d="M48 182 L92 172 L128 182 L172 172 L192 182 L192 234 L172 224 L128 234 L92 224 L48 234 Z"
              fill="#fdf6e0"
              stroke={INK}
              strokeWidth={4.5}
              strokeLinejoin="round"
            />
            <path d="M92 172 L92 224 M128 182 L128 234 M172 172 L172 224" stroke="#d9c491" strokeWidth={3} />
            <path
              d="M60 220 Q92 196 116 206 Q142 216 168 190"
              fill="none"
              stroke={CORAL}
              strokeWidth={4}
              strokeDasharray="7 6"
              strokeLinecap="round"
            />
            <circle cx={60} cy={220} r={5} fill={MINT} stroke={INK} strokeWidth={3} />
            <path d="M168 178 a9 9 0 1 1 0.1 0 M168 196 L160 184 L176 184 Z" fill={CORAL_DARK} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
            <circle cx={168} cy={187} r={3.6} fill="#ffffff" />
          </g>
          <Arm d="M56 160 Q40 186 54 206" />
          <Arm d="M184 160 Q200 186 186 206" />
        </>
      )}
      {pose === "heart" && (
        <path
          d="M120 96 C104 74 70 82 70 106 C70 128 96 140 120 158 C144 140 170 128 170 106 C170 82 136 74 120 96 Z"
          fill="#ff6b8a"
          stroke={INK}
          strokeWidth={4.5}
          strokeLinejoin="round"
          transform="translate(0,-38) scale(0.92) translate(10,6)"
        />
      )}
    </svg>
  );
}
