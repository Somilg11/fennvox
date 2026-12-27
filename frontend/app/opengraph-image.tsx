import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Fennvox. Spoken reports. Verified action.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const mark = await readFile(join(process.cwd(), "public/brand/fennvox-mark.png"));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 76,
        background: "#101010",
        color: "#f4f4f4",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 44 }}>
        <img
          src={`data:image/png;base64,${mark.toString("base64")}`}
          width={84}
          height={84}
          alt=""
        />
        fennvox.
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 92, lineHeight: 1.1 }}>
        <span>Spoken reports.</span>
        <span>Verified action.</span>
      </div>
      <div style={{ display: "flex", fontSize: 32, color: "#b4b4b4" }}>
        Voice agents for frontline teams in English, Hindi and Hinglish
      </div>
    </div>,
    size,
  );
}
