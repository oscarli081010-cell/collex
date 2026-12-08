import { ImageResponse } from "next/og";
import { Mark } from "./brand";

// The favicon and app icons: the Collex mark in white on the navy. Drawn from a path, so no font download.
export function brandIcon(size: number, rounded: boolean) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: "#213a73", borderRadius: rounded ? size * 0.225 : 0,
        }}
      >
        <Mark size={size * 0.62} color="#ffffff" />
      </div>
    ),
    { width: size, height: size },
  );
}
