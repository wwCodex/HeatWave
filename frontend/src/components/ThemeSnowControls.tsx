interface ThemeSnowControlsProps {
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  compact?: boolean;
}

export function ThemeSnowControls({
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  compact = false,
}: ThemeSnowControlsProps) {
  return (
    <div className="flex items-center gap-gutter-xs shrink-0">
      <button
        id="theme-toggle-btn"
        type="button"
        onClick={onToggleTheme}
        aria-pressed={isDark}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface dark:bg-[#162936] border border-outline-variant dark:border-[#2A4354] text-the-gorge dark:text-[#EAF2F7] shadow-sm hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
      >
        <span
          className="material-symbols-outlined text-frost dark:text-[#6EA1C0] text-title-md"
          aria-hidden="true"
        >
          {isDark ? 'light_mode' : 'dark_mode'}
        </span>
      </button>

      <button
        id="snow-toggle-btn"
        type="button"
        onClick={onToggleSnow}
        aria-pressed={hideSnow}
        aria-label={hideSnow ? 'Show snowfall animation' : 'Hide snowfall animation'}
        className="inline-flex items-center gap-gutter-xs h-9 px-gutter-12 rounded-full bg-surface dark:bg-[#162936] border border-outline-variant dark:border-[#2A4354] text-the-gorge dark:text-[#EAF2F7] font-label text-label-md shadow-sm hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
      >
        <span
          className="material-symbols-outlined text-frost dark:text-[#6EA1C0] text-title-md"
          aria-hidden="true"
        >
          ac_unit
        </span>
        <span className={compact ? 'hidden sm:inline' : ''}>
          {hideSnow ? 'Show Snow' : 'Hide Snow'}
        </span>
      </button>
    </div>
  );
}
