import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { startCommand } from "./command.ts";

test("startCommand: scripts の絶対パスで起動コマンドを組み立てる", () => {
  const dir = resolve(import.meta.dirname, "..");
  expect(startCommand("auth")).toStrictEqual(`bun --cwd="${dir}" cli/auth.ts`);
});
