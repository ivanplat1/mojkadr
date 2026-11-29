export function StepUploadIllustration() {
  return (
    <svg viewBox="0 0 400 420" width="100%" height="100%" role="img" aria-label="Загрузка селфи с телефона или компьютера">
      <defs>
        <linearGradient id="st1-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbf7f2" />
          <stop offset="100%" stopColor="#efe4d7" />
        </linearGradient>
        <linearGradient id="st1-rose" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f43f5e" />
          <stop offset="100%" stopColor="#e11d48" />
        </linearGradient>
      </defs>
      <rect width="400" height="420" fill="url(#st1-bg)" />
      <rect x="44" y="42" width="312" height="336" rx="28" fill="#ffffff" stroke="#e3d5c5" strokeWidth="2" />
      <rect x="74" y="76" width="252" height="196" rx="20" fill="#f9f6f3" stroke="#d1baa0" strokeWidth="2" strokeDasharray="8 6" />
      <circle cx="200" cy="152" r="34" fill="#fff1f2" />
      <path d="M200 138v28m-12-16 12-12 12 12" fill="none" stroke="#e11d48" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <text x="200" y="218" textAnchor="middle" fill="#1c1917" fontSize="16" fontWeight="600" fontFamily="system-ui, sans-serif">
        Перетащите фото сюда
      </text>
      <text x="200" y="242" textAnchor="middle" fill="#78716c" fontSize="13" fontFamily="system-ui, sans-serif">
        JPG · PNG · WEBP · HEIC до 8 МБ
      </text>
      <rect x="74" y="294" width="76" height="58" rx="12" fill="#e8d5c4" />
      <circle cx="112" cy="316" r="10" fill="#a27054" fillOpacity="0.45" />
      <path d="M94 344c4-10 10-14 18-14s14 4 18 14" fill="#a27054" fillOpacity="0.45" />
      <rect x="164" y="302" width="162" height="14" rx="7" fill="#e3d5c5" />
      <rect x="164" y="326" width="112" height="14" rx="7" fill="url(#st1-rose)" fillOpacity="0.85" />
    </svg>
  );
}

export function StepChooseIllustration() {
  return (
    <svg viewBox="0 0 400 420" width="100%" height="100%" role="img" aria-label="Выбор готового образа или фотосессии">
      <defs>
        <linearGradient id="st2-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8f2ea" />
          <stop offset="100%" stopColor="#eadcc9" />
        </linearGradient>
        <linearGradient id="st2-c1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f2dec8" />
          <stop offset="100%" stopColor="#7a5340" />
        </linearGradient>
        <linearGradient id="st2-c2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#362747" />
          <stop offset="100%" stopColor="#181224" />
        </linearGradient>
        <linearGradient id="st2-c3" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f5d5dd" />
          <stop offset="100%" stopColor="#854557" />
        </linearGradient>
        <linearGradient id="st2-c4" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d7dfd4" />
          <stop offset="100%" stopColor="#355240" />
        </linearGradient>
      </defs>
      <rect width="400" height="420" fill="url(#st2-bg)" />
      <rect x="34" y="36" width="156" height="168" rx="18" fill="url(#st2-c1)" />
      <rect x="210" y="36" width="156" height="168" rx="18" fill="url(#st2-c2)" />
      <rect x="34" y="216" width="156" height="168" rx="18" fill="url(#st2-c3)" />
      <rect x="210" y="216" width="156" height="168" rx="18" fill="url(#st2-c4)" />

      <rect x="34" y="36" width="156" height="168" rx="18" fill="none" stroke="#e11d48" strokeWidth="4" />
      <circle cx="170" cy="58" r="14" fill="#e11d48" />
      <path d="M164 58l4 4 8-8" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <rect x="48" y="166" width="96" height="24" rx="12" fill="#1c1917" fillOpacity="0.55" />
      <text x="96" y="182" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">
        Свет у окна
      </text>
      <rect x="224" y="166" width="104" height="24" rx="12" fill="#1c1917" fillOpacity="0.55" />
      <text x="276" y="182" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">
        Вечер в городе
      </text>
      <rect x="48" y="346" width="110" height="24" rx="12" fill="#1c1917" fillOpacity="0.55" />
      <text x="103" y="362" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">
        Образ с цветами
      </text>
      <rect x="224" y="346" width="104" height="24" rx="12" fill="#1c1917" fillOpacity="0.55" />
      <text x="276" y="362" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">
        Семейный кадр
      </text>
    </svg>
  );
}

export function StepResultIllustration() {
  return (
    <svg viewBox="0 0 400 420" width="100%" height="100%" role="img" aria-label="Готовые кадры в галерее для скачивания">
      <defs>
        <linearGradient id="st3-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#faf5ef" />
          <stop offset="100%" stopColor="#ebe0d2" />
        </linearGradient>
        <linearGradient id="st3-main" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5e2334" />
          <stop offset="50%" stopColor="#943e52" />
          <stop offset="100%" stopColor="#2b1019" />
        </linearGradient>
      </defs>
      <rect width="400" height="420" fill="url(#st3-bg)" />
      <rect x="52" y="38" width="232" height="304" rx="22" fill="url(#st3-main)" />
      <circle cx="168" cy="146" r="38" fill="#fff" fillOpacity="0.2" />
      <path d="M108 292c12-56 34-80 60-80s48 24 60 80Z" fill="#fff" fillOpacity="0.22" />
      <rect x="70" y="56" width="108" height="28" rx="14" fill="#ffffff" fillOpacity="0.2" />
      <text x="124" y="74" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="600" fontFamily="system-ui, sans-serif">
        Без знака · HD
      </text>

      <rect x="242" y="138" width="124" height="162" rx="16" fill="#ffffff" stroke="#e3d5c5" strokeWidth="2" />
      <rect x="256" y="152" width="96" height="94" rx="10" fill="#c7e1ea" />
      <rect x="256" y="258" width="68" height="10" rx="5" fill="#1c1917" fillOpacity="0.8" />
      <rect x="256" y="276" width="92" height="8" rx="4" fill="#a27054" fillOpacity="0.45" />

      <rect x="64" y="356" width="272" height="40" rx="20" fill="#1c1917" />
      <text x="200" y="381" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="600" fontFamily="system-ui, sans-serif">
        Скачать в галерее · 6 кадров готовы
      </text>
    </svg>
  );
}
