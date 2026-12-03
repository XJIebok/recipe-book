"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    useState,
    type FormEvent,
} from "react";
import {
    validateEmail,
    validateLoginPassword,
} from "../../validation/auth";
import { useAuth } from "../../providers/AuthProvider";
import styles from "../Auth.module.css";

export default function LoginPage() {
    const router = useRouter();
    const { login, pending, status } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [emailError, setEmailError] = useState("");
    const [passwordError, setPasswordError] = useState("");

    const [serverError, setServerError] = useState("");

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending || status === "loading") return;
        setServerError("");

        const newEmailError = validateEmail(email);
        const newPasswordError = validateLoginPassword(password);

        setEmailError(newEmailError ?? "");
        setPasswordError(newPasswordError ?? "");

        if (newEmailError || newPasswordError) {
            return;
        }

        try {
            await login(email.trim(), password);
            setPassword("");
            router.push("/gallery");
        } catch (error) {
            setServerError(error instanceof Error ? error.message : "Не удалось выполнить запрос.");
        }
    }

    return (
        <main className={styles.formPage}>
        <h1>Вход</h1>

        <form 
            className={styles.form}
            onSubmit={handleSubmit}
            aria-busy={pending}
            noValidate
        >
            <label htmlFor="email">Email</label>

            <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => {
                    const newEmail = event.target.value;

                    setEmail(newEmail);

                    if (emailError) {
                    setEmailError(validateEmail(newEmail) ?? "");
                    }
                }}
                onBlur={() => {
                    setEmailError(validateEmail(email) ?? "");
                }}
                autoComplete="email"
                required
            />

            {emailError ? (
                <p className={styles.error}>{emailError}</p>
            ) : null}

            <label htmlFor="password">Пароль</label>

            <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => {
                    const newPassword = event.target.value;

                    setPassword(newPassword);

                    if (passwordError) {
                    setPasswordError(validateLoginPassword(newPassword) ?? "");
                    }
                }}
                onBlur={() => {
                    setPasswordError(validateLoginPassword(password) ?? "");
                }}
                autoComplete="current-password"
                required
            />

            {passwordError ? (
                <p className={styles.error}>{passwordError}</p>
            ) : null}

            {serverError ? <p role="alert" className={styles.error}>{serverError}</p> : null}
            <button type="submit" disabled={pending || status === "loading"}>
                {pending ? "Выполняется вход…" : "Войти"}
            </button>
        </form>

        <p>
            Нет учётной записи?{" "}
            <Link
                className={styles.authLink}
                href="/auth/register"
            >
                Зарегистрироваться
            </Link>
        </p>
        </main>
    );
}
