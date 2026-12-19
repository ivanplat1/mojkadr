import { formatPayment, formatRegisteredAt, type ModeratorUserRow } from "@/lib/moderator-users";

export function ModeratorUsers({ users }: { users: ModeratorUserRow[] }) {
  if (users.length === 0) {
    return <p className="muted">Пока нет зарегистрированных пользователей.</p>;
  }

  return (
    <ul className="mod-users">
      {users.map((user) => (
        <li key={user.id} className="mod-user">
          <div className="mod-user-main">
            <p className="mod-user-email">{user.email}</p>
            <p className="mod-user-meta">Регистрация: {formatRegisteredAt(user.createdAt)}</p>
          </div>
          <dl className="mod-user-stats">
            <div>
              <dt>Генерации</dt>
              <dd>{user.generations}</dd>
            </div>
            <div>
              <dt>Оплаты</dt>
              <dd>
                {user.payments.length === 0
                  ? "Нет оплат"
                  : user.payments.map((payment) => formatPayment(payment)).join(", ")}
              </dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}
