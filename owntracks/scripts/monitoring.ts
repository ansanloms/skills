// 端末の OwnTracks へ、送信頻度の切替 (setConfiguration) と位置の催促 (reportLocation) の cmd を MQTT で送る。
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import * as v from "valibot";

const PUBLISH_TIMEOUT_MS = 20000;

// 端末の既定は 10 秒。電池を優先して延ばした初期値。
const MOVE_MODE_LOCATOR_INTERVAL_SECONDS = 60;

export const MODES = {
  move: {
    monitoring: 2,
    pegLocatorFastestIntervalToInterval: true,
    moveModeLocatorInterval: MOVE_MODE_LOCATOR_INTERVAL_SECONDS,
  },
  significant: {
    monitoring: 1,
    pegLocatorFastestIntervalToInterval: false,
  },
} as const;

const USAGE = `usage: monitoring.ts <move|significant|report> --user <user> --device <device>`;

const ACTIONS = [
  ...(Object.keys(MODES) as (keyof typeof MODES)[]),
  "report",
] as const;

const ActionSchema = v.picklist(ACTIONS, USAGE);

export type Action = v.InferOutput<typeof ActionSchema>;

function topicPart(name: string) {
  const required = `--${name} is required`;
  return v.pipe(
    v.string(required),
    v.minLength(1, required),
    v.check(
      (value) => !/[/+#]/.test(value),
      (issue) =>
        `--${name} must not contain "/", "+" or "#": ${String(issue.input)}`,
    ),
  );
}

const ArgsSchema = v.object({
  action: ActionSchema,
  user: topicPart("user"),
  device: topicPart("device"),
});

function envVar(name: string) {
  const unset = `${name} is not set`;
  return v.pipe(v.string(unset), v.minLength(1, unset));
}

const EnvSchema = v.object({
  OWNTRACKS_MQTT_URL: v.pipe(
    envVar("OWNTRACKS_MQTT_URL"),
    v.regex(/^wss?:\/\//, "OWNTRACKS_MQTT_URL must start with ws:// or wss://"),
  ),
  OWNTRACKS_MQTT_USERNAME: envVar("OWNTRACKS_MQTT_USERNAME"),
  OWNTRACKS_MQTT_PASSWORD: envVar("OWNTRACKS_MQTT_PASSWORD"),
});

type Config = {
  mqttUrl: string;
  username: string;
  password: string;
};

// 失敗は issues の先頭 1 つの文言だけを出す。文言は検査ごとに明示し、入力の値を既定の文言に任せない。
function parseOrThrow<S extends v.GenericSchema>(
  schema: S,
  input: unknown,
): v.InferOutput<S> {
  const result = v.safeParse(schema, input);
  if (!result.success) {
    throw new Error(result.issues[0].message);
  }
  return result.output;
}

export function parseCliArgs(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      user: { type: "string" },
      device: { type: "string" },
    },
    allowPositionals: true,
  });
  if (positionals.length !== 1) {
    throw new Error(USAGE);
  }
  return parseOrThrow(ArgsSchema, {
    action: positionals[0],
    user: values.user,
    device: values.device,
  });
}

export function parseEnv(env: Record<string, string | undefined>): Config {
  // キーが無いと valibot が既定の文言を出すので、キーは常に置く。
  const parsed = parseOrThrow(EnvSchema, {
    OWNTRACKS_MQTT_URL: env.OWNTRACKS_MQTT_URL,
    OWNTRACKS_MQTT_USERNAME: env.OWNTRACKS_MQTT_USERNAME,
    OWNTRACKS_MQTT_PASSWORD: env.OWNTRACKS_MQTT_PASSWORD,
  });
  return {
    mqttUrl: parsed.OWNTRACKS_MQTT_URL,
    username: parsed.OWNTRACKS_MQTT_USERNAME,
    password: parsed.OWNTRACKS_MQTT_PASSWORD,
  };
}

export function buildTopic(user: string, device: string): string {
  return `owntracks/${parseOrThrow(topicPart("user"), user)}/${parseOrThrow(topicPart("device"), device)}/cmd`;
}

export function buildPayload(action: Action) {
  const parsed = parseOrThrow(ActionSchema, action);
  if (parsed === "report") {
    return { _type: "cmd", action: "reportLocation" };
  }
  return {
    _type: "cmd",
    action: "setConfiguration",
    configuration: {
      _type: "configuration",
      ...MODES[parsed],
    },
  };
}

export function closedMessage(connected: boolean): string {
  return connected
    ? "connection closed before PUBACK"
    : "connection closed before CONNACK";
}

const NO_MATCHING_SUBSCRIBERS = 16;

export function isNoSubscribersPuback(packet: {
  cmd: string;
  reasonCode?: number;
}): boolean {
  return (
    packet.cmd === "puback" && packet.reasonCode === NO_MATCHING_SUBSCRIBERS
  );
}

async function publish(cfg: Config, topic: string, payload: string) {
  const { default: mqtt } = await import("mqtt");
  // 接続の完了を待つ前に参照を持ち、期限が接続中に来ても finally で必ず閉じる。
  const client = mqtt.connect(cfg.mqttUrl, {
    username: cfg.username,
    password: cfg.password,
    clientId: `owntracks-monitoring-${randomUUID()}`,
    clean: true,
    protocolVersion: 5,
    connectTimeout: 10000,
    reconnectPeriod: 0,
  });
  let timer: NodeJS.Timeout | undefined;
  let connected = false;
  let noSubscribers = false;
  client.on("connect", () => {
    connected = true;
  });
  client.on("packetreceive", (packet) => {
    if (isNoSubscribersPuback(packet)) {
      noSubscribers = true;
    }
  });
  try {
    // 接続・publish のどこで止まっても、全体の期限と close・error で必ず reject する。
    await Promise.race([
      (async () => {
        const dropped = new Promise<never>((_, reject) => {
          client.once("close", () =>
            reject(new Error(closedMessage(connected))),
          );
          // endAsync が終わるまで外さない。切断中の error を未捕捉にしない。
          client.on("error", reject);
        });
        await Promise.race([
          (async () => {
            await new Promise<void>((resolve) =>
              client.once("connect", () => resolve()),
            );
            await client.publishAsync(topic, payload, {
              qos: 1,
              retain: false,
            });
          })(),
          dropped,
        ]);
        if (noSubscribers) {
          throw new Error("the device is not subscribed to the cmd topic");
        }
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(new Error(`publish timed out (${PUBLISH_TIMEOUT_MS} ms)`)),
          PUBLISH_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    await client.endAsync(true).catch(() => {});
  }
}

async function main(argv: string[]) {
  const { action, user, device } = parseCliArgs(argv);
  const cfg = parseEnv(process.env);
  const topic = buildTopic(user, device);
  await publish(cfg, topic, JSON.stringify(buildPayload(action)));
  console.log(`sent ${action} to ${topic}`);
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2)).catch((e: Error) => {
    console.error(`monitoring: ${e.message}`);
    process.exit(1);
  });
}
