"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { formatTokens } from "@/lib/words";

type HeaderNavProps = {
  user: {
    email: string;
    tokens: number;
  } | null;
  counts: {
    all: number;
    photo: number;
    photoshoot: number;
    self: number;
    couple: number;
    family: number;
    trends: number;
    male: number;
    female: number;
  };
};

const PETAL_ANGLES = [0, 60, 120, 180, 240, 300] as const;

function LoginIcon() {
  return (
    <svg className="login-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m10 17 5-5-5-5" />
      <path d="M15 12H3" />
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    </svg>
  );
}

export function BrandMark() {
  return (
    <svg className="site-logo-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#2B2220" />
      <g transform="translate(32 32) scale(1.28)">
        {PETAL_ANGLES.map((angle, i) => (
          <path
            key={angle}
            d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z"
            transform={`rotate(${angle})`}
            fill={i % 3 === 0 ? "#C2562E" : i % 3 === 1 ? "#FFFBF8" : "#6B7F6D"}
          />
        ))}
        <circle r="4.5" fill="#E07B54" />
      </g>
    </svg>
  );
}

export function BrandWordmark() {
  return (
    <span className="site-logo-text">
      <span className="site-logo-primary">Мой</span>
      <span className="site-logo-accent">Кадр</span>
    </span>
  );
}

