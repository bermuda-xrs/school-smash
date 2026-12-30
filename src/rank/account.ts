const USERS_KEY = "school-smash.users";
const SESSION_KEY = "school-smash.nick";

type UserRecord = { nick: string; hash: string };

export function validPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function pinHash(nick: string, pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${nick.trim()}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function currentNick(): string {
  try {
    return localStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setSession(nick: string): void {
  localStorage.setItem(SESSION_KEY, nick.trim());
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export async function registerAccount(nick: string, pin: string): Promise<string> {
  const name = nick.trim();
  const users = loadUsers();
  if (users[key(name)]) throw new Error("이미 쓰는 닉네임이에요. 다른 닉네임을 적어 주세요");
  users[key(name)] = { nick: name, hash: await pinHash(name, pin) };
  saveUsers(users);
  setSession(name);
  return name;
}

export async function loginAccount(nick: string, pin: string): Promise<string> {
  const name = nick.trim();
  const user = loadUsers()[key(name)];
  if (!user) throw new Error("없는 닉네임이에요. 처음이면 '처음이에요'를 눌러 주세요");
  if (user.hash !== (await pinHash(user.nick, pin))) throw new Error("비밀번호가 맞지 않아요");
  setSession(user.nick);
  return user.nick;
}

export function hasAccount(nick: string): boolean {
  return Boolean(loadUsers()[key(nick)]);
}

function key(nick: string): string {
  return nick.trim().toLowerCase();
}

function loadUsers(): Record<string, UserRecord> {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UserRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveUsers(users: Record<string, UserRecord>): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}
