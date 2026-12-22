/**
 * Google's standard-colour gradient "G" from its Sign in with Google assets; the light and dark files have the
 * same one. The assets are 40x40 buttons, so the viewBox crops to the 20x20 "G" in the middle.
 */
export function GoogleGLogo() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="10 10 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      <defs>
        <mask
          id="google-g-mask"
          style={{ maskType: "alpha" }}
          maskUnits="userSpaceOnUse"
          x="10"
          y="10"
          width="20"
          height="20"
        >
          <path
            d="M29.3987 18.1814H19.9849V22.0445H25.3598C25.1286 23.294 24.4294 24.3596 23.3676 25.0712C22.4746 25.6716 21.3266 26.0211 19.9849 26.0211C17.3864 26.0211 15.1823 24.2666 14.3947 21.9004C14.1952 21.2989 14.0853 20.6599 14.0853 19.9983C14.0853 19.3367 14.1952 18.6966 14.3947 18.0962C15.1823 15.7311 17.3864 13.9755 19.9849 13.9755C21.4524 13.9755 22.767 14.4816 23.8039 15.4713L26.6653 12.6057C24.936 10.9908 22.6786 10 19.9849 10C16.0832 10 12.705 12.2414 11.0618 15.5076C10.383 16.8592 10 18.3834 10 19.9994C10 21.6155 10.383 23.1396 11.0618 24.4913C12.705 27.7597 16.0832 30 19.9849 30C22.6797 30 24.9485 29.1137 26.6018 27.5861C28.4887 25.8452 29.5732 23.2702 29.5732 20.2275C29.5732 19.5182 29.5131 18.835 29.3987 18.1825V18.1814Z"
            fill="#E94FFF"
          />
        </mask>
        <filter
          id="google-g-blur"
          x="5.25922"
          y="4.90668"
          width="29.7381"
          height="29.772"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix" />
          <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
          <feGaussianBlur stdDeviation="1" result="effect1_foregroundBlur" />
        </filter>
      </defs>
      <g mask="url(#google-g-mask)">
        <g filter="url(#google-g-blur)">
          <g transform="matrix(0.00804129 -0.00805186 0.00804128 0.00805186 19.6819 19.7927)">
            <foreignObject x="-2105.64" y="-2105.64" width="4211.29" height="4211.29">
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  background:
                    "conic-gradient(from 90deg, rgba(255, 70, 65, 1) 0deg, rgba(255, 70, 65, 1) 4.14555deg, rgba(49, 134, 255, 1) 39.154deg, rgba(49, 134, 255, 1) 72.0044deg, rgba(0, 165, 183, 1) 96.7463deg, rgba(14, 188, 95, 1) 120.897deg, rgba(14, 188, 95, 1) 154.722deg, rgba(108, 196, 0, 1) 179.136deg, rgba(255, 204, 0, 1) 203.588deg, rgba(255, 211, 20, 1) 226.915deg, rgba(255, 204, 0, 1) 251.688deg, rgba(255, 106, 43, 1) 273.129deg, rgba(253, 70, 65, 1) 289.305deg, rgba(255, 70, 65, 1) 359.593deg, rgba(255, 70, 65, 1) 360deg)",
                }}
              />
            </foreignObject>
          </g>
        </g>
      </g>
    </svg>
  );
}
