/**
 * Authored icons, drawn on a 24px grid.
 *
 * Outline marks share a 1.6 stroke, round caps and round joins. Brand marks
 * (WhatsApp, Instagram, Facebook) are solid, because that is how those marks
 * are drawn; mixing them into the outline set would misrepresent them.
 */

type IconProps = {
  className?: string;
  size?: number;
};

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Svg({
  size = 20,
  className,
  children,
  solid,
}: IconProps & { children: React.ReactNode; solid?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...(solid ? { fill: "currentColor" } : {})}
    >
      {children}
    </svg>
  );
}

export function ArrowRight(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 12h15" {...stroke} />
      <path d="M13 6l6 6-6 6" {...stroke} />
    </Svg>
  );
}

/** A circled "i": more about the thing beside it. */
export function Info(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M12 11v5.5" {...stroke} />
      <path d="M12 7.6v.1" {...stroke} strokeWidth={2.2} />
    </Svg>
  );
}

export function ArrowLeft(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 12H5" {...stroke} />
      <path d="M11 6l-6 6 6 6" {...stroke} />
    </Svg>
  );
}

export function ArrowDown(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v15" {...stroke} />
      <path d="M6 13l6 6 6-6" {...stroke} />
    </Svg>
  );
}

export function Parcel(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.2L20 7.4v9.2L12 20.8 4 16.6V7.4z" {...stroke} />
      <path d="M4 7.4l8 4.2 8-4.2" {...stroke} />
      <path d="M12 11.6v9.2" {...stroke} />
      <path d="M8 5.3l8 4.2" {...stroke} />
    </Svg>
  );
}

export function Pin(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" {...stroke} />
      <circle cx="12" cy="10" r="2.6" {...stroke} />
    </Svg>
  );
}

export function Clock(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.4" {...stroke} />
      <path d="M12 7.4V12l3.2 2" {...stroke} />
    </Svg>
  );
}

export function Phone(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        d="M8.2 4.5H5.6A1.6 1.6 0 0 0 4 6.2c0 7.6 6.2 13.8 13.8 13.8a1.6 1.6 0 0 0 1.7-1.6v-2.6l-3.6-1.2-1.8 2.2a13 13 0 0 1-5-5l2.2-1.8z"
        {...stroke}
      />
    </Svg>
  );
}

export function Mail(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.4" y="5.6" width="17.2" height="12.8" rx="1.8" {...stroke} />
      <path d="M3.9 7.2l7.2 5a1.6 1.6 0 0 0 1.8 0l7.2-5" {...stroke} />
    </Svg>
  );
}

export function Menu(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" {...stroke} />
    </Svg>
  );
}

/** Filters: three sliders, each with its knob. */
export function Filter(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h7M15 18h5" {...stroke} />
      <circle cx="15" cy="6" r="2" {...stroke} />
      <circle cx="9" cy="12" r="2" {...stroke} />
      <circle cx="13" cy="18" r="2" {...stroke} />
    </Svg>
  );
}

export function Close(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6L6 18" {...stroke} />
    </Svg>
  );
}

export function WhatsApp(props: IconProps) {
  return (
    <Svg {...props} solid>
      <path d="M12.03 2.5c-5.24 0-9.5 4.24-9.5 9.47 0 1.67.44 3.3 1.28 4.74L2.5 21.5l4.94-1.28a9.5 9.5 0 0 0 4.59 1.17h.01c5.24 0 9.5-4.24 9.5-9.47a9.4 9.4 0 0 0-2.79-6.7 9.45 9.45 0 0 0-6.72-2.72zm0 17.33h-.01a7.9 7.9 0 0 1-4.01-1.1l-.29-.17-2.93.77.78-2.85-.19-.29a7.83 7.83 0 0 1-1.21-4.22c0-4.35 3.55-7.88 7.9-7.88a7.85 7.85 0 0 1 5.58 2.31 7.79 7.79 0 0 1 2.31 5.58c0 4.35-3.55 7.85-7.93 7.85zm4.34-5.88c-.24-.12-1.41-.69-1.62-.77-.22-.08-.38-.12-.54.12-.16.24-.62.77-.76.93-.14.16-.28.18-.52.06a6.46 6.46 0 0 1-1.9-1.17 7.15 7.15 0 0 1-1.32-1.63c-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.29-.74-1.77-.19-.46-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.59 4.11 3.63.58.25 1.03.4 1.38.51.58.18 1.1.16 1.52.1.46-.07 1.41-.58 1.61-1.13.2-.55.2-1.03.14-1.13-.06-.1-.22-.16-.46-.28z" />
    </Svg>
  );
}

