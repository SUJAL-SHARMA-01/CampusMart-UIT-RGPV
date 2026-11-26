import React from 'react';

export function BrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" className="fill-[#0F1E36] dark:fill-emerald-600" />
      <path
        d="M10 12.5C10 11.1193 11.1193 10 12.5 10H23.5C24.8807 10 26 11.1193 26 12.5V20.5C26 23.8137 22.4183 26.5 18 27.5C13.5817 26.5 10 23.8137 10 20.5V12.5Z"
        className="fill-emerald-500/20 stroke-emerald-400 dark:fill-white/15 dark:stroke-white"
        strokeWidth="1.75"
      />
      <path
        d="M14.5 16.5L17.2 19.2L22 14.2"
        className="stroke-emerald-400 dark:stroke-white"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
