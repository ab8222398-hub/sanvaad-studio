interface SamvaadMarkProps {
  className?: string;
}

export function SamvaadMark({ className = "w-6 h-6" }: SamvaadMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="samvaadMarkGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="55%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect
        x="2.5"
        y="2.5"
        width="27"
        height="27"
        rx="8.5"
        fill="url(#samvaadMarkGrad)"
      />
      {/* Interlocking geometric dialogue petals */}
      <path
        d="M16 7.5C13.6 10.6 13.6 14.3 16 17.2C18.4 14.3 18.4 10.6 16 7.5Z"
        className="fill-white/95"
      />
      <path
        d="M8.7 13.2C11.9 12.1 15.1 13.2 17.1 16C13.8 17.2 10.6 16.1 8.7 13.2Z"
        className="fill-white/80"
      />
      <path
        d="M23.3 13.2C21.4 16.1 18.2 17.2 14.9 16C16.9 13.2 20.1 12.1 23.3 13.2Z"
        className="fill-white/80"
      />
      <path
        d="M10.5 22.8C12 19.6 14.2 18.2 16 18.2C17.8 18.2 20 19.6 21.5 22.8C18.1 21.9 13.9 21.9 10.5 22.8Z"
        className="fill-white/95"
      />
    </svg>
  );
}