export function Instagram(props: IconProps) {
  return (
    <Svg {...props} solid>
      <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.8 3.8 0 0 1-1.38-.9 3.8 3.8 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23-.06-1.27-.07-1.65-.07-4.85s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16zm0 1.98c-3.15 0-3.5.01-4.74.07-1.14.05-1.76.24-2.17.4-.55.21-.94.47-1.35.88-.41.41-.67.8-.88 1.35-.16.41-.35 1.03-.4 2.17-.06 1.24-.07 1.59-.07 4.74s.01 3.5.07 4.74c.05 1.14.24 1.76.4 2.17.21.55.47.94.88 1.35.41.41.8.67 1.35.88.41.16 1.03.35 2.17.4 1.24.06 1.59.07 4.74.07s3.5-.01 4.74-.07c1.14-.05 1.76-.24 2.17-.4.55-.21.94-.47 1.35-.88.41-.41.67-.8.88-1.35.16-.41.35-1.03.4-2.17.06-1.24.07-1.59.07-4.74s-.01-3.5-.07-4.74c-.05-1.14-.24-1.76-.4-2.17a3.6 3.6 0 0 0-.88-1.35 3.6 3.6 0 0 0-1.35-.88c-.41-.16-1.03-.35-2.17-.4-1.24-.06-1.59-.07-4.74-.07zm0 3.37a5.04 5.04 0 1 1 0 10.08 5.04 5.04 0 0 1 0-10.08zm0 8.31a3.27 3.27 0 1 0 0-6.54 3.27 3.27 0 0 0 0 6.54zm6.42-8.51a1.18 1.18 0 1 1-2.36 0 1.18 1.18 0 0 1 2.36 0z" />
    </Svg>
  );
}

export function Facebook(props: IconProps) {
  return (
    <Svg {...props} solid>
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06C2 17.08 5.66 21.25 10.44 22v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.77-3.91 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22C18.34 21.25 22 17.08 22 12.06z" />
    </Svg>
  );
}

export function Search(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.4" {...stroke} />
      <path d="M15.6 15.6L20 20" {...stroke} />
    </Svg>
  );
}

export function Profile(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8.4" r="3.7" {...stroke} />
      <path d="M4.8 19.6a7.2 7.2 0 0 1 14.4 0" {...stroke} />
    </Svg>
  );
}

export function People(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="9.2" cy="8.4" r="3.4" {...stroke} />
      <path d="M2.8 19.6a6.4 6.4 0 0 1 12.8 0" {...stroke} />
      <path d="M15.4 5.2a3.4 3.4 0 0 1 0 6.4" {...stroke} />
      <path d="M18 14.2a6.4 6.4 0 0 1 3.2 5.4" {...stroke} />
    </Svg>
  );
}

export function Cart(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 4h2.1l2.2 10.2a1.6 1.6 0 0 0 1.6 1.3h7.7a1.6 1.6 0 0 0 1.6-1.2L20 7.4H6" {...stroke} />
      <circle cx="9.5" cy="19.5" r="1.3" {...stroke} />
      <circle cx="17" cy="19.5" r="1.3" {...stroke} />
    </Svg>
  );
}

export function Minus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 12h12" {...stroke} />
    </Svg>
  );
}

export function Plus(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 6v12M6 12h12" {...stroke} />
    </Svg>
  );
}

