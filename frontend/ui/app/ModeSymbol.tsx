import type { ReactNode } from 'react';
import type { QuestionType } from '@/api/types';
import styles from './page.module.css';

const plates = {
  polar_terms: <>
    <circle cx="34" cy="28" r="22" fill="#afe2e3" /><path d="m14 21 9 2 5-6 10 5 7-5 9 4m-37 18 9-4 9 3 10-5 7 3" fill="none" />
    <path d="M26 13a8 8 0 0 1 16 0c0 6-8 15-8 15s-8-9-8-15z" fill="#cefc66" /><circle cx="34" cy="13" r="2" />
  </>,
  polarGuess: <>
    <path fill="#b3abff" d="M7 9h54v32H33L21 51V41H7z" /><path fill="#bce5ef" d="m14 34 9-13 8 8 9-14 14 19z" /><path d="m35 23 5-8 6 9-6-2z" fill="#fff4de" />
  </>,
  capitals: <>
    <path d="M6 48h60" /><path fill="#ffc6a5" d="M11 46V30h12v16m23 0V25h13v21" />
    <path fill="#afabff" d="M22 46V26h24v20z" /><path fill="#ffb57d" d="M19 26l15-12 15 12z" />
    <path d="M34 14V5l10 3-10 3m-7 21v9m7-9v9m7-9v9M15 35h3m33-4h3m-3 6h3" />
  </>,
  countries: <>
    <path fill="#ceebaa" d="m5 17 20-7 20 7 19-7v35l-19 7-20-7-20 7z" />
    <path d="M25 10v35m20-28v35" strokeDasharray="2 4" />
    <path fill="#9895ea" d="m16 27 9-6 10 5 10-4 5 10-9 7-10-3-7 4-4-7z" />
    <path fill="#cefc66" d="M52 4a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8z" /><circle cx="52" cy="12" r="2.3" fill="#292453" stroke="none" />
  </>,
  countryGuess: <>
    <path fill="#b3abff" d="M7 10h52v30H33L21 50V40H7z" />
    <path fill="#e6dfaa" d="m18 23 7-7 11 2 5-3 7 5-5 5-2 7-9-2-8 3-2-6z" />
    <path fill="#fff0cb" d="m43 33 14-18 6 5-14 18-9 5z" /><path d="m53 20 6 5m-16 8 6 5" />
  </>,
  landforms: <>
    <circle fill="#ffba82" cx="52" cy="13" r="7" />
    <path fill="#b3a5db" d="m4 46 17-28 17 28z" /><path fill="#e1ab86" d="m16 46 20-37 27 37z" />
    <path fill="#fff4de" d="m27 26 9-17 13 18-11-4-5 6z" /><path d="m33 44 6-10m4 10 2-3" />
  </>,
  seas: <>
    <path fill="#ffc58a" d="M35 23a10 10 0 0 1 20 0z" />
    <path d="m31 12 3 2M45 7V3m11 11 3-2" />
    <path fill="#88d9df" d="M6 23h58v21c-6 0-8 4-15 4s-9-3-15-3-9 4-16 4c-5 0-8-2-12-2z" />
    <path d="M14 34q4 2 8 0t8 0m10-6h10m-3 11q4 2 8 0" />
  </>,
  lakes: <>
    <path fill="#c1dba0" d="M5 33c3-10 14-9 15-16 2-7 17-11 23-5 6 7 16 3 19 13 4 11-2 20-14 21-9 1-13 8-27 4C10 47 2 43 5 33z" />
    <path fill="#7acbd8" d="M13 34c4-6 13-6 13-14 2-4 10-6 13-2 3 7 14 2 16 10 3 10-11 9-16 14-8 6-12-3-19-2-5 0-10-1-7-6z" /><path d="M25 32h10m0-5h7m9 15 3-2" />
  </>,
  rivers: <>
    <path fill="#e2d9a8" d="m6 13 13 3 15-7 17 3 13-6v37l-13 7-17-4-15 7-13-4z" />
    <path d="M29 12c-8 12 26 9 18 20-5 7-22 5-24 17m-11-24c9-1 14 10 26 10" stroke="#31345c" strokeWidth="6" />
    <path d="M29 12c-8 12 26 9 18 20-5 7-22 5-24 17m-11-24c9-1 14 10 26 10" stroke="#83ced9" strokeWidth="3" /><path d="m52 18 4-2m-43 27 4-2" />
  </>,
} satisfies Record<QuestionType | 'countryGuess' | 'polarGuess', ReactNode>;

export default function ModeSymbol({ type }: { type: keyof typeof plates }) {
  return <svg className={styles.modeSymbol} viewBox="0 0 70 56" aria-hidden="true" focusable="false" fill="none" stroke="#30294f" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round">{plates[type]}</svg>;
}