export function HeaderNav({ user, counts }: HeaderNavProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    }
    function onPointerDown(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  function closeAll() {
    setDropdownOpen(false);
    setMobileOpen(false);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  return (
    <header ref={headerRef} className={`site-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="container">
        <div className="site-header-row">
          <Link className="site-logo" href="/" onClick={closeAll}>
            <BrandMark />
            <BrandWordmark />
          </Link>

          <nav className="site-nav" aria-label="Основная навигация">
            <button
              type="button"
              className="site-nav-link"
              aria-expanded={dropdownOpen}
              aria-controls="catalog-dropdown"
              onClick={() => {
                setDropdownOpen((prev) => !prev);
                setMobileOpen(false);
              }}
            >
              <span>Образы</span>
              <svg className="site-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <Link className="site-nav-link" href="/templates?kind=photoshoot" onClick={closeAll}>
              Фотосессии
            </Link>
            <Link className="site-nav-link" href="/#how-it-works" onClick={closeAll}>
              Как работает
            </Link>
            <Link className="site-nav-link" href="/#tariffs" onClick={closeAll}>
              Тарифы
            </Link>
            <Link className="site-nav-link" href="/gallery" onClick={closeAll}>
              Галерея
            </Link>
            <Link className="site-nav-link" href="/#faq" onClick={closeAll}>
              FAQ
            </Link>
          </nav>

          <div className="site-header-actions">
            {user ? (
              <>
                <Link className="balance-pill hide-xs" href="/pricing" title={user.email} onClick={closeAll}>
                  <span className="balance-pill-dot" aria-hidden="true" />
                  <span>{formatTokens(user.tokens)}</span>
                </Link>
                <button type="button" className="btn btn-ghost btn-rose-sm hide-xs" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <Link className="site-nav-link hide-xs" href="/login" onClick={closeAll}>
                <LoginIcon />
                Вход
              </Link>
            )}

            <Link className="btn btn-rose btn-rose-sm" href="/templates?kind=photo" onClick={closeAll}>
              Создать фото
            </Link>

            <button
              type="button"
              className="site-menu-btn"
              aria-label="Меню"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => {
                setMobileOpen((prev) => !prev);
                setDropdownOpen(false);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {mobileOpen ? (
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                )}
              </svg>
              <span>Меню</span>
            </button>
          </div>
        </div>
      </div>

      {dropdownOpen ? (
        <div id="catalog-dropdown" className="header-dropdown">
          <div className="container header-dropdown-inner">
            <div>
              <p className="dropdown-col-title">По сценарию</p>
              <div className="dropdown-links">
                <Link className="dropdown-link" href="/templates?trend=1" onClick={closeAll}>
                  <span>Тренды</span>
                  <small>{counts.trends}</small>
                </Link>
                <Link className="dropdown-link" href="/templates" onClick={closeAll}>
                  <span>Все образы</span>
                  <small>{counts.all}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?audience=self" onClick={closeAll}>
                  <span>Для себя</span>
                  <small>{counts.self}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?audience=couple" onClick={closeAll}>
                  <span>Парные</span>
                  <small>{counts.couple}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?audience=family" onClick={closeAll}>
                  <span>Семейные</span>
                  <small>{counts.family}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?gender=male" onClick={closeAll}>
                  <span>Мужские</span>
                  <small>{counts.male}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?gender=female" onClick={closeAll}>
                  <span>Женские</span>
                  <small>{counts.female}</small>
                </Link>
              </div>
            </div>

            <div>
              <p className="dropdown-col-title">По формату</p>
              <div className="dropdown-links">
                <Link className="dropdown-link" href="/templates?kind=photo" onClick={closeAll}>
                  <span>Одно фото · 10 токенов</span>
                  <small>{counts.photo}</small>
                </Link>
                <Link className="dropdown-link" href="/templates?kind=photoshoot" onClick={closeAll}>
                  <span>Фотосессия от 3 фото · от 30 токенов</span>
                  <small>{counts.photoshoot}</small>
                </Link>
                <Link className="dropdown-link" href="/privacy" onClick={closeAll}>
                  <span>Фото и данные</span>
                  <small>Правила</small>
                </Link>
              </div>
            </div>

            <div className="dropdown-promo">
              <div>
                <strong>Первое фото — бесплатно</strong>
                <p>
                  Соберите пробный кадр без регистрации, сделайте до двух вариантов и заберите его без знака после входа.
                </p>
              </div>
              <Link className="btn btn-rose btn-rose-sm" href="/templates/svet-u-okna" onClick={closeAll}>
                Попробовать «Свет у окна»
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {mobileOpen ? (
        <div id="mobile-nav-drawer" className="mobile-drawer">
          <div className="container">
            <div className="mobile-drawer-list">
              <Link className="mobile-drawer-link" href="/templates?trend=1" onClick={closeAll}>
                <span>Тренды</span>
                <small className="muted">{counts.trends}</small>
              </Link>
              <Link className="mobile-drawer-link" href="/templates" onClick={closeAll}>
                <span>Все образы</span>
                <small className="muted">{counts.all}</small>
              </Link>
              <Link className="mobile-drawer-link" href="/templates?kind=photo" onClick={closeAll}>
                <span>Одно фото</span>
                <small className="muted">{counts.photo}</small>
              </Link>
              <Link className="mobile-drawer-link" href="/templates?kind=photoshoot" onClick={closeAll}>
                <span>Фотосессии (от 3 фото)</span>
                <small className="muted">{counts.photoshoot}</small>
              </Link>
              <Link className="mobile-drawer-link" href="/gallery" onClick={closeAll}>
                <span>Галерея</span>
              </Link>
              <Link className="mobile-drawer-link" href="/#tariffs" onClick={closeAll}>
                <span>Тарифы и токены</span>
              </Link>
              <Link className="mobile-drawer-link" href="/privacy" onClick={closeAll}>
                <span>Фото и данные</span>
              </Link>
            </div>
            <div className="mobile-drawer-footer">
              {user ? (
                <>
                  <span className="balance-pill">
                    <span className="balance-pill-dot" aria-hidden="true" />
                    <span>{formatTokens(user.tokens)}</span>
                  </span>
                  <button type="button" className="btn btn-outline btn-rose-sm" onClick={handleLogout}>
                    Выйти ({user.email})
                  </button>
                </>
              ) : (
                <Link className="btn btn-outline btn-rose-sm" href="/login" onClick={closeAll}>
                  <LoginIcon />
                  Вход
                </Link>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
