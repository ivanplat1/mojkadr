"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  defaultUserSortDir,
  filterModeratorUsers,
  formatPaidAt,
  formatPayment,
  formatRegisteredAt,
  formatSpendTokens,
  purchaseStatus,
  sortModeratorUsers,
  type ModeratorUserRow,
  type ModeratorUserSort,
  type ModeratorUserSortDir,
} from "@/lib/moderator-users";
import { formatTokens } from "@/lib/words";

type PendingAction = "block" | "unblock" | "delete";

function SortDirIcon({ direction }: { direction: ModeratorUserSortDir }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
      {direction === "asc" ? (
        <path d="M10 4v12M6.5 7.5 10 4l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M10 16V4M6.5 12.5 10 16l3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function actionCopy(action: PendingAction, email: string): { title: string; body: string; confirm: string } {
  if (action === "block") {
    return {
      title: "Заблокировать пользователя?",
      body: `${email} не сможет войти и пользоваться платными действиями, пока аккаунт не разблокируют.`,
      confirm: "Да, заблокировать",
    };
  }
  if (action === "unblock") {
    return {
      title: "Разблокировать пользователя?",
      body: `${email} снова сможет войти и пользоваться сервисом.`,
      confirm: "Да, разблокировать",
    };
  }
  return {
    title: "Удалить пользователя?",
    body: `Аккаунт ${email} будет удалён. Эта почта сможет зарегистрироваться снова. Отменить удаление будет нельзя.`,
    confirm: "Да, удалить",
  };
}

function UserCard({
  user,
  ownAccount,
  onChanged,
}: {
  user: ModeratorUserRow;
  ownAccount: boolean;
  onChanged: (next: ModeratorUserRow | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paymentsLabel =
    user.payments.length === 0 ? "Нет оплат" : user.payments.map((payment) => formatPayment(payment)).join(", ");
  const confirm = pending ? actionCopy(pending, user.email) : null;

  async function run(action: PendingAction) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/moderator/users/${encodeURIComponent(user.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, confirm: true }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string; blocked?: boolean } | null;
      if (!response.ok) {
        setError(payload?.message || "Не получилось выполнить действие.");
        return;
      }
      setPending(null);
      if (action === "delete") {
        onChanged(null);
        return;
      }
      onChanged({ ...user, blocked: payload?.blocked === true });
    } catch {
      setError("Не получилось выполнить действие.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`mod-user${open ? " is-open" : ""}${user.blocked ? " is-blocked" : ""}`}>
      <div className="mod-user-top">
        <div className="mod-user-main">
          <p className="mod-user-email">{user.email}</p>
          <p className="mod-user-meta">Регистрация: {formatRegisteredAt(user.createdAt)}</p>
          {user.blocked ? <p className="mod-user-flag">Заблокирован</p> : null}
        </div>
        <dl className="mod-user-stats">
          <div>
            <dt>Генерации</dt>
            <dd>{user.generations}</dd>
          </div>
          <div>
            <dt>Потрачено</dt>
            <dd>{formatTokens(user.spent)}</dd>
          </div>
          <div>
            <dt>Оплаты</dt>
            <dd>{paymentsLabel}</dd>
          </div>
        </dl>
        <button
          type="button"
          className="mod-user-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Свернуть" : "Подробнее"}
        </button>
      </div>

      {ownAccount ? (
        <p className="mod-user-own">Это ваш аккаунт. Заблокировать или удалить его здесь нельзя.</p>
      ) : (
        <div className="mod-user-actions">
          {user.blocked ? (
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setPending("unblock")}>
              Разблокировать
            </button>
          ) : (
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setPending("block")}>
              Заблокировать
            </button>
          )}
          <button type="button" className="btn btn-dark" disabled={busy} onClick={() => setPending("delete")}>
            Удалить
          </button>
        </div>
      )}

      {confirm ? (
        <div className="mod-confirm" role="group" aria-label={confirm.title}>
          <p className="mod-user-confirm-title">{confirm.title}</p>
          <p className="mod-note">{confirm.body}</p>
          {error ? (
            <div className="alert alert-error">
              <p>{error}</p>
            </div>
          ) : null}
          <div className="mod-user-actions">
            <button type="button" className="btn btn-rose" disabled={busy} onClick={() => pending && run(pending)}>
              {busy ? "Сохраняем…" : confirm.confirm}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                setPending(null);
                setError(null);
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      ) : error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}

      {open ? (
        <div className="mod-user-detail">
          <p className="mod-user-balance">На балансе {formatTokens(user.tokens)}</p>

          <section>
            <h2>Оплаты</h2>
            {user.payments.length === 0 ? (
              <p className="muted">Оплат пока нет.</p>
            ) : (
              <ul className="mod-user-lines">
                {user.payments.map((payment) => (
                  <li key={payment.id}>
                    <span>{formatPayment(payment)}</span>
                    <span>
                      {payment.tokens === null ? "токены неизвестны" : formatTokens(payment.tokens)}
                      {" · "}
                      {formatPaidAt(payment.paidAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>Покупки</h2>
            {user.purchases.length === 0 ? (
              <p className="muted">Покупок пока нет.</p>
            ) : (
              <ul className="mod-user-lines">
                {user.purchases.map((purchase) => (
                  <li key={purchase.id}>
                    <span>
                      {purchase.title} · {purchase.kind}
                      {purchase.kind === "Фотосессия" ? ` · ${purchase.frames} кадр.` : ""}
                    </span>
                    <span>
                      {purchase.tokensCharged > 0 ? formatTokens(purchase.tokensCharged) : "без списания"}
                      {" · "}
                      {purchaseStatus(purchase.status)}
                      {" · "}
                      {formatRegisteredAt(purchase.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>История расходов</h2>
            {user.spendHistory.length === 0 ? (
              <p className="muted">Движений по токенам пока нет.</p>
            ) : (
              <ul className="mod-user-lines">
                {user.spendHistory.map((entry) => (
                  <li key={entry.id}>
                    <span>{entry.title}</span>
                    <span>
                      {formatSpendTokens(entry.tokens)}
                      {" · "}
                      {formatPaidAt(entry.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </li>
  );
}

export function ModeratorUsers({
  users,
  currentUserId,
}: {
  users: ModeratorUserRow[];
  currentUserId: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ModeratorUserSort>("registered");
  const [sortDir, setSortDir] = useState<ModeratorUserSortDir>(defaultUserSortDir("registered"));
  const [rows, setRows] = useState(users);

  const visible = useMemo(() => {
    return sortModeratorUsers(filterModeratorUsers(rows, query), sort, sortDir);
  }, [rows, query, sort, sortDir]);

  if (rows.length === 0) {
    return <p className="muted">Пока нет зарегистрированных пользователей.</p>;
  }

  return (
    <div className="mod-users-browser">
      <form className="catalog-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="mod-user-query">Поиск по почте</label>
        <input
          id="mod-user-query"
          className="field-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="anna@example.com"
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>

      <div className="catalog-filters mod-filters">
        <div className="mod-sort-bar">
          <label className="mod-sort" htmlFor="mod-user-sort-select">
            <span>Сортировка</span>
            <span className="mod-sort-wrap">
              <select
                id="mod-user-sort-select"
                className="mod-sort-select"
                value={sort}
                onChange={(event) => {
                  const next = event.target.value as ModeratorUserSort;
                  setSort(next);
                  setSortDir(defaultUserSortDir(next));
                }}
              >
                <option value="registered">По дате регистрации</option>
                <option value="email">По почте</option>
                <option value="generations">По генерациям</option>
                <option value="spent">По расходам</option>
                <option value="paid">По оплатам</option>
              </select>
              <svg className="mod-sort-chevron" viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
                <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </label>
          <button
            type="button"
            className="mod-sort-dir"
            aria-label={sortDir === "asc" ? "Сейчас по возрастанию. Переключить на убывание" : "Сейчас по убыванию. Переключить на возрастание"}
            title={sortDir === "asc" ? "По возрастанию" : "По убыванию"}
            onClick={() => setSortDir((current) => (current === "asc" ? "desc" : "asc"))}
          >
            <SortDirIcon direction={sortDir} />
          </button>
        </div>
        <p className="mod-count">
          Всего {rows.length} · на экране {visible.length}
        </p>
      </div>

      {visible.length === 0 ? <p className="mod-note">Нет пользователей с такой почтой.</p> : null}

      <ul className="mod-users">
        {visible.map((user) => (
          <UserCard
            key={user.id}
            user={user}
            ownAccount={currentUserId === user.id}
            onChanged={(next) => {
              setRows((current) =>
                next ? current.map((item) => (item.id === next.id ? next : item)) : current.filter((item) => item.id !== user.id),
              );
              router.refresh();
            }}
          />
        ))}
      </ul>
    </div>
  );
}
