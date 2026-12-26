import * as Phaser from 'phaser';
import { version } from '../../package.json';
import { CARS, type CarSpec } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { chosenCar, chosenLevel, chosenTrack, progress, TEMPO, type Settings } from '../racing/progress';
import { TRACKS } from '../racing/track';
import type { Ending, Weapon } from '../racing/world';
import { isRoomCode, Relay } from './relay';

/**
 * Pokój do gry przez internet. Wiadomości między telefonami podaje serwer z relay.ts.
 * Nie ma kont, imion ani czatu: telefony wysyłają tylko auto, trasę i to, co dzieje się w wyścigu.
 */

export const CODE_LENGTH = 5;
/** Tyle gość czeka, aż założyciel pokoju odpowie. */
const ANSWER_MS = 15_000;
const KNOCK_MS = 1000;
/** Po takiej ciszy uznajemy, że drugi telefon zniknął. */
const SILENCE_MS = 12_000;
const PING_MS = 2000;

const NO_INTERNET = 'Nie ma połączenia z internetem.\nSpróbuj jeszcze raz.';
const NO_ANSWER = 'Ten pokój nie odpowiada.\nSprawdźcie kod. Telefon z kodem\nmusi mieć włączony ekran.';
const FRIEND_LOST = 'Połączenie z drugim\ngraczem się urwało.';

/** Wyścig ustalony przez tego, kto założył pokój. */
export interface RaceSetup {
  track: string;
  level: string;
  tempo: Settings['tempo'];
}

export type RaceMessage =
  /** Miejsce mojego auta, a od założyciela pokoju także rywali. Liczby opisuje packCar w racing/world.ts. */
  | { kind: 'cars'; time: number; cars: number[][] }
  | { kind: 'end'; ending: Ending; time: number }
  /** Rakieta, olej albo działko. Cel to numer auta z carNumber w racing/world.ts, a -1 oznacza brak celu. */
  | { kind: 'fire'; weapon: Weapon; target: number }
  | { kind: 'quit' };

type Message =
  /** Gość z knock prosi założyciela o odpowiedź. */
  | { kind: 'hello'; version: string; car: string; color: string; knock?: boolean }
  | { kind: 'setup' | 'start'; setup: RaceSetup }
  | { kind: 'ping' | 'full' | 'bye' }
  | RaceMessage;

/** joining to łączenie z serwerem, a knocking to czekanie na odpowiedź założyciela. */
export type RoomStatus = 'off' | 'opening' | 'waiting' | 'joining' | 'knocking' | 'ready' | 'failed';

interface RoomEvents {
  /** Zmienił się stan pokoju, auto drugiego gracza albo wybrana trasa. */
  change: () => void;
  start: () => void;
  message: (message: RaceMessage) => void;
}

class Room {
  readonly events = new Phaser.Events.EventEmitter();
  status: RoomStatus = 'off';
  /** Co poszło nie tak, gdy status to failed. */
  problem = '';
  code = '';
  isHost = false;
  friend: CarSpec | null = null;
  setup: RaceSetup = { track: TRACKS[0]!.id, level: LEVELS[0]!.id, tempo: 'normal' };
  /** Chwila startu bieżącego wyścigu na zegarze performance.now(). */
  startedAt = 0;
  /** Wygrane moje i drugiego gracza. */
  wins: [number, number] = [0, 0];
  private relay: Relay | null = null;
  /** Losowy podpis tego telefonu i drugiego, żeby nie słuchać kogoś spoza pokoju. */
  private me = '';
  private other = '';
  private timers: ReturnType<typeof setTimeout>[] = [];
  private lastHeard = 0;
  /** Rośnie przy każdym nowym pokoju. Spóźnione zdarzenia ze starego są pomijane. */
  private visit = 0;

