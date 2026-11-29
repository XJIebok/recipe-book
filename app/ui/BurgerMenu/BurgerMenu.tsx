
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { useAuth } from "../../providers/AuthProvider";
import styles from "./BurgerMenu.module.css";

// Основные маршруты приложения.
const links = [
  { href: "/start", label: "Главная" },
  { href: "/recipes", label: "Рецепты" },
  { href: "/gallery", label: "Галерея" },
  { href: "/about", label: "О проекте" },
  { href: "/account", label: "Личный кабинет" },
];

// Проверка активного маршрута.
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function BurgerMenu() {
  const pathname = usePathname();
  const { user, status, pending, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");

  const [isOpen, setIsOpen] = useState(false);
  const [showHeader, setShowHeader] = useState(true);
  const [pastScrollThreshold, setPastScrollThreshold] = useState(false);

  const panelId = useId();
  const titleId = useId();

  // Ссылки на элементы, участвующие в управлении фокусом.
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
  }, []);
 
  // Показываем шапку при движении вверх, скрываем при движении вниз.
  useEffect(() => {
    let lastDirectionY = window.scrollY;

    function handleScroll() {
      const y = Math.max(0, window.scrollY);
      setPastScrollThreshold(y > 400);

      // Рядом с началом страницы шапка всегда видима.
      if (y <= 120) {
        setShowHeader(true);
        lastDirectionY = y;
        return;
      }

      const delta = y - lastDirectionY;
      if (Math.abs(delta) >= 8) {
        setShowHeader(delta < 0);
        lastDirectionY = y;
      }
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  function scrollToTop() {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }


  useEffect(() => {
    if (!isOpen) {
      return;
    }

    // Запоминаем кнопку, открывшую меню.
    const triggerButton = triggerRef.current;

    // Запоминаем прежний режим прокрутки.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // При открытии фокус переходит на кнопку закрытия.
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }

      // Получаем доступные для клавиатуры элементы меню.
      const focusableElements = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), ' +
          'input:not([disabled]), select:not([disabled]), ' +
          'textarea:not([disabled]), ' +
          '[tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];

      if (!first || !last) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }

      const activeElement = document.activeElement;
      const focusOutside = !panelRef.current.contains(activeElement);

      // Зацикливаем фокус внутри открытой панели.
      if (
        event.shiftKey &&
        (activeElement === first || focusOutside)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (activeElement === last || focusOutside)
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    // Восстанавливаем страницу при закрытии меню.
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      triggerButton?.focus();
    };
  }, [isOpen, closeMenu]);

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      closeMenu();
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Не удалось выйти.");
    }
  }

  return (
    <>
    <header
      className={`${styles.header} ${!showHeader && !isOpen ? styles.headerHidden : ""}`}
    >
      <Link className={styles.brand} href="/start">
        Электронная книга рецептов
      </Link>

      <div className={styles.headerActions}>
        <Link className={styles.createLink} href={status === "guest" ? "/auth/login" : "/recipes/new"} aria-label="Создать рецепт" title="Создать рецепт">
          <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20H4V4h12M14 6l4 4M10 14l-1 5 5-1 8-8-4-4Z"/></svg>
          <span>Создать</span>
        </Link>
        <button
        ref={triggerRef}
        className={styles.menuButton}
        type="button"
        aria-label={isOpen ? "Закрыть меню" : "Открыть меню"}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span aria-hidden="true">☰</span>
        <span>Меню</span>
      </button>
      </div>

      {/* Фон и панель меню. */}
      <div
        id={panelId}
        className={styles.overlay}
        hidden={!isOpen}
        onClick={(event) => {
          // Нажатие внутри панели не должно закрывать её.
          if (event.target === event.currentTarget) {
            closeMenu();
          }
        }}
      >
        <div
          ref={panelRef}
          className={styles.panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
        >
          <div className={styles.panelHeader}>
            <h2 id={titleId}>Навигация</h2>

            <button
              ref={closeButtonRef}
              className={styles.closeButton}
              type="button"
              aria-label="Закрыть меню"
              onClick={closeMenu}
            >
              ×
            </button>
          </div>

          <nav
            className={styles.navigation}
            aria-label="Основная навигация"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                className={styles.navLink}
                href={link.href}
                aria-current={
                  isActive(pathname, link.href)
                    ? "page"
                    : undefined
                }
                onClick={closeMenu}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className={styles.accountArea}>
            {status === "loading" ? (
              <p role="status" className={styles.userInfo}>Проверяем сессию…</p>
            ) : user ? (
              <>
                <p className={styles.userInfo}>
                  Вы вошли как
                  <strong>{user.name}</strong>
                </p>

                <button
                  className={styles.logoutButton}
                  type="button"
                  onClick={handleLogout}
                  disabled={pending}
                >
                  {pending ? "Выход…" : "Выйти"}
                </button>
                {logoutError ? <p role="alert">{logoutError}</p> : null}
              </>
            ) : (
              <Link
                className={styles.loginLink}
                href="/auth/login"
                aria-current={
                  pathname.startsWith("/auth/")
                    ? "page"
                    : undefined
                }
                onClick={closeMenu}
              >
                Войти
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
    {pastScrollThreshold && showHeader && !isOpen ? (
      <button
        type="button"
        className={styles.backToTop}
        aria-label="Вернуться к началу страницы"
        title="Наверх"
        onClick={scrollToTop}
      >
        <span aria-hidden="true">↑</span>
      </button>
    ) : null}
    </>
  );
}
