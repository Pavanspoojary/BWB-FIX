import { FaqEntry } from '@/components/FaqAccordion';

export const FAQ_ITEMS: FaqEntry[] = [
  {
    q: 'Is my video ever uploaded to a server?',
    a: 'No. Every byte of your corrupted video is inspected and rebuilt locally inside your browser using a Web Worker. Zero footage leaves your device.',
  },
  {
    q: 'When do I pay?',
    a: 'Diagnosis and the watermarked preview (up to 20 seconds) are 100% free. You pay $2.99 only after you see your recovered video playing cleanly, or unlock unlimited repairs forever with the $39 Lifetime Unlimited launch offer.',
  },
  {
    q: 'Does BWB Repair re-encode or reduce video quality?',
    a: 'No. It copies your original H.264/H.265 video and AAC audio frames byte-for-byte and writes a fresh moov index atom around them. Original quality is preserved.',
  },
  {
    q: 'Why does it sometimes ask for a healthy reference video?',
    a: 'When a camera or app crashes mid-recording, codec headers (SPS/PPS/VPS) are often missing from the damaged file. A short working clip from the same camera and settings supplies those headers.',
  },
  {
    q: 'What if the repair fails?',
    a: 'If your file cannot be recovered, you are charged $0 and see a plain-language explanation of why.',
  },
  {
    q: 'What is included in Lifetime Unlimited ($39)?',
    a: 'Unlimited video repairs across all supported formats (MP4, MOV, M4V), all future repair engine updates, no subscriptions, and a personal use license.',
  },
  {
    q: 'Which files can I recover?',
    a: 'Try a single-segment MP4, MOV or M4V recording with H.264 or H.265 video and optional AAC audio. This tool rebuilds a missing or damaged index. It cannot recreate missing footage, undo encryption or repair every damaged frame. Fragmented recordings, AVI, MKV, WebM, ProRes, AV1 and VP9 are unsupported. HEVC previews need browser and device support.',
  },
  {
    q: 'Why is the preview shorter than my recording?',
    a: 'The preview contains up to half the recovered frames, capped at 20 seconds and 64 MiB of media. After purchase, each full export requires an internet connection to verify payment. Your browser processes the original file locally.',
  },
];

export const GUIDES = [
  {
    slug: 'moov-atom-missing',
    tag: 'MP4 · MOV',
    title: 'Fix "moov atom not found" in interrupted recordings',
    summary:
      'Why cameras and screen recorders leave an empty index when power cuts out, and how rebuilding the moov box restores the full clip.',
  },
  {
    slug: 'gopro-dji-crash',
    tag: 'Action Cameras',
    title: 'Recover GoPro, DJI & drone MP4s after a battery drop',
    summary:
      'Steps to pair a corrupted action-cam recording with a healthy reference clip recorded at the same resolution and frame rate.',
  },
  {
    slug: 'iphone-mov-recovery',
    tag: 'iOS · macOS',
    title: 'Repair unplayable iPhone MOV and Photo Booth files',
    summary:
      'How to salvage long iOS or macOS recordings that froze when storage filled up or the app quit unexpectedly.',
  },
  {
    slug: 'prevent-corrupted-takes',
    tag: 'Prevention',
    title: 'How to avoid unfinalized video files on set',
    summary:
      'Simple habits for SD cards, battery swaps, and external recorders so your moov index always flushes cleanly.',
  },
];
