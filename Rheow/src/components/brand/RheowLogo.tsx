import React, { useId } from 'react';

export type LogoVariant =
  | 'flow'
  | 'tile-dark'
  | 'tile-light'
  | 'symbol-color'
  | 'symbol-dark'
  | 'symbol-small'
  | 'horizontal-color'
  | 'horizontal-dark';

export type LogoSize = 'sm' | 'md' | 'lg';

export interface RheowLogoProps extends React.SVGProps<SVGSVGElement> {
  variant?: LogoVariant;
  size?: LogoSize;
  className?: string;
  title?: string;
}

const SIZE_CLASSES: Record<LogoSize, string> = {
  sm: 'w-[22px] h-[22px]',
  md: 'w-7 h-7',
  lg: 'w-9 h-9',
};

/**
 * Official Rheow Brand Logo component.
 * `'flow'` / `'tile-dark'` render the exact 1:1 exported 3-stream flow squircle mark
 * from FigCraft Page 11 (`Rheow / Brand Logo`, node `23054`: SM 22px, MD 28px, LG 36px).
 */
export const RheowLogo: React.FC<RheowLogoProps> = ({
  variant = 'flow',
  size = 'sm',
  className,
  title = 'Rheow',
  ...props
}) => {
  const clipId = useId();
  const resolvedClass = className ?? SIZE_CLASSES[size];

  switch (variant) {
    case 'flow':
    case 'tile-dark':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 22 22"
          fill="none"
          role="img"
          aria-label={title}
          className={`shrink-0 rheow-logo-tile ${resolvedClass}`}
          {...props}
        >
          <title>{title}</title>
          <defs>
            <clipPath id={clipId}>
              <path d="M9.6 0L12.4 0C15.76 0 17.44 0 18.724 0.654C19.853 1.229 20.771 2.147 21.346 3.276C22 4.56 22 6.24 22 9.6L22 12.4C22 15.76 22 17.44 21.346 18.724C20.771 19.853 19.853 20.771 18.724 21.346C17.44 22 15.76 22 12.4 22L9.6 22C6.24 22 4.56 22 3.276 21.346C2.147 20.771 1.229 19.853 0.654 18.724C0 17.44 0 15.76 0 12.4L0 9.6C0 6.24 0 4.56 0.654 3.276C1.229 2.147 2.147 1.229 3.276 0.654C4.56 0 6.24 0 9.6 0Z" />
            </clipPath>
          </defs>
          <g>
            {/* Squircle surface (#1F1F24) */}
            <path
              d="M9.6 0L12.4 0C15.76 0 17.44 0 18.724 0.654C19.853 1.229 20.771 2.147 21.346 3.276C22 4.56 22 6.24 22 9.6L22 12.4C22 15.76 22 17.44 21.346 18.724C20.771 19.853 19.853 20.771 18.724 21.346C17.44 22 15.76 22 12.4 22L9.6 22C6.24 22 4.56 22 3.276 21.346C2.147 20.771 1.229 19.853 0.654 18.724C0 17.44 0 15.76 0 12.4L0 9.6C0 6.24 0 4.56 0.654 3.276C1.229 2.147 2.147 1.229 3.276 0.654C4.56 0 6.24 0 9.6 0Z"
              fill="var(--tok-popover, #1F1F24)"
            />
            {/* Exact 3-stream flow paths from FigCraft node 23054 */}
            <g clipPath={`url(#${clipId})`}>
              <path
                transform="translate(4.8 7.46)"
                d="M0 0L3.69 0C5.76 0 6.94 2.8 9.01 2.8L12.4 2.8"
                fill="none"
                stroke="var(--tok-foreground, #F4F4F5)"
                strokeWidth="2.07"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                transform="translate(4.8 11.44)"
                d="M0 0L3.25 0C5.02 0 6.2 3.1 8.71 3.1L12.4 3.1"
                fill="none"
                stroke="var(--tok-primary-accent, #3B82F6)"
                strokeWidth="2.07"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                transform="translate(4.8 15.43)"
                d="M0 0L3.25 0"
                fill="none"
                stroke="var(--tok-border-input-strong, #71717A)"
                strokeWidth="2.07"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            {/* 1px inside squircle border (#34343D) */}
            <path
              d="M3.276 0.654C4.56 0 6.24 0 9.6 0L12.4 0C15.76 0 17.44 0 18.724 0.654C19.853 1.229 20.771 2.147 21.346 3.276C22 4.56 22 6.24 22 9.6L22 12.4C22 15.76 22 17.44 21.346 18.724C20.771 19.853 19.853 20.771 18.724 21.346C17.44 22 15.76 22 12.4 22L9.6 22C6.24 22 4.56 22 3.276 21.346C2.147 20.771 1.229 19.853 0.654 18.724C0 17.44 0 15.76 0 12.4L0 9.6C0 6.24 0 4.56 0.654 3.276C1.229 2.147 2.147 1.229 3.276 0.654ZM3.73 1.545C2.789 2.024 2.024 2.789 1.545 3.73C0.963 4.873 1 6.397 1 9.6L1 12.4C1 15.603 0.963 17.127 1.545 18.27C2.024 19.211 2.789 19.976 3.73 20.455C4.873 21.037 6.397 21 9.6 21L12.4 21C15.603 21 17.127 21.037 18.27 20.455C19.211 19.976 19.976 19.211 20.455 18.27C21.037 17.127 21 15.603 21 12.4L21 9.6C21 6.397 21.037 4.873 20.455 3.73C19.976 2.789 19.211 2.024 18.27 1.545C17.127 0.963 15.603 1 12.4 1L9.6 1C6.397 1 4.873 0.963 3.73 1.545Z"
              fill="var(--tok-border-hover, #34343D)"
              fillRule="evenodd"
            />
          </g>
        </svg>
      );

    case 'tile-light':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 256 256"
          role="img"
          aria-label={title}
          className={`overflow-visible rheow-logo-tile ${resolvedClass}`}
          {...props}
        >
          <title>{title}</title>
          <rect
            x="4"
            y="4"
            width="248"
            height="248"
            rx="52"
            fill="#ffffff"
            stroke="rgba(0, 0, 0, 0.13)"
            strokeWidth="7"
          />
          <g transform="translate(18, 18) scale(0.859375)">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path stroke="#2563eb" strokeWidth="28" d="M 102 48 L 168 114" />
              <path stroke="#0a0a0a" strokeWidth="28" d="M 52 98 L 126 172 A 26 26 0 0 0 144 180 L 204 180" />
              <path stroke="#0a0a0a" strokeWidth="28" d="M 52 154 L 82 184" />
            </g>
          </g>
        </svg>
      );

    case 'symbol-color':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 256 256"
          role="img"
          aria-label={title}
          className={resolvedClass}
          {...props}
        >
          <title>{title}</title>
          <g fill="none" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#2563eb" d="M 102 48 L 168 114" />
            <path stroke="#0a0a0a" d="M 52 98 L 126 172 A 26 26 0 0 0 144 180 L 204 180" />
            <path stroke="#0a0a0a" d="M 52 154 L 82 184" />
          </g>
        </svg>
      );

    case 'symbol-dark':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 256 256"
          role="img"
          aria-label={title}
          className={resolvedClass}
          {...props}
        >
          <title>{title}</title>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#3b82f6" strokeWidth="24" d="M 102 48 L 168 114" />
            <path stroke="#ffffff" strokeWidth="24" d="M 52 98 L 126 172 A 26 26 0 0 0 144 180 L 204 180" />
            <path stroke="#ffffff" strokeWidth="24" d="M 52 154 L 82 184" />
          </g>
        </svg>
      );

    case 'symbol-small':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 256 256"
          role="img"
          aria-label={title}
          className={resolvedClass}
          {...props}
        >
          <title>{title}</title>
          <g fill="none" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#2563eb" d="M 104 46 L 170 112" />
            <path stroke="#0a0a0a" d="M 50 96 L 126 172 A 26 26 0 0 0 144 180 L 206 180" />
            <path stroke="#0a0a0a" d="M 50 156 L 80 186" />
          </g>
        </svg>
      );

    case 'horizontal-color':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 780 256"
          role="img"
          aria-label={title}
          className={resolvedClass}
          {...props}
        >
          <title>{title}</title>
          <g transform="translate(30, 28) scale(0.78125)">
            <g fill="none" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
              <path stroke="#2563eb" d="M 102 48 L 168 114" />
              <path stroke="#0a0a0a" d="M 52 98 L 126 172 A 26 26 0 0 0 144 180 L 204 180" />
              <path stroke="#0a0a0a" d="M 52 154 L 82 184" />
            </g>
          </g>
          <path fill="#0a0a0a" d="M 280 84 L 328 84 C 348 84 362 96 362 114 C 362 128 352 139 338 142 L 366 186 L 344 186 L 319 146 L 298 146 L 298 186 L 280 186 Z M 298 100 L 298 131 L 325 131 C 336 131 343 124 343 115 C 343 107 336 100 325 100 Z" />
          <path fill="#0a0a0a" d="M 380 72 L 398 72 L 398 120 C 403 113 412 108 422 108 C 438 108 447 118 447 134 L 447 186 L 429 186 L 429 137 C 429 127 423 122 414 122 C 405 122 398 129 398 139 L 398 186 L 380 186 Z" />
          <path fill="#0a0a0a" d="M 464 148 C 464 125 480 108 503 108 C 525 108 539 124 539 148 L 482 148 C 483 162 492 172 506 172 C 516 172 524 167 528 158 L 544 163 C 538 178 523 188 505 188 C 481 188 464 171 464 148 Z M 522 135 C 521 124 513 118 503 118 C 492 118 484 124 482 135 Z" />
          <path fill="#0a0a0a" d="M 554 148 C 554 125 572 108 595 108 C 618 108 636 125 636 148 C 636 171 618 188 595 188 C 572 188 554 171 554 148 Z M 617 148 C 617 133 607 122 595 122 C 583 122 573 133 573 148 C 573 163 583 174 595 174 C 607 174 617 163 617 148 Z" />
          <path fill="#0a0a0a" d="M 648 110 L 666 110 L 678 160 L 691 110 L 707 110 L 720 160 L 732 110 L 750 110 L 730 186 L 712 186 L 699 135 L 686 186 L 668 186 Z" />
        </svg>
      );

    case 'horizontal-dark':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 780 256"
          role="img"
          aria-label={title}
          className={resolvedClass}
          {...props}
        >
          <title>{title}</title>
          <g transform="translate(30, 28) scale(0.78125)">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path stroke="#3b82f6" strokeWidth="24" d="M 102 48 L 168 114" />
              <path stroke="#ffffff" strokeWidth="24" d="M 52 98 L 126 172 A 26 26 0 0 0 144 180 L 204 180" />
              <path stroke="#ffffff" strokeWidth="24" d="M 52 154 L 82 184" />
            </g>
          </g>
          <path fill="#ffffff" d="M 280 84 L 328 84 C 348 84 362 96 362 114 C 362 128 352 139 338 142 L 366 186 L 344 186 L 319 146 L 298 146 L 298 186 L 280 186 Z M 298 100 L 298 131 L 325 131 C 336 131 343 124 343 115 C 343 107 336 100 325 100 Z" />
          <path fill="#ffffff" d="M 380 72 L 398 72 L 398 120 C 403 113 412 108 422 108 C 438 108 447 118 447 134 L 447 186 L 429 186 L 429 137 C 429 127 423 122 414 122 C 405 122 398 129 398 139 L 398 186 L 380 186 Z" />
          <path fill="#ffffff" d="M 464 148 C 464 125 480 108 503 108 C 525 108 539 124 539 148 L 482 148 C 483 162 492 172 506 172 C 516 172 524 167 528 158 L 544 163 C 538 178 523 188 505 188 C 481 188 464 171 464 148 Z M 522 135 C 521 124 513 118 503 118 C 492 118 484 124 482 135 Z" />
          <path fill="#ffffff" d="M 554 148 C 554 125 572 108 595 108 C 618 108 636 125 636 148 C 636 171 618 188 595 188 C 572 188 554 171 554 148 Z M 617 148 C 617 133 607 122 595 122 C 583 122 573 133 573 148 C 573 163 583 174 595 174 C 607 174 617 163 617 148 Z" />
          <path fill="#ffffff" d="M 648 110 L 666 110 L 678 160 L 691 110 L 707 110 L 720 160 L 732 110 L 750 110 L 730 186 L 712 186 L 699 135 L 686 186 L 668 186 Z" />
        </svg>
      );
  }
};
