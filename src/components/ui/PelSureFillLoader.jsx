import React from "react";

const assetPathPrefix = "/assets";
const pelsureIcon = "/favicon.svg";

const loaderStyles = `
  @property --water-y {
    syntax: "<length>";
    inherits: true;
    initial-value: 35.1px;
  }

  @property --wave-x {
    syntax: "<length>";
    inherits: true;
    initial-value: 0px;
  }

  .pelsure-loader {
    position: relative;
    display: grid;
    width: 7.5rem;
    height: 7.5rem;
    place-items: center;
    isolation: isolate;
  }

  .pelsure-loader__icon {
    position: relative;
    display: grid;
    width: 27.4px;
    height: 35.1px;
    place-items: center;
    transform: scale(3);
  }

  .pelsure-loader__icon img {
    display: block;
    max-width: none;
    width: 27.4px;
    height: 35.1px;
    user-select: none;
    pointer-events: none;
  }

  .pelsure-loader__base {
    opacity: 0.12;
    filter: saturate(0.12);
  }

  .pelsure-loader__fill {
    position: absolute;
    top: -3px;
    left: -3px;
    width: 33.4px;
    height: 41.1px;
    clip-path: path(
      "M 0 3 C 2.8 2 5.6 2 8.35 3 C 11.1 4 13.9 4 16.7 3 C 19.5 2 22.3 2 25.05 3 C 27.8 4 30.6 4 33.4 3 L 33.4 41.1 L 0 41.1 Z"
    );
    animation:
      pelsure-water-rise 1.92s linear infinite,
      pelsure-wave-sway 0.55s ease-in-out infinite alternate;
    transform: translate(var(--wave-x), var(--water-y));
    will-change: transform, opacity;
  }

  .pelsure-loader__fill img {
    position: absolute;
    top: 3px;
    left: 3px;
    transform: translate(
      calc(-1 * var(--wave-x)),
      calc(-1 * var(--water-y))
    );
    will-change: transform;
  }

  @keyframes pelsure-water-rise {
    0% {
      --water-y: 35.1px;
      opacity: 0;
    }

    5% {
      --water-y: 34.5px;
      opacity: 1;
    }

    20% {
      --water-y: 28px;
    }

    36% {
      --water-y: 20px;
    }

    52% {
      --water-y: 12px;
    }

    68% {
      --water-y: 4px;
    }

    78% {
      --water-y: -3px;
      opacity: 1;
    }

    88% {
      --water-y: -3px;
      opacity: 1;
    }

    98%,
    100% {
      --water-y: -3px;
      opacity: 0;
    }
  }

  @keyframes pelsure-wave-sway {
    from {
      --wave-x: -1.75px;
    }

    to {
      --wave-x: 1.75px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pelsure-loader__fill {
      --water-y: 0px;
      --wave-x: 0px;
      animation: none;
      opacity: 1;
      clip-path: none;
    }

    .pelsure-loader__base {
      opacity: 0;
    }
  }
`;

function ensureLoaderStyles() {
  if (typeof document !== "undefined" && !document.getElementById("pelsure-fill-loader-styles")) {
    const styleEl = document.createElement("style");
    styleEl.id = "pelsure-fill-loader-styles";
    styleEl.textContent = loaderStyles;
    document.head.appendChild(styleEl);
  }
}

if (typeof document !== "undefined") {
  ensureLoaderStyles();
}

export function PelsureLoader({ scale = 3, className = "" }) {
  return (
    <div
      className={`pelsure-loader ${className}`}
      role="status"
      aria-label="Loading"
    >
      <span
        className="pelsure-loader__icon"
        style={scale !== 3 ? { transform: `scale(${scale})` } : undefined}
        aria-hidden="true"
      >
        <img
          className="pelsure-loader__base"
          src={pelsureIcon}
          width="27.4"
          height="35.1"
          alt=""
        />
        <span className="pelsure-loader__fill">
          <img
            src={pelsureIcon}
            width="27.4"
            height="35.1"
            alt=""
          />
        </span>
      </span>
    </div>
  );
}

export default function PelSureFillLoader({ className = "", scale = 3 }) {
  React.useEffect(() => {
    ensureLoaderStyles();
  }, []);

  return (
    <div
      className={`relative flex min-h-screen w-screen flex-col items-center justify-center overflow-hidden bg-background select-none ${className}`}
    >
      <PelsureLoader scale={scale} />
    </div>
  );
}