/*
 * The shop's categories. Same grid, same 1.6 stroke, but each is drawn as the
 * object on the counter rather than an abstract sign: two prints, a mitred
 * frame, a photo mug, a cell, a ring, a camera, a wrapped box and a price tag.
 */

export function Photos(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7.4 6.4V5.1A1.3 1.3 0 0 1 8.7 3.8h10.9a1.3 1.3 0 0 1 1.3 1.3V16a1.3 1.3 0 0 1-1.3 1.3h-1.3" {...stroke} />
      <rect x="3.1" y="7.6" width="13.6" height="12.6" rx="1.3" {...stroke} />
      <path d="M3.4 18.2l4.1-4.1 3.1 3.1 1.9-1.9 3.6 3.6" {...stroke} />
      <circle cx="12.4" cy="11.3" r="1.2" {...stroke} />
    </Svg>
  );
}

export function Frame(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.2" {...stroke} />
      <rect x="7.2" y="7.2" width="9.6" height="9.6" rx="0.6" {...stroke} />
      <path d="M3.8 3.8l3.4 3.4M20.2 3.8l-3.4 3.4M3.8 20.2l3.4-3.4M20.2 20.2l-3.4-3.4" {...stroke} />
    </Svg>
  );
}

export function Mug(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.2 6h11.6v9.8a3.7 3.7 0 0 1-3.7 3.7H7.9a3.7 3.7 0 0 1-3.7-3.7z" {...stroke} />
      <path d="M15.8 8.6h1.6a2.8 2.8 0 0 1 0 5.6h-1.6" {...stroke} />
      <path d="M10 15.6s-2.9-1.6-2.9-3.6a1.5 1.5 0 0 1 2.9-.7 1.5 1.5 0 0 1 2.9.7c0 2-2.9 3.6-2.9 3.6z" {...stroke} />
    </Svg>
  );
}

export function Battery(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.6" y="7.2" width="16.6" height="9.6" rx="1.8" {...stroke} />
      <path d="M19.2 10.2h1.1a.9.9 0 0 1 .9.9v1.8a.9.9 0 0 1-.9.9h-1.1" {...stroke} />
      <path d="M11.7 9.2l-2.4 3.1h3.2l-2.4 3.1" {...stroke} />
    </Svg>
  );
}

export function Ring(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="15" r="5.7" {...stroke} />
      <path d="M9.3 6.2l1.1-2.3h3.2l1.1 2.3L12 9.3z" {...stroke} />
      <path d="M9.3 6.2h5.4" {...stroke} />
    </Svg>
  );
}

export function Camera(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        d="M3.2 8.7a1.7 1.7 0 0 1 1.7-1.7h2.6l1.6-2.3h5.8l1.6 2.3h2.6a1.7 1.7 0 0 1 1.7 1.7v9a1.7 1.7 0 0 1-1.7 1.7H4.9a1.7 1.7 0 0 1-1.7-1.7z"
        {...stroke}
      />
      <circle cx="12" cy="13" r="3.6" {...stroke} />
      <path d="M17.4 10.1h.01" {...stroke} strokeWidth={2.2} />
    </Svg>
  );
}

export function GiftBox(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.4" y="8.2" width="17.2" height="4" rx="0.9" {...stroke} />
      <path d="M5 12.2v7a1.3 1.3 0 0 0 1.3 1.3h11.4a1.3 1.3 0 0 0 1.3-1.3v-7" {...stroke} />
      <path d="M12 8.2v12.3" {...stroke} />
      <path d="M12 8.2C10.9 5 7.3 4.3 7.3 6.4c0 1.4 2.4 1.8 4.7 1.8zM12 8.2c1.1-3.2 4.7-3.9 4.7-1.8 0 1.4-2.4 1.8-4.7 1.8z" {...stroke} />
    </Svg>
  );
}

