interface KitechLogoProps {
  compact?: boolean;
  lightText?: boolean;
}

export function KitechLogo({ compact = false, lightText = false }: KitechLogoProps) {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={compact ? 34 : 38}
        height={compact ? 34 : 38}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill={lightText ? '#1E3A8A' : '#0F172A'}
        />
        {/* Digital circuit trace & shopping cart chassis */}
        <path
          d="M8.5 12H12.5L15.4 24.2C15.6 25.1 16.4 25.7 17.3 25.7H28.2C29.1 25.7 29.8 25.1 30.1 24.2L32 16.5H16"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Digital signal / circuit node inside cart */}
        <path
          d="M19.5 19.5H23L24.5 17.5L26.5 21.5L28 19.5H29.5"
          stroke="#34D399"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Digital circuit node dots */}
        <circle cx="17.5" cy="30.2" r="2.1" fill="#60A5FA" />
        <circle cx="28" cy="30.2" r="2.1" fill="#34D399" />
        <circle cx="31.5" cy="11.5" r="2" fill="#34D399" />
        <path
          d="M27 11.5H30"
          stroke="#60A5FA"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display text-lg font-bold tracking-tight whitespace-nowrap ${
            lightText ? 'text-white' : 'text-slate-900'
          }`}
        >
          Kitech<span className={lightText ? 'text-blue-300' : 'text-blue-700'}>POS</span>
        </span>
        {!compact && (
          <span
            className={`text-[11px] font-medium tracking-tight whitespace-nowrap mt-0.5 ${
              lightText ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Smart Sales. Easy Payments.
          </span>
        )}
      </div>
    </div>
  );
}
