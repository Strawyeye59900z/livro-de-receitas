import { ImageResponse } from "next/og";

/** Ícone do app desenhado em código (livro aberto sobre fundo terracota). */
export function renderAppIcon(size: number, { maskable = false, rounded = false } = {}) {
  const pad = maskable ? size * 0.22 : size * 0.16;
  const inner = size - pad * 2;
  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#c2410c",
          borderRadius: rounded ? size * 0.22 : 0,
        }}
      >
        <svg width={inner} height={inner} viewBox="0 0 24 24" fill="none">
          <path
            d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z"
            fill="#fff7ed"
            stroke="#ffffff"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M12 6.5v13" stroke="#c2410c" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M6 8.6c1.4-.1 2.8.1 4 .7M6 11.2c1.4-.1 2.8.1 4 .7M14 9.3c1.2-.6 2.6-.8 4-.7M14 11.9c1.2-.6 2.6-.8 4-.7" stroke="#fdba74" strokeWidth="0.9" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
