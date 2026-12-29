import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Czech Th!s Report";

/** One arc of the report's dial, as in Dial.tsx. A plain call: the renderer takes no components inside an svg. */
function arc(from: number, share: number, color: string) {
  const p = (deg: number) => `${200 + 172 * Math.cos((deg * Math.PI) / 180)} ${200 + 172 * Math.sin((deg * Math.PI) / 180)}`;
  const d = (len: number) => `M ${p(from)} A 172 172 0 0 1 ${p(from + len)}`;
  return (
    <g fill="none" strokeWidth="34">
      <path d={d(108)} stroke="#d3dae3" />
      <path d={d(108 * share)} stroke={color} />
    </g>
  );
}

export default async function OgImage(props: { params: Promise<{ locale: string }> }) {
  const cs = (await props.params).locale === "cs";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 80px", background: "#e9edf2", color: "#23262c", borderBottom: "24px solid #ffb800" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 620 }}>
          <div style={{ display: "flex", fontSize: 38, fontWeight: 700 }}>Czech Th!s Report</div>
          <div style={{ display: "flex", fontSize: 66, fontWeight: 700, marginTop: 32, lineHeight: 1.12 }}>
            {cs ? "Váš web očima Googlu, AI asistentů a lidí" : "Your website as Google, AI assistants and people see it"}
          </div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 32, color: "#545b66" }}>{cs ? "Audit zdarma a bez registrace" : "Free audit, no sign-up"}</div>
        </div>
        <svg width="380" height="380" viewBox="0 0 400 400">
          {arc(-84, 0.64, "#955200")}
          {arc(36, 0.86, "#17703f")}
          {arc(156, 0.41, "#955200")}
        </svg>
      </div>
    ),
    size
  );
}
