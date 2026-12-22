import React from 'react';

/**
 * Simple, recognizable ClassRescue brand mark combining a calendar grid and a rescue checkmark.
 */
export function BrandMark({ className = 'w-8 h-8' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#4F46E5" />
      <rect x="8" y="10" width="20" height="18" rx="3.5" fill="white" fillOpacity="0.16" stroke="white" strokeWidth="1.8" />
      <path d="M8 15.5H28" stroke="white" strokeWidth="1.6" />
      <path d="M13 7.5V11.5M23 7.5V11.5" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M13.5 21.5L16.7 24.7L22.8 18.6"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
