interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  hideText?: boolean;
}

export function BrandLogo({
  size = "md",
  subtitle,
  hideText = false,
}: BrandLogoProps) {
  const iconDimensions =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9";

  return (
    <div className="inline-flex items-center gap-2.5">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${iconDimensions} shrink-0 drop-shadow-xs`}
      >
        <defs>
          <linearGradient
            id="brand-bg"
            x1="8"
            y1="6"
            x2="56"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#065f46" />
            <stop offset="100%" stopColor="#022c22" />
          </linearGradient>
          <linearGradient
            id="brand-shell"
            x1="16"
            y1="28"
            x2="48"
            y2="52"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#brand-bg)" />
        <rect
          x="4.5"
          y="4.5"
          width="55"
          height="55"
          rx="13.5"
          stroke="#34d399"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        <path
          d="M40 13C46 13 50 17 50 23C44 23 40 19 40 13Z"
          fill="#34d399"
        />
        <path
          d="M33 17C37 13 42 13 44 17C40 20 35 20 33 17Z"
          fill="#fbbf24"
        />
        <path
          d="M13 31C13 42.598 21.507 52 32 52C42.493 52 51 42.598 51 31H13Z"
          fill="url(#brand-shell)"
          stroke="#fbbf24"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <ellipse
          cx="32"
          cy="31"
          rx="19"
          ry="6.2"
          fill="#fffbeb"
          stroke="#fbbf24"
          strokeWidth="2"
        />
        <ellipse cx="32" cy="31" rx="13.2" ry="3.7" fill="#065f46" opacity="0.22" />
        <ellipse cx="32" cy="30.6" rx="11.5" ry="2.8" fill="#ffffff" />
      </svg>

      {!hideText ? (
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-800">
            Copra · CocoShell Pro
          </p>
          {subtitle ? (
            <p className="text-xs font-medium text-stone-600">{subtitle}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
