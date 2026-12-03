# nix で取り込む

nix で skill を取り込む場合は、このリポジトリの [`nix/`](../nix/) を使う。このリポジトリは flake ではないので、`flake = false` の input として持つ。

```nix
inputs.skills-ansanloms = {
  url = "github:ansanloms/skills";
  flake = false;
};
```

`nix/agent-skills.nix` は `callPackage` で読む。`sources` には input 名からソースへの attrset を渡す。次は overlay で読む例。

```nix
final: prev: {
  inherit (final.callPackage "${inputs.skills-ansanloms}/nix/agent-skills.nix" {
    sources = { inherit (inputs) skills-ansanloms; };
  }) agent-skill agent-skills-sync;
}
```

返り値は `{ agent-skill, agent-skills-sync }`。入れる skill は `agent-skill "<input 名>" "<path>"` で 1 件ずつ宣言し、profile やパッケージ一覧に足す。skill 名は path の basename になる。取り出し元に `SKILL.md` が無いと build が失敗する。skill 名が同じで取得元 (`<input>:<path>`) が異なる skill を一緒に入れると、優先度を揃えた通常の buildEnv や profile では build が失敗する。優先度に差がある場合や `ignoreCollisions = true` の buildEnv では、片方が黙って勝つ。basename が空・`.`・`..` になる path (リポジトリ直下の `.` など) は渡せない。

```nix
home.packages = [
  pkgs.agent-skills-sync
  (pkgs.agent-skill "skills-ansanloms" "adr")
  (pkgs.agent-skill "skills-ansanloms" "worktree")
];
```

## 同期

skill は store の中にあるので、`agent-skills-sync` で同期先へコピーする。既定は、同期元が `~/.nix-profile/share/agent-skills`、同期先が `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills`。profile が `~/.nix-profile` とは別の場所にある構成では、`AGENT_SKILLS_SRC` でその profile の `share/agent-skills` を指定する。

```sh
agent-skills-sync
```

`nix build` の結果を同期元にしたり、Claude の config dir ではない場所へ同期したりするときは、`AGENT_SKILLS_SRC` と `AGENT_SKILLS_DEST` で指定する。

```sh
AGENT_SKILLS_SRC=result/share/agent-skills AGENT_SKILLS_DEST=data/workspace/.claude/skills agent-skills-sync
```

- 同期元が無いとき、または同期元の直下に skill (`*/SKILL.md`) が 1 つも無いときは、何も変えずに exit 1 で止まる。
- 同期先に同名の symlink、または `.nix-managed` の無い既存のディレクトリやファイルがある skill は、警告を出して飛ばす。exit status は 0 のまま。
- `.nix-managed` を持つディレクトリだけを掃除対象にする。同期元から消えた skill でも、印の無いディレクトリは消さない。
- `.gitignore` に挙げたもの (実行時に作る `node_modules` やキャッシュ) は同期で送らない。`!` による否定や force-add で再包含したファイルは届かない。`.gitignore` の各行は rsync の除外パターンとして読むので、gitignore と解釈が一致しない場合がある。
- 同期先で消すのは、以前の同期で届けた物 (`.nix-manifest` に記録) のうち同期元から無くなった物だけで、実行時に作った物は消さない。ただし、実行時に作った物と同じパスに同期元が配布物を置くと上書きし、配布物のディレクトリがファイルまたは symlink に変わると、そのディレクトリを中身ごと消す。`.nix-manifest` の無い同期先では、初回だけ同期先の `.gitignore` に挙げた物を残して同期元に無い物を消す。
- 実行時の依存 (`scripts/node_modules`) は入れない。skill 側で用意する。