export function Tag(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        d="M3.4 11.9V4.9a1.5 1.5 0 0 1 1.5-1.5h7a1.5 1.5 0 0 1 1.06.44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-7 7a1.5 1.5 0 0 1-2.12 0l-7.3-7.3a1.5 1.5 0 0 1-.44-1.06z"
        {...stroke}
      />
      <circle cx="7.9" cy="7.9" r="1.3" {...stroke} />
      <path d="M11.3 16.2l4.4-4.4" {...stroke} />
      <path d="M11.7 12.4h.01M15.3 16h.01" {...stroke} strokeWidth={2.2} />
    </Svg>
  );
}

/*
 * The shop's own marks for the catalogue. "Your photo" is a portrait print —
 * a head and shoulders inside a print's edge — because what it promises is
 * that the customer's own picture goes on the thing.
 */

export function YourPhoto(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4.2" y="3.4" width="15.6" height="17.2" rx="1.3" {...stroke} />
      <circle cx="12" cy="10" r="2.9" {...stroke} />
      <path d="M6.9 20.4c.7-3.2 2.7-4.9 5.1-4.9s4.4 1.7 5.1 4.9" {...stroke} />
    </Svg>
  );
}

/* ---- The photo step's tools -------------------------------------------- */

/** An arrow rising out of a tray: add photos. */
export function Upload(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 15V4" {...stroke} />
      <path d="M7.5 8.5 12 4l4.5 4.5" {...stroke} />
      <path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" {...stroke} />
    </Svg>
  );
}

export function Download(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v11" {...stroke} />
      <path d="M7.5 10.5 12 15l4.5-4.5" {...stroke} />
      <path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" {...stroke} />
    </Svg>
  );
}

export function Printer(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 9V4h10v5" {...stroke} />
      <path d="M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17" {...stroke} />
      <path d="M7 14h10v6H7z" {...stroke} />
    </Svg>
  );
}

/** A quarter turn, clockwise. */
export function Rotate(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" {...stroke} />
      <path d="M19.5 4.5v4h-4" {...stroke} />
    </Svg>
  );
}

/** The two corner brackets of a crop. */
export function Crop(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6.5 3v14.5H21" {...stroke} />
      <path d="M3 6.5h14.5V21" {...stroke} />
    </Svg>
  );
}

/** A disc half filled: colour to black and white. */
export function Greyscale(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8" {...stroke} />
      <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
    </Svg>
  );
}

export function Check(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" {...stroke} />
    </Svg>
  );
}

/** A warning, drawn as a triangle with its mark. */
export function Alert(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10.3 4.3a2 2 0 0 1 3.4 0l7 12.2a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3Z" {...stroke} />
      <path d="M12 9.5v4" {...stroke} />
      <circle cx="12" cy="16.6" r="0.4" {...stroke} />
    </Svg>
  );
}

export function Trash(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 6.5h15" {...stroke} />
      <path d="M9.5 6.5V4.5h5v2" {...stroke} />
      <path d="M6.5 6.5 7.4 19a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12.5" {...stroke} />
    </Svg>
  );
}

/** A magnifier with a plus: zoom in. */
export function ZoomIn(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10.5" cy="10.5" r="6.5" {...stroke} />
      <path d="m15.5 15.5 4.5 4.5M10.5 7.8v5.4M7.8 10.5h5.4" {...stroke} />
    </Svg>
  );
}

/** A rectangle turned through a quarter: the print's orientation. */
export function Turn(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="7" width="11" height="14" rx="1.5" {...stroke} />
      <path d="M13 3.5h4.5A3 3 0 0 1 20.5 6.5V11" {...stroke} />
      <path d="m18.5 9 2 2 2-2" {...stroke} />
    </Svg>
  );
}

/** A pencil: edit this photo. */
export function Pencil(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15.5 4.5 19.5 8.5 8.5 19.5H4.5V15.5Z" {...stroke} />
      <path d="M13 7l4 4" {...stroke} />
    </Svg>
  );
}

/* ---- Admin console --------------------------------------------------------- */

