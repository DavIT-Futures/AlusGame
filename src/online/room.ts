import * as Phaser from 'phaser';
import type { DataConnection, Peer, PeerOptions } from 'peerjs';
import { version } from '../../package.json';
import { CARS, type CarSpec } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { chosenCar, chosenLevel, chosenTrack, progress, TEMPO, type Settings } from '../racing/progress';
import { TRACKS } from '../racing/track';
import type { Ending } from '../racing/world';

/**
 * Pokój do gry przez internet. Serwer PeerJS tylko poznaje ze sobą dwa telefony, a dane wyścigu idą prosto między nimi.
 * Nie ma kont, imion ani czatu: telefony wysyłają tylko auto, trasę i to, co dzieje się w wyścigu.
 */

export const CODE_LENGTH = 5;
const PREFIX = 'alusgame-wyscigi-';
const CONNECT_MS = 20_000;
/** Po takiej ciszy uznajemy, że drugi telefon zniknął. */
const SILENCE_MS = 12_000;
const PING_MS = 2000;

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
  | { kind: 'quit' };

type Message =
  | { kind: 'hello'; version: string; car: string; color: string }
  | { kind: 'setup' | 'start'; setup: RaceSetup }
  | { kind: 'ping' }
  | RaceMessage;

export type RoomStatus = 'off' | 'opening' | 'waiting' | 'joining' | 'ready' | 'failed';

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
  private peer: Peer | null = null;
  private link: DataConnection | null = null;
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
    const code = Array.from({ length: CODE_LENGTH }, () => Math.floor(Math.random() * 10)).join('');
    const peer = await this.open(visit, PREFIX + code);
    if (!peer) return;
    peer.on('open', () => {
      if (visit !== this.visit || this.status !== 'opening') return;
      this.code = code;
      this.change('waiting');
    });
    peer.on('connection', (link) => {
      // W pokoju jest miejsce dla jednej osoby.
      if (visit !== this.visit || this.link) link.on('open', () => link.close());
      else this.attach(visit, link);
    });
  }

  async join(code: string): Promise<void> {
    const visit = this.reset('joining');
    this.isHost = false;
    this.code = code;
    const peer = await this.open(visit);
    if (!peer) return;
    peer.on('open', () => {
      if (visit === this.visit && !this.link) this.attach(visit, peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
    });
    this.timers.push(setTimeout(() => this.status === 'joining' && this.fail('Nie udało się połączyć telefonów.\nSpróbujcie na tym samym Wi-Fi.'), CONNECT_MS));
  }

  leave(): void {
    if (this.status !== 'off') this.reset('off');
  }

  send(message: Message): void {
    if (this.link?.open) void this.link.send(message);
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
  sendCar(): void {
    const { id, color } = chosenCar();
    this.send({ kind: 'hello', version, car: id, color });
  }

  private begin(): void {
    this.startedAt = performance.now();
    this.events.emit('start');
  }

  private reset(status: RoomStatus): number {
    this.visit++;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
    this.link?.close();
    this.peer?.destroy();
    this.link = null;
    this.peer = null;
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

  private async open(visit: number, id?: string): Promise<Peer | null> {
    try {
      // Biblioteka wczytuje się dopiero wtedy, gdy ktoś chce grać przez internet.
      const { Peer } = await import('peerjs');
      if (visit !== this.visit) return null;
      const options = testServer();
      const peer = id ? new Peer(id, options) : new Peer(options);
      this.peer = peer;
      peer.on('error', ({ type }) => {
        if (visit !== this.visit) return;
        // Ktoś już ma ten kod, więc losujemy następny.
        if (type === 'unavailable-id') void this.host();
        else if (type === 'peer-unavailable') this.fail('Nie ma takiego pokoju.\nSprawdź kod.');
        // Połączone telefony nie potrzebują już serwera.
        else if (this.status !== 'ready') this.fail('Nie ma połączenia z internetem.\nSpróbuj jeszcze raz.');
      });
      peer.on('disconnected', () => {
        if (visit === this.visit && this.status === 'waiting' && !peer.destroyed) peer.reconnect();
      });
      return peer;
    } catch {
      if (visit === this.visit) this.fail('Nie ma połączenia z internetem.\nSpróbuj jeszcze raz.');
      return null;
    }
  }

  private attach(visit: number, link: DataConnection): void {
    this.link = link;
    const isCurrent = () => visit === this.visit && link === this.link;
    const lost = () => {
      if (!isCurrent()) return;
      if (this.friend) this.fail('Połączenie z drugim\ngraczem się urwało.');
      // Ktoś próbował dołączyć i mu się nie udało. Pokój czeka dalej.
      else if (this.isHost) this.link = null;
      else this.fail('Nie udało się połączyć telefonów.\nSpróbujcie na tym samym Wi-Fi.');
    };
    link.on('open', () => {
      if (!isCurrent()) return;
      this.lastHeard = Date.now();
      this.sendCar();
      if (this.isHost) this.send({ kind: 'setup', setup: this.setup });
    });
    link.on('data', (data) => {
      if (!isCurrent()) return;
      this.lastHeard = Date.now();
      this.receive(data);
    });
    link.on('close', lost);
    link.on('error', lost);
    this.lastHeard = Date.now();
    const ping = setInterval(() => {
      if (!isCurrent()) return clearInterval(ping);
      this.send({ kind: 'ping' });
      if (Date.now() - this.lastHeard > (this.friend ? SILENCE_MS : CONNECT_MS)) lost();
    }, PING_MS);
    this.timers.push(ping);
  }

  /** Dane z drugiego telefonu mogą być dowolne, więc przyjmujemy tylko to, co znamy. */
  private receive(data: unknown): void {
    if (typeof data !== 'object' || data === null) return;
    const message = data as Partial<Record<string, unknown>>;
    switch (message.kind) {
      case 'hello': {
        if (message.version !== version) {
          this.fail('Macie różne wersje gry.\nZaktualizujcie ją na obu telefonach.');
          return;
        }
        const car = CARS.find(({ id }) => id === message.car) ?? CARS[0]!;
        const color = typeof message.color === 'string' && /^#[0-9a-f]{6}$/i.test(message.color) ? message.color : car.color;
        this.friend = { ...car, color };
        this.change('ready');
        return;
      }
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

/** W testach zamiast publicznego serwera PeerJS działa lokalny, na przykład VITE_PEER_PORT=9000. */
function testServer(): PeerOptions {
  const port = import.meta.env.VITE_PEER_PORT as string | undefined;
  return port ? { host: 'localhost', port: Number(port), path: '/' } : {};
}

export const room = new Room();
