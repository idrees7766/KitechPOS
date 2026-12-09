interface BarcodeGraphicProps {
  code: string;
  height?: number;
}

export function BarcodeGraphic({ code, height = 36 }: BarcodeGraphicProps) {
  const clean = (code || '000000000000').replace(/[^0-9A-Za-z]/g, '');
  const bars: { x: number; w: number }[] = [];
  let cursor = 2;

  for (let i = 0; i < clean.length; i++) {
    const val = clean.charCodeAt(i);
    const w1 = (val % 3) + 1;
    const gap = ((val >> 2) % 2) + 1.5;
    const w2 = ((val >> 3) % 2) + 1;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + gap;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + 1.5;
  }

  return (
    <div className="inline-flex flex-col items-center bg-white border border-slate-200 rounded px-2.5 py-1.5">
      <svg
        width={Math.max(96, cursor + 4)}
        height={height}
        viewBox={`0 0 ${Math.max(96, cursor + 4)} ${height}`}
        aria-label={`Barcode ${code}`}
      >
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y={0} width={b.w} height={height} fill="#0F172A" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-widest text-slate-700 mt-1 tabular-nums">
        {code}
      </span>
    </div>
  );
}
