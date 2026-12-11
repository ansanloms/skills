import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPayload,
  buildTopic,
  closedMessage,
  isNoSubscribersPuback,
  parseCliArgs,
  parseEnv,
} from "./monitoring.ts";
import type { Action } from "./monitoring.ts";

test("move の payload", () => {
  assert.deepEqual(buildPayload("move"), {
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
  assert.deepEqual(buildPayload("significant"), {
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
  assert.deepEqual(buildPayload("report"), {
    _type: "cmd",
    action: "reportLocation",
  });
});

test("topic を組む", () => {
  assert.equal(buildTopic("a", "b"), "owntracks/a/b/cmd");
});

test("topic の部品に使えない値を拒否する", () => {
  for (const bad of ["", "a/b", "a+b", "#", "+"]) {
    assert.throws(() => buildTopic(bad, "b"));
    assert.throws(() => buildTopic("a", bad));
    assert.throws(() => parseCliArgs(["move", "--user", bad, "--device", "b"]));
    assert.throws(() => parseCliArgs(["move", "--user", "a", "--device", bad]));
  }
});

test("未知の action を拒否する", () => {
  for (const bad of ["quiet", "manual", "", "toString"]) {
    assert.throws(
      () => parseCliArgs([bad, "--user", "a", "--device", "b"]),
      /^Error: usage: monitoring\.ts /,
    );
  }
  for (const bad of ["toString", "", "quiet"]) {
    assert.throws(() => buildPayload(bad as Action));
  }
});

test("引数を解釈する", () => {
  assert.deepEqual(parseCliArgs(["move", "--user", "a", "--device", "b"]), {
    action: "move",
    user: "a",
    device: "b",
  });
  assert.deepEqual(parseCliArgs(["report", "--user", "a", "--device", "b"]), {
    action: "report",
    user: "a",
    device: "b",
  });
  assert.throws(() => parseCliArgs(["move", "--user", "a"]), {
    message: "--device is required",
  });
  assert.throws(() => parseCliArgs(["--user", "a", "--device", "b"]));
});

test("env を解釈する", () => {
  const ok: Record<string, string> = {
    OWNTRACKS_MQTT_URL: "wss://x",
    OWNTRACKS_MQTT_USERNAME: "u",
    OWNTRACKS_MQTT_PASSWORD: "secret-p",
  };
  assert.deepEqual(parseEnv(ok), {
    mqttUrl: "wss://x",
    username: "u",
    password: "secret-p",
  });
  assert.equal(
    parseEnv({ ...ok, OWNTRACKS_MQTT_URL: "ws://x" }).mqttUrl,
    "ws://x",
  );
  for (const name of Object.keys(ok)) {
    const { [name]: _, ...missing } = ok;
    assert.throws(() => parseEnv(missing), { message: `${name} is not set` });
    assert.throws(() => parseEnv({ ...ok, [name]: undefined }), {
      message: `${name} is not set`,
    });
    assert.throws(() => parseEnv({ ...ok, [name]: "" }), {
      message: `${name} is not set`,
    });
  }
  assert.throws(() => parseEnv({ ...ok, OWNTRACKS_MQTT_URL: "http://x" }), {
    message: "OWNTRACKS_MQTT_URL must start with ws:// or wss://",
  });
});

test("env の検査の文言に password を出さない", () => {
  const env = {
    OWNTRACKS_MQTT_URL: "http://x",
    OWNTRACKS_MQTT_USERNAME: "u",
    OWNTRACKS_MQTT_PASSWORD: "secret-p",
  };
  assert.throws(
    () => parseEnv(env),
    (e: Error) => !e.message.includes("secret-p"),
  );
});

test("接続前に閉じたら CONNACK、後なら PUBACK", () => {
  assert.equal(closedMessage(false), "connection closed before CONNACK");
  assert.equal(closedMessage(true), "connection closed before PUBACK");
});

test("購読者なしの PUBACK だけを検出する", () => {
  assert.equal(isNoSubscribersPuback({ cmd: "puback", reasonCode: 16 }), true);
  assert.equal(isNoSubscribersPuback({ cmd: "puback", reasonCode: 0 }), false);
  assert.equal(isNoSubscribersPuback({ cmd: "puback" }), false);
  assert.equal(isNoSubscribersPuback({ cmd: "pubrec", reasonCode: 16 }), false);
});
