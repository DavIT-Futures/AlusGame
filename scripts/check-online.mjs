/**
 * Sprawdza grę na dwóch telefonach na prawdziwym serwerze: jedna przeglądarka zakłada pokój, druga dołącza kodem.
 * Wymaga działającego `npm run dev` i pakietu playwright.
 */
import { chromium } from 'playwright';

const URL = process.env.GAME_URL ?? 'http://localhost:5173/';
const MESSAGES = 300;
/** Tyle wiadomości może zginąć, a wyścig nadal będzie płynny. */
const MAX_LOST = 15;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

async function openRoom() {
  const context = await browser.newContext();
  const page = await context.newPage();
  // Zamiast gry otwieramy zwykły plik, bo rysowanie bez karty graficznej spowalnia pomiar.
  await page.goto(`${URL}src/links.ts`);
  await page.evaluate(async () => {
    window.room = (await import('/src/online/room.ts')).room;
  });
  return page;
}

async function waitFor(page, status) {
  await page.waitForFunction((wanted) => [wanted, 'failed'].includes(window.room.status), status, { timeout: 40_000 });
  const now = await page.evaluate(() => ({ status: window.room.status, problem: window.room.problem }));
  if (now.status !== status) throw new Error(`Zamiast ${status} jest ${now.status}: ${now.problem}`);
}

const join = (page, code) => page.evaluate((typed) => void window.room.join(typed), code);
const problem = (page) => page.evaluate(() => window.room.problem.replaceAll('\n', ' '));

try {
  const [host, guest, third] = await Promise.all([openRoom(), openRoom(), openRoom()]);
  await host.evaluate(() => void window.room.host());
  await waitFor(host, 'waiting');
  const code = await host.evaluate(() => window.room.code);
  console.log('Pokój założony.');

  await join(third, code.slice(0, 4) + ((Number(code[4]) + 1) % 10));
  await waitFor(third, 'failed');
  console.log(`Zły kod: ${await problem(third)}`);

  // Sieć założyciela znika na chwilę, a pokój ma zostać.
  await host.context().setOffline(true);
  await host.evaluate(() => window.room.relay.client.stream.destroy());
  await host.waitForTimeout(1500);
  await join(guest, code);
  await host.waitForTimeout(1500);
  await host.context().setOffline(false);
  await Promise.all([waitFor(host, 'ready'), waitFor(guest, 'ready')]);
  console.log('Drugi gracz dołączył, a założyciel wrócił po przerwie w sieci.');

  await join(third, code);
  await waitFor(third, 'failed');
  console.log(`Trzecia osoba: ${await problem(third)}`);

  // Gość odsyła każdą wiadomość, a założyciel mierzy czas w obie strony.
  await guest.evaluate(() => void window.room.events.on('message', (message) => window.room.send(message)));
  const times = await host.evaluate(async (count) => {
    const found = [];
    window.room.events.on('message', ({ time }) => found.push(performance.now() - time));
    const car = Array.from({ length: 12 }, () => 1234.5);
    for (let i = 0; i < count; i++) {
      window.room.send({ kind: 'cars', time: performance.now(), cars: [car, car, car, car] });
      await new Promise((done) => setTimeout(done, 66));
    }
    await new Promise((done) => setTimeout(done, 1500));
    return found.sort((a, b) => a - b);
  }, MESSAGES);
  console.log(`Wróciło ${times.length} z ${MESSAGES} wiadomości. W obie strony: zwykle ${Math.round(times[times.length >> 1])} ms, najdłużej ${Math.round(times.at(-1))} ms.`);
  if (times.length < MESSAGES - MAX_LOST) throw new Error('Serwer gubi za dużo wiadomości.');

  await guest.evaluate(() => window.room.leave());
  await waitFor(host, 'failed');
  console.log(`Po wyjściu gościa: ${await problem(host)}`);
} finally {
  await browser.close();
}
