import { expect, test } from "bun:test";
import { checkOperationDone, parseBodyArg } from "./body.ts";

test("parseBodyArg: JSON オブジェクトの文字列をパースする", () => {
  expect(parseBodyArg('{"foo":"bar"}')).toStrictEqual({ foo: "bar" });
});

test("parseBodyArg: JSON として解釈できない文字列はエラー", () => {
  expect(() => parseBodyArg("not json")).toThrow(/JSON として解釈できない/);
});

test("parseBodyArg: オブジェクトでない JSON (配列・文字列・数値・null) はエラー", () => {
  expect(() => parseBodyArg("[1,2,3]")).toThrow(/JSON オブジェクト/);
  expect(() => parseBodyArg('"str"')).toThrow(/JSON オブジェクト/);
  expect(() => parseBodyArg("123")).toThrow(/JSON オブジェクト/);
  expect(() => parseBodyArg("null")).toThrow(/JSON オブジェクト/);
});

test("checkOperationDone: done が false なら警告メッセージを返す", () => {
  const msg = checkOperationDone('{"done":false}');
  expect(typeof msg).toStrictEqual("string");
});

test("checkOperationDone: done が true なら undefined", () => {
  expect(checkOperationDone('{"done":true}')).toStrictEqual(undefined);
});

test("checkOperationDone: done が true で response があっても undefined (成功)", () => {
  expect(
    checkOperationDone('{"done":true,"response":{"name":"x"}}'),
  ).toStrictEqual(undefined);
});

test("checkOperationDone: error があれば code と message を含む例外 (done の値に関わらず)", () => {
  expect(() =>
    checkOperationDone(
      '{"error":{"code":500,"message":"Internal error encountered.","status":"INTERNAL"}}',
    ),
  ).toThrow(/code=500/);
  expect(() =>
    checkOperationDone(
      '{"error":{"code":500,"message":"Internal error encountered.","status":"INTERNAL"}}',
    ),
  ).toThrow(/Internal error encountered\./);
});

test("checkOperationDone: done フィールドが無ければ undefined", () => {
  expect(checkOperationDone('{"name":"x"}')).toStrictEqual(undefined);
});

test("checkOperationDone: JSON として解釈できない応答は undefined (検査を諦める)", () => {
  expect(checkOperationDone("not json")).toStrictEqual(undefined);
});