/** Four panels of unequal size: the dashboard. */
export function Panels(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="7" height="9" rx="1.5" {...stroke} />
      <rect x="13" y="4" width="7" height="5" rx="1.5" {...stroke} />
      <rect x="4" y="15" width="7" height="5" rx="1.5" {...stroke} />
      <rect x="13" y="11" width="7" height="9" rx="1.5" {...stroke} />
    </Svg>
  );
}

/** Three columns on a baseline: analytics. */
export function Chart(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h16" {...stroke} />
      <rect x="5.5" y="12" width="3" height="5.5" rx="1" {...stroke} />
      <rect x="10.5" y="8" width="3" height="9.5" rx="1" {...stroke} />
      <rect x="15.5" y="4.5" width="3" height="13" rx="1" {...stroke} />
    </Svg>
  );
}

/** Three sliders: settings. */
export function Sliders(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" {...stroke} />
      <circle cx="15" cy="7" r="2" {...stroke} />
      <circle cx="9" cy="12" r="2" {...stroke} />
      <circle cx="17" cy="17" r="2" {...stroke} />
    </Svg>
  );
}

export function Box(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.4l7.6 4v9.2L12 20.6l-7.6-4V7.4z" {...stroke} />
      <path d="M4.4 7.4L12 11.4l7.6-4M12 11.4v9.2" {...stroke} />
    </Svg>
  );
}

/** A bank of parcel lockers: delivery to a Courier Guy locker. */
export function Locker(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.6" {...stroke} />
      <path d="M12 3.6v16.8M3.6 9.2H12M3.6 14.8H12M12 12h8.4M9.4 6.4v.6M9.4 12v.6M9.4 17.6v.6M14.6 8v.6M14.6 15.6v.6" {...stroke} />
    </Svg>
  );
}

/** Shelving with stock on it: the console's Stock page. */
export function Shelves(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 3.5v17M20 3.5v17M4 12h16M4 20.5h16" {...stroke} />
      <path d="M7 12V7.5h4.5V12M13.5 20.5v-5h4v5" {...stroke} />
    </Svg>
  );
}

export function External(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13.6 5H19v5.4M19 5l-8 8" {...stroke} />
      <path d="M17 13.6V18a1.6 1.6 0 0 1-1.6 1.6H6.6A1.6 1.6 0 0 1 5 18V8.6A1.6 1.6 0 0 1 6.6 7H11" {...stroke} />
    </Svg>
  );
}

export function SignOut(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 4.6H6.6A1.6 1.6 0 0 0 5 6.2v11.6a1.6 1.6 0 0 0 1.6 1.6H10" {...stroke} />
      <path d="M14.6 8l4 4-4 4M18.6 12H9.4" {...stroke} />
    </Svg>
  );
}

/** The handle a row is dragged by. */
export function Grip(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9.4 6.4h.01M14.6 6.4h.01M9.4 12h.01M14.6 12h.01M9.4 17.6h.01M14.6 17.6h.01" {...stroke} strokeWidth={2.6} />
    </Svg>
  );
}

export function ArrowUp(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 19V5M6 11l6-6 6 6" {...stroke} />
    </Svg>
  );
}

export function Ruler(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3.6 15.6L15.6 3.6l4.8 4.8-12 12z" {...stroke} />
      <path d="M7.4 11.8l1.8 1.8M10 9.2l1.4 1.4M12.6 6.6l1.8 1.8" {...stroke} />
    </Svg>
  );
}

export function Card(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.2" {...stroke} />
      <path d="M3 9.8h18" {...stroke} />
      <path d="M6.6 14.6h3.6" {...stroke} />
    </Svg>
  );
}

export function Truck(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.8 6.4h10.8v9.4H2.8z" {...stroke} />
      <path d="M13.6 9.4h4l2.8 3.2v3.2h-6.8" {...stroke} />
      <circle cx="7" cy="17.4" r="1.8" {...stroke} />
      <circle cx="17" cy="17.4" r="1.8" {...stroke} />
    </Svg>
  );
}
