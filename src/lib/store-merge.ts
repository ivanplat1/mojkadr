type MailUser = { id: string; email: string };

function mailboxKey(email: string): string {
  return email.trim().toLowerCase();
}

/** JSON на этой копии мог пережить выкладку. Недостающие аккаунты переносим в общую базу. */
export function mergeJsonUsers<T extends MailUser>(target: { users: T[] }, local: { users: T[] }): boolean {
  let changed = false;
  const ids = new Set(target.users.map((user) => user.id));
  const mailboxes = new Set(target.users.map((user) => mailboxKey(user.email)));
  for (const user of local.users) {
    if (ids.has(user.id) || mailboxes.has(mailboxKey(user.email))) continue;
    target.users.push(user);
    ids.add(user.id);
    mailboxes.add(mailboxKey(user.email));
    changed = true;
  }
  return changed;
}
