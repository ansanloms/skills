# profile (~/.nix-profile/share/agent-skills) から skill を同期する。既定の同期先は ~/.claude/skills。
# 環境変数: AGENT_SKILLS_SRC (同期元)、AGENT_SKILLS_DEST (同期先。省略時は CLAUDE_CONFIG_DIR/skills)、CLAUDE_CONFIG_DIR (同期先の親)。
# 同期先に同名の symlink、または .nix-managed の無い既存のディレクトリやファイルがある skill は、警告を出して飛ばす (exit status は 0)。
# shebang と errexit nounset pipefail は writeShellApplication が付ける。

src_root="${AGENT_SKILLS_SRC:-$HOME/.nix-profile/share/agent-skills}"
dest="${AGENT_SKILLS_DEST:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills}"

# 同期元が無い状態で掃除が走ると、配置済みの skill を全部消してしまう。何も変えずに止める。
if [ ! -d "$src_root" ]; then
  echo "エラー: 同期元が無い: $src_root (AGENT_SKILLS_SRC で同期元を指定するか、既定の profile に skill を入れる)" >&2
  exit 1
fi

# 同期元の直下に skill が 1 つも無ければ、指し先の誤りとみなして何も変えずに止める。誤った先に対する掃除は、印付きの skill を全部消す。
has_skill=0
for f in "$src_root"/*/SKILL.md; do
  if [ -f "$f" ]; then
    has_skill=1
    break
  fi
done
if [ "$has_skill" -eq 0 ]; then
  echo "エラー: 同期元に skill (*/SKILL.md) が 1 つも無い: $src_root (AGENT_SKILLS_SRC の指し先が .../share/agent-skills か確かめる)" >&2
  exit 1
fi

mkdir -p -- "$dest"

# 同期元の dangling symlink のエントリは同期も掃除もされず古いまま残る。無言にしない。
for e in "$src_root"/*; do
  if [ -L "$e" ] && [ ! -e "$e" ]; then
    echo "警告: 同期元のエントリが壊れた symlink のため同期も掃除もしない: $e" >&2
  fi
done

# 同期元の各 skill は store への symlink になりうる。末尾 / を付けて中身を同期する。
# --checksum: store のファイルは mtime が固定で、サイズと mtime の比較では同サイズの変更を取りこぼす。
# --chmod=u+w: store の読み取り専用 mode を引き継ぐと、辞書キャッシュなどを書けない。
# --filter=':- .gitignore': .gitignore に挙げたもの (実行時に作る node_modules やキャッシュ) は送らず、同期先にあっても消さず上書きもしない。
#   `:-` は全行を除外として読むので、! による否定や force-add で再包含したファイルは届かない。
#   .gitignore の各行は rsync の除外パターンとして読むので、gitignore と解釈が一致しない場合がある (エスケープ、末尾の空白など)。
# --delete-after (--delete を含意): 削除の判定は配置先の .gitignore を読む。転送を終えて新しい .gitignore を置いてから削除し、配置先に無い・古い場合でも同期元の .gitignore で判定させる。
for src in "$src_root"/*/; do
  [ -d "$src" ] || continue
  name="$(basename -- "$src")"
  target="$dest/$name"
  # symlink の先や印の無い既存物へ rsync --delete-after をかけると、中身を消して印を付けてしまう。
  if [ -L "$target" ]; then
    echo "警告: 同期先が symlink のため飛ばす: $target" >&2
    continue
  fi
  if [ -e "$target" ] && { [ ! -d "$target" ] || [ ! -f "$target/.nix-managed" ]; }; then
    echo "警告: 同期先に .nix-managed の無い既存物があるため飛ばす: $target" >&2
    continue
  fi
  # 初回の rsync が印を置く前に中断すると、印の無いディレクトリが残って以後ずっと飛ばされる。先に印を置く (同期元にも印があるので --delete-after では消えない)。
  if [ ! -e "$target" ]; then
    mkdir -p -- "$target"
    : > "$target/.nix-managed"
  fi
  rsync -a --checksum --delete-after --chmod=u+w --filter=':- .gitignore' -- "$src" "$dest/$name/"
done

# 同期元に無くなった skill の掃除。配置先の直下のディレクトリ (symlink は辿らない) のうち、
# .nix-managed を持つものだけが対象。印の無いディレクトリには触れない。
# 同期元の dangling symlink は「無い」とみなさない (-e は先が無いと偽になるので -L も見る)。
while IFS= read -r -d "" dir; do
  name="$(basename -- "$dir")"
  if [ -f "$dir/.nix-managed" ] && [ ! -e "$src_root/$name" ] && [ ! -L "$src_root/$name" ]; then
    rm -rf -- "${dest:?}/${name:?}"
  fi
done < <(find "$dest" -mindepth 1 -maxdepth 1 -type d -print0)
