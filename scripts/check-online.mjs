/**
 * Sprawdza grę przez internet na prawdziwym serwerze PeerJS: jedna przeglądarka zakłada pokój, druga dołącza kodem.
 * Wymaga działającego `npm run dev` i pakietu playwright.
 */
import { chromium } from 'playwright';

const URL = process.env.GAME_URL ?? 'http://localhost:5173/';
// Bez tej opcji dwie przeglądarki na serwerze GitHuba nie znają swoich adresów w sieci lokalnej.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });

async function openRoom() {
  const page = await (await browser.newContext()).newPage();
  await page.goto(URL);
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

try {
  const [host, guest] = await Promise.all([openRoom(), openRoom()]);
  // Bez serwera TURN połączenie bywa niemożliwe w sieciach komórkowych. To tylko informacja, nie błąd.
  const relays = await guest.evaluate(async () => {
    const { util } = await import('/node_modules/.vite/deps/peerjs.js');
    const connection = new RTCPeerConnection({ ...util.defaultConfig, iceTransportPolicy: 'relay' });
    let found = 0;
    connection.onicecandidate = ({ candidate }) => (found += candidate?.candidate ? 1 : 0);
    connection.createDataChannel('test');
    await connection.setLocalDescription();
    await new Promise((done) => setTimeout(done, 10_000));
    return found;
  });
  console.log(relays ? `Serwer TURN działa (${relays}).` : '::warning::Serwer TURN nie odpowiada.');

  await host.evaluate(() => void window.room.host());
  await waitFor(host, 'waiting');
  const code = await host.evaluate(() => window.room.code);
  console.log('Pokój założony na publicznym serwerze.');

  await guest.evaluate((typed) => void window.room.join(typed), code);
  await Promise.all([waitFor(host, 'ready'), waitFor(guest, 'ready')]);
  console.log('Drugi gracz dołączył.');
} finally {
  await browser.close();
}
