import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };

export function renderOgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "#0f0f0f",
          color: "#ffffff",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: "-120px",
            top: "-140px",
            width: "520px",
            height: "520px",
            borderRadius: "999px",
            background: "rgba(68, 76, 231, 0.35)",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "15px",
                background: "#ffffff",
                color: "#0f0f0f",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "28px",
                fontWeight: 700,
              }}
            >
              M
            </div>
            <div style={{ fontSize: "30px", fontWeight: 600 }}>Mavcue</div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 20px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,0.18)",
              background: "rgba(255,255,255,0.06)",
              fontSize: "20px",
              color: "#c7cbff",
            }}
          >
            Onboarding that proves activation
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            position: "relative",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "66px",
              fontWeight: 600,
              letterSpacing: "-2.5px",
              lineHeight: 1.06,
            }}
          >
            Most onboarding is a slideshow.
          </div>
          <div
            style={{
              fontSize: "66px",
              fontWeight: 400,
              letterSpacing: "-2.5px",
              lineHeight: 1.06,
              color: "#9aa0f7",
            }}
          >
            So we made every step earn its place.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            fontSize: "21px",
            color: "#d4d4d8",
            position: "relative",
            flexWrap: "wrap",
          }}
        >
          <span>Pick real elements</span>
          <span style={{ color: "#6d75f5" }}>·</span>
          <span>Click, event or route completion</span>
          <span style={{ color: "#6d75f5" }}>·</span>
          <span>In-app Help launcher</span>
        </div>
      </div>
    ),
    ogSize,
  );
}
