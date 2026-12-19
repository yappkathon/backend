import { getImageProps } from "next/image";
import illustration from "../../public/intro/santa.png";
import styles from "./page.module.css";

// Reuse one optimized image for both layers of the 390 × 844 illustration.
const { props } = getImageProps({ src: illustration, alt: "", width: 780, height: 1688 });

export function SantaScene() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <svg viewBox="0 0 390 290" width="390" height="290">
        <defs>
          <image id="artwork" href={props.src} y="-310" width="390" height="844" />
          {/* Trace the original 4x silhouette so the tree and gifts stay still. */}
          <clipPath id="santa-cutout">
            <path
              transform="translate(0 -310) scale(.25)"
              d="M820 1677 A33 33 0 1 1 848 1713 Q886 1760 901 1800
                 Q944 1828 923 1876 Q960 1921 929 1968 Q947 1989 962 2015
                 C973 2010 989 2044 975 2053 C1021 2128 954 2156 933 2113
                 Q921 2127 913 2111 L914 2082 L902 2077 L905 2102
                 Q929 2139 886 2153 L878 2192 Q922 2206 897 2246
                 Q882 2254 802 2246 Q790 2246 791 2231 L790 2197 L760 2197
                 L760 2231 Q760 2247 746 2247 Q665 2254 654 2245
                 Q629 2208 673 2192 L665 2154 Q623 2140 644 2101 L648 2077
                 L637 2081 Q643 2130 616 2112 C596 2156 528 2127 574 2053
                 C560 2041 579 2010 588 2014 Q602 1989 620 1968
                 Q589 1918 627 1873 Q605 1830 653 1798 Q705 1670 820 1677Z"
            />
          </clipPath>
          <linearGradient id="hillside" gradientUnits="userSpaceOnUse" x2="0" y1="120" y2="257">
            <stop stopColor="#341215" />
            <stop offset=".32" stopColor="#48161a" />
            <stop offset=".8" stopColor="#a63732" />
            <stop offset=".95" stopColor="#ef765b" />
            <stop offset=".98" stopColor="#e36751" />
            <stop offset="1" stopColor="#d95e49" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="shadow">
            <stop stopColor="#551116" />
            <stop offset=".8" stopColor="#80211f" />
            <stop offset="1" stopColor="#85211f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className={styles.landscape}>
          <use href="#artwork" />
          {/* Continue the hillside and ground behind the moving figure. */}
          <path fill="#ac3836" d="M204 103L210 99L222 104V118H204Z" />
          <path fill="#501a1c" d="M161 136L183 112L200 102L213 115L222 105L229 130Z" />
          <path
            fill="url(#hillside)"
            d="M150 132L161 135Q199 121 235 120L242 169H236V246
               Q237 257 223 257H165Q149 257 149 245V215H147V169H150Z"
          />
          <ellipse cx="194" cy="251.5" rx="40" ry="5" fill="url(#shadow)" />
          <path fill="#742327" d="M139 191H148V215H139Z M234 181L248 196V214H234Z" />
          <path fill="#621b20" d="M138 215H149V225H138Z M235 213H247V225H235Z" />
        </g>
        <g className={styles.arrival}>
          <g className={styles.laugh}>
            <use href="#artwork" clipPath="url(#santa-cutout)" />
            <g className={styles.eyes} transform="translate(142 101)" strokeLinecap="round">
              <path d="M33 54.5a6 6 0 0 1 12 0Z M58 54.5a6 6 0 0 1 12 0Z" fill="#ffd2b6" />
              <path d="M33 54.5h12 M58 54.5h12" stroke="#3a1a14" strokeWidth="1.6" />
              <path d="M32 47l14 3 M57 48q7-6 14-3" stroke="#f4ece8" strokeWidth="3.2" fill="none" />
            </g>
          </g>
        </g>
      </svg>
      <span className={styles.bubble}>ㅋㅋ 속았지?</span>
    </div>
  );
}
