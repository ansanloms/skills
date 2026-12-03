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
# 流れ: 同期元を空の段取り先 (stage) へ集め、stage と前回の目録 (.nix-manifest) の差分だけを同期先から消し、stage を同期先へ反映して目録を書き換える。
#   削除は目録の差分だけで決め、同期先の .gitignore に依存しない。実行時に作られた物 (node_modules 等) は目録に載らないので触らない。ただし同じパスに同期元が配布物を置くと上書きし、配布物のディレクトリがファイルまたは symlink に変わると、そのディレクトリを中身ごと消す。
# 段取りの rsync:
#   --chmod=u+w: store の読み取り専用 mode を引き継ぐと、辞書キャッシュなどを書けない。
#   --filter=':- .gitignore': .gitignore に挙げたものは段取りで落とすので送らない。受信側は空なので、同期先の .gitignore は判定に関わらない。
#     `:-` は全行を除外として読むので、! による否定や force-add で再包含したファイルは届かない。
#     .gitignore の各行は rsync の除外パターンとして読むので、gitignore と解釈が一致しない場合がある (エスケープ、末尾の空白など)。
#   --exclude='/.nix-manifest': 目録は同期元のものを使わない。
# 反映の rsync (--delete なし): --checksum は、store のファイルは mtime が固定で、サイズと mtime の比較では同サイズの変更を取りこぼすため。--force はディレクトリがファイルまたは symlink に変わる場合に、空でないディレクトリを置き換えるため。
# 目録 (.nix-manifest): 配った物の相対パスを NUL 区切りで並べた一覧。反映の後に書く。
#   空でなくて消せなかったディレクトリは新目録に残し、次回の同期で再び消すのを試みる。
#   削除と反映の間で止まっても旧目録が残るので、次回の差分で消える。反映と目録の書き込みの間で止まっても、失う物は無い。
# 目録の無い同期先 (旧版で配った同期先、新規に作った同期先) は、初回だけ従来の --delete-after で消す。この場合の削除の判定は同期先の .gitignore を読む。
#   転送を終えて新しい .gitignore を置いてから削除するので、同期先に無い・古い場合でも同期元の .gitignore で判定される。
stage_root="$(mktemp -d)"
trap 'rm -rf -- "$stage_root"' EXIT

for src in "$src_root"/*/; do
  [ -d "$src" ] || continue
  name="$(basename -- "$src")"
  target="$dest/$name"
  # symlink の先や印の無い既存物へ rsync をかけると、中身を消して印を付けてしまう。
  if [ -L "$target" ]; then
    echo "警告: 同期先が symlink のため飛ばす: $target" >&2
    continue
  fi
  if [ -e "$target" ] && { [ ! -d "$target" ] || [ ! -f "$target/.nix-managed" ]; }; then
    echo "警告: 同期先に .nix-managed の無い既存物があるため飛ばす: $target" >&2
    continue
  fi
  # 初回の rsync が印を置く前に中断すると、印の無いディレクトリが残って以後ずっと飛ばされる。先に印を置く (同期元にも印があるので消えない)。
  if [ ! -e "$target" ]; then
    mkdir -p -- "$target"
    : > "$target/.nix-managed"
  fi

  stage="$stage_root/stage/$name"
  manifest="$stage_root/manifests/$name"
  kept="$stage_root/kept/$name"
  mkdir -p -- "$stage" "$stage_root/manifests" "$stage_root/kept"
  : > "$kept"
  rsync -a --chmod=u+w --filter=':- .gitignore' --exclude='/.nix-manifest' -- "$src" "$stage/"
  find "$stage" -mindepth 1 -printf '%P\0' | LC_ALL=C sort -z > "$manifest"

  if [ -f "$target/.nix-manifest" ]; then
    # 旧目録にあり新目録に無い物を、深い物から消す。
    while IFS= read -r -d "" rel; do
      case "$rel" in
        "" | /* | .nix-managed | .nix-manifest) continue ;;
      esac
      case "/$rel/" in
        */../*) continue ;;
      esac
      # 親の構成要素に symlink があれば、同期先の外を消しかねない。
      rest=""
      if [[ "$rel" == */* ]]; then
        rest="${rel%/*}"
      fi
      cur="$target"
      unsafe=0
      while [ -n "$rest" ]; do
        cur="$cur/${rest%%/*}"
        if [ -L "$cur" ]; then
          unsafe=1
          break
        fi
        if [[ "$rest" == */* ]]; then
          rest="${rest#*/}"
        else
          rest=""
        fi
      done
      [ "$unsafe" -eq 0 ] || continue
      full="$target/$rel"
      if [ -L "$full" ] || { [ -e "$full" ] && [ ! -d "$full" ]; }; then
        rm -f -- "$full"
      elif [ -d "$full" ]; then
        # 空でなければ実行時の物が入っているので、黙って残し、次回のために目録へ残す。
        rmdir -- "$full" 2> /dev/null || printf '%s\0' "$rel" >> "$kept"
      fi
    done < <(LC_ALL=C comm -z -23 <(LC_ALL=C sort -z "$target/.nix-manifest") "$manifest" | LC_ALL=C sort -zr)
    rsync -a --checksum --force -- "$stage/" "$target/"
  else
    rsync -a --checksum --delete-after --filter=':- .gitignore' -- "$stage/" "$target/"
  fi

  LC_ALL=C sort -zu "$manifest" "$kept" > "$target/.nix-manifest.tmp"
  mv -f -- "$target/.nix-manifest.tmp" "$target/.nix-manifest"
  rm -rf -- "$stage" "$manifest" "$kept"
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