  on<K extends keyof RoomEvents>(scene: Phaser.Scene, event: K, listener: RoomEvents[K]): void {
    this.events.on(event, listener);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(event, listener));
  }

  /** Zakłada pokój z nowym kodem. */
  async host(): Promise<void> {
    const visit = this.reset('opening');
    this.isHost = true;
    this.setup = {
      track: TRACKS.some((track) => track.id === chosenTrack().id) ? chosenTrack().id : TRACKS[0]!.id,
      level: chosenLevel().id,
      tempo: progress.tempo,
    };
    const relay = await this.connect(visit);
    if (!relay) return;
    this.code = String(relay.server) + Array.from({ length: CODE_LENGTH - 1 }, () => Math.floor(Math.random() * 10)).join('');
    if (await this.listen(visit, relay)) this.change('waiting');
  }

  async join(code: string): Promise<void> {
    const visit = this.reset('joining');
    this.isHost = false;
    this.code = code;
    if (!isRoomCode(code)) return this.fail(NO_ANSWER);
    const relay = await this.connect(visit, Number(code[0]));
    if (!relay || !(await this.listen(visit, relay))) return;
    this.change('knocking');
    const knock = () => this.status === 'knocking' && this.sendCar(true);
    knock();
    this.timers.push(setInterval(knock, KNOCK_MS));
    this.timers.push(setTimeout(() => this.status === 'knocking' && this.fail(NO_ANSWER), ANSWER_MS));
  }

  leave(): void {
    if (this.status === 'off') return;
    this.send({ kind: 'bye' });
    this.reset('off');
  }

  send(message: Message): void {
    if (this.friend || this.status === 'knocking') this.post(message, this.other);
  }

  /** Założyciel zmienia trasę lub poziom, a drugi telefon od razu to widzi. */
  changeSetup(part: Partial<RaceSetup>): void {
    Object.assign(this.setup, part);
    this.send({ kind: 'setup', setup: this.setup });
    this.events.emit('change');
  }

  start(): void {
    if (!this.isHost || this.status !== 'ready') return;
    this.setup.tempo = progress.tempo;
    this.send({ kind: 'start', setup: this.setup });
    this.begin();
  }

  /** Mówi drugiemu telefonowi, jakim autem jadę. */
  sendCar(knock = false): void {
    const { id, color } = chosenCar();
    this.send({ kind: 'hello', version, car: id, color, knock });
  }

  private post(message: Message, to: string): void {
    this.relay?.send(this.code, this.isHost ? 'guest' : 'host', { ...message, from: this.me, to }, message.kind === 'cars' || message.kind === 'ping');
  }

  /** Odpowiedź założyciela dla gościa. */
  private welcome(): void {
    const { id, color } = chosenCar();
    this.post({ kind: 'hello', version, car: id, color }, this.other);
    this.post({ kind: 'setup', setup: this.setup }, this.other);
  }

  private begin(): void {
    this.startedAt = performance.now();
    this.events.emit('start');
  }

  private reset(status: RoomStatus): number {
    this.visit++;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    this.relay?.close();
    this.relay = null;
    this.me = Math.random().toString(36).slice(2);
    this.other = '';
    this.friend = null;
    this.code = '';
    this.wins = [0, 0];
    this.change(status);
    return this.visit;
  }

  private change(status: RoomStatus): void {
    this.status = status;
    this.events.emit('change');
  }

  private fail(problem: string): void {
    this.reset('failed');
    this.problem = problem;
    this.events.emit('change');
  }

  private async connect(visit: number, server?: number): Promise<Relay | null> {
    try {
      const relay = await Relay.open(server);
      if (visit === this.visit) return (this.relay = relay);
      relay.close();
    } catch {
      if (visit === this.visit) this.fail(NO_INTERNET);
    }
    return null;
  }

  private async listen(visit: number, relay: Relay): Promise<boolean> {
    try {
      await relay.listen(this.code, this.isHost ? 'host' : 'guest', (data) => visit === this.visit && this.sort(data));
      return visit === this.visit;
    } catch {
      if (visit === this.visit) this.fail(NO_INTERNET);
      return false;
    }
  }

  /** Oddziela wiadomości drugiego gracza od reszty, a nowego gościa wpuszcza, jeśli jest miejsce. */
  private sort(data: unknown): void {
    if (typeof data !== 'object' || data === null) return;
    const message = data as Partial<Record<string, unknown>>;
    const { from, to } = message;
    if (typeof from !== 'string' || (to !== this.me && to !== '')) return;
    if (this.other && from !== this.other) {
      if (this.isHost && message.knock === true) this.post({ kind: 'full' }, from);
      return;
    }
    if (message.kind === 'hello') {
      if (!this.other) this.watch();
      this.other = from;
    } else if (!this.other && message.kind !== 'full') {
      return;
    }
    this.lastHeard = Date.now();
    this.receive(message);
  }

  /** Pilnuje, czy drugi telefon jeszcze się odzywa. */
  private watch(): void {
    this.lastHeard = Date.now();
    this.timers.push(
      setInterval(() => {
        this.send({ kind: 'ping' });
        if (Date.now() - this.lastHeard > SILENCE_MS) this.fail(FRIEND_LOST);
      }, PING_MS),
    );
  }

  /** Dane z drugiego telefonu mogą być dowolne, więc przyjmujemy tylko to, co znamy. */
  private receive(message: Partial<Record<string, unknown>>): void {
    switch (message.kind) {
      case 'hello': {
        if (message.version !== version) {
          // Gość też musi się dowiedzieć, dlaczego nie wszedł.
          if (message.knock === true) this.welcome();
          this.fail('Macie różne wersje gry.\nZaktualizujcie ją na obu telefonach.');
          return;
        }
        const car = CARS.find(({ id }) => id === message.car) ?? CARS[0]!;
        const color = typeof message.color === 'string' && /^#[0-9a-f]{6}$/i.test(message.color) ? message.color : car.color;
        this.friend = { ...car, color };
        if (message.knock === true) this.welcome();
        this.change('ready');
        return;
      }
      case 'full':
        this.fail('W tym pokoju jest już\ndwóch graczy.');
        return;
      case 'bye':
        this.fail(FRIEND_LOST);
        return;
      case 'setup':
      case 'start': {
        const setup = readSetup(message.setup);
        if (this.isHost || !setup || !this.friend) return;
        this.setup = setup;
        if (message.kind === 'start') this.begin();
        else this.events.emit('change');
        return;
      }
      case 'cars':
        if (isNumber(message.time) && Array.isArray(message.cars) && message.cars.length <= 4 && message.cars.every((car) => Array.isArray(car) && car.every(isNumber))) {
          this.events.emit('message', message);
        }
        return;
      case 'end':
        if (isNumber(message.time) && ['finish', 'fuel', 'crash'].includes(message.ending as string)) this.events.emit('message', message);
        return;
      case 'fire':
        if (isNumber(message.target) && ['rocket', 'oil', 'cannon'].includes(message.weapon as string)) this.events.emit('message', message);
        return;
      case 'quit':
        this.events.emit('message', message);
    }
  }
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function readSetup(data: unknown): RaceSetup | null {
  if (typeof data !== 'object' || data === null) return null;
  const { track, level, tempo } = data as Partial<RaceSetup>;
  if (!TRACKS.some(({ id }) => id === track) || !LEVELS.some(({ id }) => id === level) || !tempo || !Object.hasOwn(TEMPO, tempo)) return null;
  return { track: track!, level: level!, tempo };
}

export const room = new Room();
