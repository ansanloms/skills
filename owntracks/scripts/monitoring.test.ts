import { expect, test } from "bun:test";
import {
  buildPayload,
  buildTopic,
  closedMessage,
  isNoSubscribersPuback,
  parseCliArgs,
  parseEnv,
} from "./monitoring.ts";
import type { Action } from "./monitoring.ts";

// toThrow に文字列を渡すと部分一致になるので、message はエラーを捕まえて比べる。
function thrownMessage(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected to throw");
}

test("move の payload", () => {
  expect(buildPayload("move")).toStrictEqual({
    _type: "cmd",
    action: "setConfiguration",
    configuration: {
      _type: "configuration",
      monitoring: 2,
      pegLocatorFastestIntervalToInterval: true,
      moveModeLocatorInterval: 60,
    },
  });
});

test("significant の payload", () => {
  expect(buildPayload("significant")).toStrictEqual({
    _type: "cmd",
    action: "setConfiguration",
    configuration: {
      _type: "configuration",
      monitoring: 1,
      pegLocatorFastestIntervalToInterval: false,
    },
  });
});

test("report の payload", () => {
  expect(buildPayload("report")).toStrictEqual({
    _type: "cmd",
    action: "reportLocation",
  });
});

test("topic を組む", () => {
  expect(buildTopic("a", "b")).toBe("owntracks/a/b/cmd");
});

test("topic の部品に使えない値を拒否する", () => {
  for (const bad of ["", "a/b", "a+b", "#", "+"]) {
    expect(() => buildTopic(bad, "b")).toThrow();
    expect(() => buildTopic("a", bad)).toThrow();
    expect(() =>
      parseCliArgs(["move", "--user", bad, "--device", "b"]),
    ).toThrow();
    expect(() =>
      parseCliArgs(["move", "--user", "a", "--device", bad]),
    ).toThrow();
  }
});

test("未知の action を拒否する", () => {
  for (const bad of ["quiet", "manual", "", "toString"]) {
    expect(
      thrownMessage(() => parseCliArgs([bad, "--user", "a", "--device", "b"])),
    ).toMatch(/^usage: monitoring\.ts /);
  }
  for (const bad of ["toString", "", "quiet"]) {
    expect(() => buildPayload(bad as Action)).toThrow();
  }
});

test("引数を解釈する", () => {
  expect(parseCliArgs(["move", "--user", "a", "--device", "b"])).toStrictEqual({
    action: "move",
    user: "a",
    device: "b",
  });
  expect(
    parseCliArgs(["report", "--user", "a", "--device", "b"]),
  ).toStrictEqual({
    action: "report",
    user: "a",
    device: "b",
  });
  expect(thrownMessage(() => parseCliArgs(["move", "--user", "a"]))).toBe(
    "--device is required",
  );
  expect(() => parseCliArgs(["--user", "a", "--device", "b"])).toThrow();
});

test("env を解釈する", () => {
  const ok: Record<string, string> = {
    OWNTRACKS_MQTT_URL: "wss://x",
    OWNTRACKS_MQTT_USERNAME: "u",
    OWNTRACKS_MQTT_PASSWORD: "secret-p",
  };
  expect(parseEnv(ok)).toStrictEqual({
    mqttUrl: "wss://x",
    username: "u",
    password: "secret-p",
  });
  expect(parseEnv({ ...ok, OWNTRACKS_MQTT_URL: "ws://x" }).mqttUrl).toBe(
    "ws://x",
  );
  for (const name of Object.keys(ok)) {
    const { [name]: _, ...missing } = ok;
    expect(thrownMessage(() => parseEnv(missing))).toBe(`${name} is not set`);
    expect(thrownMessage(() => parseEnv({ ...ok, [name]: undefined }))).toBe(
      `${name} is not set`,
    );
    expect(thrownMessage(() => parseEnv({ ...ok, [name]: "" }))).toBe(
      `${name} is not set`,
    );
  }
  expect(
    thrownMessage(() => parseEnv({ ...ok, OWNTRACKS_MQTT_URL: "http://x" })),
  ).toBe("OWNTRACKS_MQTT_URL must start with ws:// or wss://");
});

test("env の検査の文言に password を出さない", () => {
  const env = {
    OWNTRACKS_MQTT_URL: "http://x",
    OWNTRACKS_MQTT_USERNAME: "u",
    OWNTRACKS_MQTT_PASSWORD: "secret-p",
  };
  expect(thrownMessage(() => parseEnv(env))).not.toContain("secret-p");
});

test("接続前に閉じたら CONNACK、後なら PUBACK", () => {
  expect(closedMessage(false)).toBe("connection closed before CONNACK");
  expect(closedMessage(true)).toBe("connection closed before PUBACK");
});

test("購読者なしの PUBACK だけを検出する", () => {
  expect(isNoSubscribersPuback({ cmd: "puback", reasonCode: 16 })).toBe(true);
  expect(isNoSubscribersPuback({ cmd: "puback", reasonCode: 0 })).toBe(false);
  expect(isNoSubscribersPuback({ cmd: "puback" })).toBe(false);
  expect(isNoSubscribersPuback({ cmd: "pubrec", reasonCode: 16 })).toBe(false);
});
