"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function RetryResults() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button type="button" className="secondary-button" disabled={pending}
    onClick={() => startTransition(() => router.refresh())}>{pending ? "Загрузка…" : "Повторить попытку"}</button>;
}
