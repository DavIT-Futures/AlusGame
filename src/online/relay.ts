import type { MqttClient } from 'mqtt';

/**
 * Przekaźnik wiadomości między dwoma telefonami. Telefony często nie mogą połączyć się prosto ze sobą, nawet w tym samym
 * Wi-Fi, więc oba łączą się z darmowym publicznym serwerem MQTT.
 * Te wiadomości może podejrzeć każdy, dlatego gra wysyła tylko auto, trasę i to, co dzieje się w wyścigu.
 *
 * Numer serwera to pierwsza cyfra kodu pokoju, więc kolejność na tej liście musi zostać taka sama.
 * Drugi jest zapasowy, bo gubi część wiadomości, gdy jest ich dużo.
 */
const TEST_SERVER = import.meta.env.VITE_MQTT_URL as string | undefined;
const SERVERS = TEST_SERVER ? [TEST_SERVER] : ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const TOPIC = 'alusgame-wyscigi/2/';
const CONNECT_MS = 8000;
/** Po dłuższym uśpieniu telefonu stare połączenie bywa martwe, choć wygląda na dobre. */
const ASLEEP_MS = 5000;
/** Gdy sieć nie nadąża, stare położenia aut nie mają już sensu. */
const MAX_QUEUED_BYTES = 4000;

type Side = 'host' | 'guest';

/** Czy kod może być prawdziwy, czyli czy zaczyna się od numeru serwera. */
export const isRoomCode = (code: string): boolean => Number(code[0]) >= 1 && Number(code[0]) <= SERVERS.length;

export class Relay {
  private hiddenAt = 0;

  private constructor(
    private readonly client: MqttClient,
    /** Numer serwera, od 1. */
    readonly server: number,
  ) {
    document.addEventListener('visibilitychange', this.wake);
  }

  /** Łączy z serwerem o tym numerze albo, bez numeru, z pierwszym, który działa. */
  static async open(server?: number): Promise<Relay> {
    const { default: mqtt } = await import('mqtt');
    for (const [i, url] of SERVERS.entries()) {
      if (server !== undefined && server !== i + 1) continue;
      const client = mqtt.connect(url, { connectTimeout: CONNECT_MS, reconnectPeriod: 1000, keepalive: 20 });
      client.on('error', () => {});
      const isConnected = await new Promise<boolean>((done) => {
        client.once('connect', () => done(true));
        setTimeout(() => done(false), CONNECT_MS);
      });
      if (isConnected) return new Relay(client, i + 1);
      client.end(true);
    }
    throw new Error('Żaden serwer nie odpowiada.');
  }

  /** Słucha wiadomości dla tej strony pokoju. */
  async listen(code: string, side: Side, listener: (data: unknown) => void): Promise<void> {
    this.client.on('message', (_, payload) => {
      let data: unknown;
      try {
        data = JSON.parse(payload.toString());
      } catch {
        return;
      }
      listener(data);
    });
    await this.client.subscribeAsync(`${TOPIC}${code}/${side}`, { qos: 1 });
  }

  /** `isStream` to położenia aut: gdy któreś zginie, zaraz przyjdzie następne. */
  send(code: string, side: Side, data: unknown, isStream: boolean): void {
    if (isStream && (!this.client.connected || this.queuedBytes > MAX_QUEUED_BYTES)) return;
    this.client.publish(`${TOPIC}${code}/${side}`, JSON.stringify(data), { qos: isStream ? 0 : 1 });
  }

  /** Zamyka połączenie, gdy ostatnie wiadomości już wyjdą. */
  close(): void {
    document.removeEventListener('visibilitychange', this.wake);
    this.client.end(!this.client.connected);
  }

  private readonly wake = (): void => {
    if (document.hidden) this.hiddenAt = Date.now();
    else if (Date.now() - this.hiddenAt > ASLEEP_MS) this.client.reconnect();
  };

  private get queuedBytes(): number {
    const { stream } = this.client as unknown as { stream?: { socket?: WebSocket; writableLength?: number } };
    return (stream?.socket?.bufferedAmount ?? 0) + (stream?.writableLength ?? 0);
  }
}
