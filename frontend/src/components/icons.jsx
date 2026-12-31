// Inline SVG icons (stroke style, currentColor) — no emoji, no icon font.

function baseProps(props) {
  return {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    ...props,
  };
}

export function QrIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM21 14v.01M14 21v.01M18 18h3v3h-3z" />
    </svg>
  );
}

export function FuelIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" />
      <path d="M3 21h14" />
      <path d="M15 9h2a2 2 0 0 1 2 2v5a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L20 6" />
      <path d="M8 7h4v4H8z" />
    </svg>
  );
}

export function GiftIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M5 12v9h14v-9" />
      <path d="M12 8a3 3 0 1 1 3-3c0 2-3 3-3 3zM12 8a3 3 0 1 0-3-3c0 2 3 3 3 3z" />
    </svg>
  );
}

export function StarIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="m12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.4l6.1-.8z" />
    </svg>
  );
}

export function CheckIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function CopyIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function TicketIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z" />
      <path d="M13 5v2M13 11v2M13 17v2" />
    </svg>
  );
}

export function ChartIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />
    </svg>
  );
}

export function CarIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 16 6.5 8.5A2 2 0 0 1 8.5 7h7a2 2 0 0 1 2 1.5L19 16" />
      <path d="M3 16h18v4h-2.5M3 20h2.5M9 20h6" />
      <circle cx="7.5" cy="18" r="1.6" />
      <circle cx="16.5" cy="18" r="1.6" />
    </svg>
  );
}

export function ArrowRightIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function AlertIcon(props) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3 2.5 20h19z" />
      <path d="M12 10v4M12 17.5v.01" />
    </svg>
  );
}