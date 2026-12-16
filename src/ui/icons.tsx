import type { ReactNode } from 'react';

/**
 * Line icons of the interface, drawn on a 24 × 24 grid with round caps and joins.
 * They take the text colour (`currentColor`), so tokens decide their colour.
 */
const ICONS = {
  // Interface
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  upload: <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  scissors: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.6 7.6 20 18M8.6 16.4 20 6" />
    </>
  ),
  rotate: <path d="M19 12a7 7 0 1 1-2.1-5M19 4v4h-4" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />,
  'rotate-left': <path d="M5 12a7 7 0 1 0 2.1-5M5 4v4h4" />,
  'to-start': <path d="M5 4.5h14M12 20V9M7.5 13.5 12 9l4.5 4.5" />,
  'to-end': <path d="M5 19.5h14M12 4v11M7.5 10.5 12 15l4.5-4.5" />,
  keep: <path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" />,
  'file-plus': (
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M12.5 11v6M9.5 14h6" />
    </>
  ),
  eraser: (
    <>
      <path d="M4.5 19.5h15M7 16.5l-2-2a1.5 1.5 0 0 1 0-2.1L13.4 4a1.5 1.5 0 0 1 2.1 0l3.5 3.5a1.5 1.5 0 0 1 0 2.1L12 16.5z" />
      <path d="M9.5 8l6.5 6.5" />
    </>
  ),
  hash: <path d="M9.5 4 8 20M16 4l-1.5 16M4.5 9h15M4 15h15" />,
  'zoom-in': (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5M8.5 11h5M11 8.5v5" />
    </>
  ),
  'zoom-out': (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5M8.5 11h5" />
    </>
  ),
  dots: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />,
  download: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  undo: <path d="M9 7H4V2M4.5 7A8 8 0 1 1 6 17" />,
  redo: <path d="M15 7h5V2M19.5 7A8 8 0 1 0 18 17" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  expand: <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />,
  collapse: <path d="M8 5l4 4 4-4M8 19l4-4 4 4" />,
  folder: (
    <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z" />
  ),
  wrench: (
    <path d="M14.5 5.5a4 4 0 0 0 4.9 4.9l-8.6 8.6a2.1 2.1 0 0 1-3-3l8.6-8.6a4 4 0 0 0-1.9-1.9z" />
  ),
  'chevron-up': <path d="M6 15l6-6 6 6" />,
  'chevron-left': <path d="M15 6l-6 6 6 6" />,
  'chevron-right': <path d="M9 6l6 6-6 6" />,
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  home: <path d="M4 11.5 12 5l8 6.5V20h-5v-5H9v5H4z" />,
  panel: <path d="M4 5h16v14H4zM9.5 5v14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  tiles: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  bulb: (
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  ),
  sliders: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4" />,
  'no-upload': <path d="M4 4l16 16M7 7H5v12h14v-2M10 5h9v9" />,
  'no-account': (
    <>
      <circle cx="9" cy="7.5" r="3.5" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 8l4 4M20 8l-4 4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.5h.01" />
    </>
  ),

  // Families and tools
  file: (
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M10 12h5M10 16h5" />
    </>
  ),
  organize: (
    <>
      <path d="M5 4h6v8H5zM13 4h6v8h-6z" />
      <path d="M8 12v2.5h8V12M12 14.5V20M9.5 17.5 12 20l2.5-2.5" />
    </>
  ),
  stamp: (
    <>
      <path d="M9.5 4h5l-.8 6h3.8a2 2 0 0 1 2 2v2.5h-15V12a2 2 0 0 1 2-2h3.8z" />
      <path d="M5.5 19h13" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M4 16l4.5-4.5 4 4 3-3 4.5 4.5" />
      <circle cx="15.5" cy="9.5" r="1.5" />
    </>
  ),
  'image-to-file': (
    <>
      <rect x="3.5" y="4" width="10" height="8" rx="1.5" />
      <path d="M11 9h6l3 3v8.5H11z" />
    </>
  ),
  inspect: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5M8 10.5h5" />
    </>
  ),
  mirror: <path d="M12 3.5v17M9 7.5 3.5 17H9zM15 7.5l5.5 9.5H15z" />,
  shrink: <path d="M4 4l5 5M9 5v4H5M20 20l-5-5M15 19v-4h4M20 4l-5 5M15 5v4h4M4 20l5-5M5 15h4v4" />,
  crop: <path d="M7 3v14h14M3 7h14v14" />,
  circles: (
    <>
      <circle cx="8" cy="9" r="3.5" />
      <circle cx="16" cy="9" r="3.5" />
      <circle cx="12" cy="15.5" r="3.5" />
    </>
  ),
  type: <path d="M5 6h14M12 6v13M9 19h6" />,
  table: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M3.5 10h17M10 10v9" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M15 4.5v15" />
    </>
  ),
  braces: (
    <path d="M9 4.5c-2 0-2.5 1-2.5 2.5v2.5c0 1.2-.8 2.5-2.5 2.5 1.7 0 2.5 1.3 2.5 2.5V17c0 1.5.5 2.5 2.5 2.5M15 4.5c2 0 2.5 1 2.5 2.5v2.5c0 1.2.8 2.5 2.5 2.5-1.7 0-2.5 1.3-2.5 2.5V17c0 1.5-.5 2.5-2.5 2.5" />
  ),
  swap: <path d="M5 9h13l-3.5-3.5M19 15H6l3.5 3.5" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M2.5 20h19" />,
  person: (
    <>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  sparkle: (
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
  ),
  replace: <path d="M7 4 3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7" />,
  scan: (
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16" />
  ),
  markdown: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M6.5 15V9l2.5 3 2.5-3v6M16.5 9v6M14.5 13l2 2 2-2" />
    </>
  ),
  code: <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />,
  // Chevrons and a slash: the type converter (spec § 1, mockup).
  convert: <path d="M8 6 4 12l4 6M16 6l4 6-4 6M13.5 5l-3 14" />,
  binary: <path d="M5 7v10M8 7h3v4H8zM8 13h3v4H8zM14 7v10M17 7h3v10h-3z" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </>
  ),
  regex: (
    <>
      <path d="M15 4v8M11.5 6l7 4M18.5 6l-7 4" />
      <circle cx="7" cy="17" r="2" />
    </>
  ),
  letters: (
    <path d="M3.5 18 7.5 6l4 12M5 14h5M15 11.5c.5-1 1.4-1.5 2.6-1.5 1.6 0 2.4.9 2.4 2.4V18M20 14.2c-3.6-.4-5.5.3-5.5 2 0 1.2.9 1.8 2.1 1.8 1.6 0 2.9-1.2 3.4-2.6" />
  ),
  palette: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.9 0-1.3-1.2-1.6-1.2-2.7 0-.8.6-1.4 1.5-1.4h2.2a3 3 0 0 0 3-3c0-4.4-3.4-8-7.5-8z" />
      <circle cx="8" cy="11" r="1" />
      <circle cx="11" cy="7.5" r="1" />
      <circle cx="15.5" cy="8.5" r="1" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  'eye-off': (
    <path d="M4 4l16 16M10 6a9.6 9.6 0 0 1 2-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.4 7.6C3.9 9.3 2.5 12 2.5 12S6 18.5 12 18.5c1.5 0 2.8-.4 4-1M9.9 10a2.5 2.5 0 0 0 3.6 3.5" />
  ),
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />,
  calculator: (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
      <path d="M8 8h8M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" />
    </>
  ),
  units: <path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3M12 7v10" />,
  percent: (
    <>
      <path d="M18 6 6 18" />
      <circle cx="7.5" cy="7.5" r="2" />
      <circle cx="16.5" cy="16.5" r="2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4M8 14h3" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9v4l2.5 1.5M9.5 3h5" />
    </>
  ),
  euro: <path d="M17 6.5A6.5 6.5 0 1 0 17 17.5M5 10.5h8M5 13.5h8" />,
  briefcase: (
    <>
      <rect x="3.5" y="8" width="17" height="11.5" rx="2.5" />
      <path d="M9 8V5.5h6V8M3.5 13h17" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3" />
    </>
  ),
  qr: (
    <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5M18.5 14H20v2.5M14 18.5V20h2.5M20 19.5v.5" />
  ),
  barcode: <path d="M4 5v14M7 5v14M10 5v14M14 5v14M16.5 5v14M20 5v14" />,
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01" />
    </>
  ),
  chat: (
    <>
      <path d="M4.5 5h15v10.5H10l-4.5 4v-4h-1z" />
      <path d="M8.5 10.25h.01M12 10.25h.01M15.5 10.25h.01" />
    </>
  ),
  wave: <path d="M4 12h1.5M7.5 8.5v7M11 5v14M14.5 8v8M18 10.5v3M20.5 12h.01" />,
  mic: (
    <>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
    </>
  ),
  film: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M8 5v14M16 5v14M3.5 12h4.5M16 12h4.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />
    </>
  ),
  password: (
    <>
      <rect x="3" y="8" width="18" height="8" rx="2.5" />
      <path d="M7 12h.01M10.5 12h.01M14 12h.01M17.5 12h.01" />
    </>
  ),
  zip: (
    <>
      <path d="M6 3.5h8.5L18 7v13.5H6z" />
      <path d="M11 3.5v2M11 7.5v2M11 11.5v2M10 15h2v3h-2z" />
    </>
  ),
  // QR codes
  link: (
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  ),
  wifi: (
    <path d="M3 9.5a13 13 0 0 1 18 0M6 12.8a8.5 8.5 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 19.5h.01" />
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  phone: (
    <path d="M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" />
  ),
  paste: (
    <>
      <path d="M9 4.5H6.5v16h11v-16H15" />
      <rect x="9" y="3" width="6" height="3" rx="1" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </>
  ),
  external: <path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v5.5H4.5V7H10" />,
  'scan-code': (
    <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15M7 12h10" />
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
  edit: (
    <>
      <path d="M4.5 19.5l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3l-10 10z" />
      <path d="M13.5 7.5l3 3" />
    </>
  ),
  // PDF editor
  cursor: (
    <>
      <path d="M6 3.5l12 7-5.2 1.3L10 17z" />
      <path d="M12.8 11.8 17 18" />
    </>
  ),
  replaceText: (
    <>
      <path d="M4 6h9M8.5 6v11M6.5 17h4" />
      <path d="M15 13.5h5M17.5 11v8" />
    </>
  ),
  addText: (
    <>
      <path d="M4 6h10M9 6v12M7 18h4" />
      <path d="M17 9v8M13 13h8" />
    </>
  ),
  sign: (
    <>
      <path d="M3.5 16c3-6 5-9 6.5-8s-2 7 0 7 3-5 4.5-4-1 4 1 4 2-2 5-2" />
      <path d="M3.5 20h17" />
    </>
  ),
  whiteout: (
    <>
      <rect x="3.5" y="7" width="17" height="10" rx="2" />
      <path d="M7 12h3M13 12h4" strokeDasharray="1 2" />
    </>
  ),
  form: (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
      <path d="M7.5 8h5M7.5 12.5h9M7.5 17h3" />
      <rect x="13.5" y="15.5" width="3" height="3" rx=".6" />
    </>
  ),
  marker: (
    <>
      <path d="M14.5 4.5l5 5-8 8H6.5v-5z" />
      <path d="M4 20.5h9" />
    </>
  ),
  redact: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M7 10h10M7 14h6" strokeWidth="3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  zoomIn: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5M8.5 11h5M11 8.5v5" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5M8.5 11h5" />
    </>
  ),
  bold: <path d="M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a4 4 0 0 1 0 8H7z" />,
  italic: <path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15" />,
  pen: <path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z" />,
  underline: <path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14" />,
  strike: (
    <path d="M4 12h16M16.5 7.5C16 5.5 14 4.5 12 4.5c-2.5 0-4.5 1.3-4.5 3.4M8 16.5c.6 2 2.3 3 4.3 3 2.7 0 4.5-1.4 4.5-3.5" />
  ),
  square: <rect x="4.5" y="4.5" width="15" height="15" rx="2" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />,
  line: <path d="M5 19 19 5" />,
  arrow: <path d="M5 19 19 5M10 5h9v9" />,
  comment: <path d="M4.5 5h15v10.5H10l-4.5 4v-4h-1z" />,
  alert: (
    <>
      <path d="M12 4 21 19.5H3z" />
      <path d="M12 10v4.5M12 17h.01" />
    </>
  ),
  // Image optimizer
  arrows: <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />,
  sort: <path d="M8 18V6M4.5 9.5 8 6l3.5 3.5M16 6v12M12.5 14.5 16 18l3.5-3.5" />,
  'sort-up': <path d="M12 18V6M7.5 10.5 12 6l4.5 4.5" />,
  'sort-down': <path d="M12 6v12M7.5 13.5 12 18l4.5-4.5" />,
  filter: <path d="M4.5 5.5h15l-6 7.5v4.5l-3 1.5v-6z" />,
  columns: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M9.2 5v14M14.8 5v14" />
    </>
  ),
  'list-check': <path d="M4 7.5l1.5 1.5L8.5 6M4 15.5l1.5 1.5 3-3M11.5 7.5h8.5M11.5 15.5h8.5" />,
  chain: <path d="M9 7H7.5a4.5 4.5 0 0 0 0 9H9M15 7h1.5a4.5 4.5 0 0 1 0 9H15M8.5 11.5h7" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  readonly name: IconName;
  /** Width and height, in CSS pixels. */
  readonly size: number;
  readonly strokeWidth?: number;
}

/** A decorative icon: the text next to it, or an `aria-label` on its button, names it. */
export function Icon({ name, size, strokeWidth = 1.75 }: IconProps): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
