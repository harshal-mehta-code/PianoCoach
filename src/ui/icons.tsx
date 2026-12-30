const P: Record<string, string> = {
  today: 'M12 3v2M5.6 5.6 7 7M3 12h2M19 12h2M17 7l1.4-1.4M12 8a4 4 0 0 1 4 4H8a4 4 0 0 1 4-4ZM3 16h18M7 20h10',
  practice: 'M4 5h16v14H4zM9.3 5v8M14.7 5v8M9.3 13v6M14.7 13v6',
  songs: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  progress: 'M4 20V13M10 20V8M16 20v-9M4 20h17M21 4l-6 5-5-3-6 5',
  close: 'M6 6l12 12M18 6 6 18',
  gear: 'M4 7h9M18 7h2M4 17h2M11 17h9M15.500 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8.500 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  play: 'M8 5.5v13l10.5-6.5z',
  stop: 'M7 7h10v10H7z',
  check: 'M5 12.5 10 17.5 19.5 7',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  ear: 'M7 9a5 5 0 0 1 10 0c0 4-3.5 4.500-3.500 7.500A3 3 0 0 1 8 18M10 9.500a2 2 0 0 1 4 0c0 1.500-1.500 2-1.500 3',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  share: 'M12 15V3.500M8 7l4-4 4 4M6 11H5v10h14V11h-1',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  redo: 'M5 12a7 7 0 1 0 2.300-5.200M5 4v4h4',
  slow: 'M12 7v5l-3 3M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  file: 'M12 16V5M8 9l4-4 4 4M5 15v5h14v-5',
}
export function Icon({ n, size = 22 }: { n: keyof typeof P | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={n === 'play' || n === 'stop' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n]} />
    </svg>
  )
}
