"use client";

import Link from "next/link";
import { useState } from "react";

import { useAuth } from "../providers/AuthProvider";
import FavoritesSection from "./_components/FavoritesSection";

export default function AccountPage() {
  const { user, status, pending, error, refresh, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Не удалось выйти.");
    }
  }

  if (status === "loading") {
    return <main><h1>Личный кабинет</h1><p role="status">Проверяем сессию…</p></main>;
  }

  if (!user) {
    return (
      <main>
        <p className="eyebrow">Пользователь</p>

        <h1>Личный кабинет</h1>

        <p>
          Вы не вошли в учётную запись.
        </p>

        {error ? (
          <div>
            <p role="alert">{error}</p>
            <button type="button" className="secondary-button" onClick={() => void refresh()}>Повторить проверку</button>
          </div>
        ) : null}
        <Link className="main-link" href="/auth/login">
          Перейти ко входу
        </Link>
      </main>
    );
  }

  return (
    <main>
      <p className="eyebrow">Пользователь</p>

      <h1>Личный кабинет</h1>

      <dl className="profile-list">
        <dt>Имя</dt>
        <dd>{user.name}</dd>

        <dt>Email</dt>
        <dd>{user.email}</dd>
      </dl>

      <button
        className="secondary-button"
        type="button"
        onClick={handleLogout}
        disabled={pending}
      >
        {pending ? "Выход…" : "Выйти"}
      </button>
      {logoutError ? <p role="alert">{logoutError}</p> : null}

      <p><Link className="main-link" href="/recipes/new">Создать рецепт / черновики</Link></p>
      <FavoritesSection key={user.id} />
    </main>
  );
}
