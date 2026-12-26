/** Ekran nie gaśnie, nawet gdy gracz długo go nie dotyka. Zwraca funkcję, która to kończy. */
export function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | undefined;
  let over = false;
  const ask = async () => {
    if (document.hidden || over) return;
    try {
      lock = await navigator.wakeLock?.request('screen');
      if (over) void lock?.release();
    } catch {
      // Telefon może odmówić, na przykład przy słabej baterii.
    }
  };
  // Po wyjściu z gry blokada znika sama, więc po powrocie prosimy o nową.
  document.addEventListener('visibilitychange', ask);
  void ask();
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
