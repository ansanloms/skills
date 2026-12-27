import { expect, spyOn, test } from "bun:test";
import { checkOperationDone, parseBodyArg, printOperation } from "./body.ts";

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

/** printOperation を実行し、stdout・stderr へ出した内容を呼び出し順に返す。 */
function capturePrint(text: string): [string, unknown][] {
  const calls: [string, unknown][] = [];
  const log = spyOn(console, "log").mockImplementation((v) => {
    calls.push(["log", v]);
  });
  const error = spyOn(console, "error").mockImplementation((v) => {
    calls.push(["error", v]);
  });
  try {
    printOperation(text);
  } catch (e) {
    calls.push(["throw", (e as Error).message]);
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
  return calls;
}

test("printOperation: 本文を出力し、done が false なら警告を足す", () => {
  expect(capturePrint('{"done":true}')).toStrictEqual([
    ["log", '{"done":true}'],
  ]);
  expect(capturePrint('{"done":false}')).toStrictEqual([
    ["log", '{"done":false}'],
    ["error", "応答の done が false (処理が未完了の可能性がある)"],
  ]);
});

test("printOperation: error があれば本文を出力してから例外", () => {
  const text = '{"error":{"code":3,"message":"bad"}}';
  expect(capturePrint(text)).toStrictEqual([
    ["log", text],
    ["throw", "応答の error: code=3 message=bad"],
  ]);
});
