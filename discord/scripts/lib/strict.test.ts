import { test } from "node:test";
import assert from "node:assert/strict";
import { findUnknownOption } from "./strict.ts";

const subs = {
  send: { args: { channel: {}, content: {}, replyTo: {}, contentFile: {} } },
  me: {},
};

test("定義済みオプションは通す (kebab / = 形式 / help)", () => {
  assert.equal(
    findUnknownOption(
      ["send", "--channel", "1", "--content=a", "--reply-to", "5", "--help"],
      subs,
    ),
    undefined,
  );
  assert.equal(
    findUnknownOption(["send", "--content-file", "-"], subs),
    undefined,
  );
  assert.equal(findUnknownOption(["me", "--version", "-h"], subs), undefined);
});

test("camelCase の綴りや誤字は未知として返す", () => {
  assert.equal(
    findUnknownOption(["send", "--replyTo", "5"], subs),
    "--replyTo",
  );
  assert.equal(findUnknownOption(["send", "--mesage=x"], subs), "--mesage");
  assert.equal(findUnknownOption(["me", "--channel", "1"], subs), "--channel");
  assert.equal(findUnknownOption(["send", "-x"], subs), "-x");
});

test("値は検査しない。-- 以降・未知のサブコマンド・サブコマンド無しは対象外", () => {
  assert.equal(
    findUnknownOption(["send", "--content", "a b"], subs),
    undefined,
  );
  assert.equal(findUnknownOption(["send", "--", "--zzz"], subs), undefined);
  assert.equal(findUnknownOption(["nope", "--zzz"], subs), undefined);
  assert.equal(findUnknownOption(["--help"], subs), undefined);
});

test("Object.prototype のキーはサブコマンドとして扱わない", () => {
  assert.equal(findUnknownOption(["toString", "--zzz"], subs), undefined);
  assert.equal(findUnknownOption(["constructor", "--zzz"], subs), undefined);
});
