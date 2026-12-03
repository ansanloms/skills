import type { RequestData } from "@discordjs/rest";
import type { RestLike } from "./client.ts";

/** テスト用の REST。呼び出しを記録し、route ごとに応答を返す (ネットワークには出ない)。 */
export type Call = {
  method: "get" | "post" | "put" | "patch" | "delete";
  route: string;
  options: RequestData | undefined;
};

export function fakeRest(responses: Record<string, unknown> = {}): {
  rest: RestLike;
  calls: Call[];
} {
  const calls: Call[] = [];
  const make =
    (method: Call["method"]) =>
    async (route: string, options?: RequestData): Promise<unknown> => {
      calls.push({ method, route, options });
      const key = `${method.toUpperCase()} ${route}`;
      return key in responses ? responses[key] : { ok: key };
    };
  return {
    rest: {
      get: make("get"),
      post: make("post"),
      put: make("put"),
      patch: make("patch"),
      delete: make("delete"),
    },
    calls,
  };
}
