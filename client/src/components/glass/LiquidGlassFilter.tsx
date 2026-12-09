import { useEffect, useState } from 'react';

let cachedSupport: boolean | null = null;

/**
 * Feature-detects Chromium-style SVG url(#id) backdrop-filter refraction.
 * Falls back cleanly to standard blur + saturate on Safari/Firefox.
 */
export function useSupportsSvgBackdropFilter(): boolean {
  const [supported, setSupported] = useState<boolean>(cachedSupport ?? false);

  useEffect(() => {
    if (cachedSupport !== null) {
      setSupported(cachedSupport);
      return;
    }
    if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) {
      cachedSupport = false;
      setSupported(false);
      return;
    }

    const ua = navigator.userAgent;
    const isChromium =
      /Chrome|Chromium|Edg\//.test(ua) && !/Firefox|FxiOS/.test(ua) && !/OPR\//.test(ua);
    const cssSupports = CSS.supports('backdrop-filter', 'url(#liquid-glass-refract) blur(12px)');
    cachedSupport = isChromium && cssSupports;
    setSupported(cachedSupport);
  }, []);

  return supported;
}

/**
 * Hidden SVG filter providing subtle optical lens refraction along glass surfaces.
 */
export function LiquidGlassFilter() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
      width="0"
      height="0"
    >
      <defs>
        <filter
          id="liquid-glass-refract"
          x="-5%"
          y="-5%"
          width="110%"
          height="110%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.012"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2" result="softNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softNoise"
            scale="5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Fixed ambient light-only backdrop with 4 large low-opacity color blobs
 * and a faint dotted grid texture so glass surfaces have subtle depth to bend.
 */
export function GlassBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
    >
      <div className="ambient-dot-grid absolute inset-0 opacity-90" />

      {/* Muted indigo #6366F1 at 12% */}
      <div
        className="absolute -left-32 -top-28 h-[540px] w-[540px] rounded-full blur-[110px]"
        style={{ background: 'var(--blob-indigo)' }}
      />

      {/* Soft sky #9CC4E8 at 14% */}
      <div
        className="absolute -right-24 top-12 h-[520px] w-[520px] rounded-full blur-[115px]"
        style={{ background: 'var(--blob-sky)' }}
      />

      {/* Sage #86B8A5 at 14% */}
      <div
        className="absolute bottom-[-140px] left-[22%] h-[500px] w-[560px] rounded-full blur-[120px]"
        style={{ background: 'var(--blob-sage)' }}
      />

      {/* Sand #E8D8BE at 18% */}
      <div
        className="absolute bottom-[-80px] right-[8%] h-[480px] w-[520px] rounded-full blur-[115px]"
        style={{ background: 'var(--blob-sand)' }}
      />
    </div>
  );
}
