#!/usr/bin/env bash
set -euo pipefail

branch=${1:-main}
if [[ "$branch" != main && ! "$branch" =~ ^v[1-9][0-9]*$ ]]; then
  echo "Expected main or a release branch such as v6, got: $branch" >&2
  exit 1
fi

git fetch --all --prune
base_ref="refs/remotes/origin/$branch"
if ! git show-ref --verify --quiet "$base_ref"; then
  echo "Branch $branch does not exist on origin" >&2
  exit 1
fi

upstream_dir=$(mktemp -d)
trap 'rm -rf -- "$upstream_dir"' EXIT
upstream_url=https://codeload.github.com/makenotion/notion-sdk-js/tar.gz/refs/heads/main
curl --fail --silent --show-error --location "$upstream_url" |
  tar -xz -C "$upstream_dir" --strip-components=2 \
    notion-sdk-js-main/src/api-endpoints.ts notion-sdk-js-main/src/api-endpoints

sync_commit_message="chore(types): sync notion api types"

echo "Processing $branch"
new_branch="sync-notion-types-${branch}"
previous_ref="refs/remotes/origin/$new_branch"
git checkout -B "$new_branch" "$base_ref" --force
git clean -fd

mkdir -p src/notion-types
for file in src/notion-types/*.ts; do
  [[ -e "$file" ]] || continue
  if [[ "${file##*/}" != index.ts && ! -f "$upstream_dir/api-endpoints/${file##*/}" ]]; then
    rm -- "$file"
  fi
done

for file in "$upstream_dir/api-endpoints.ts" "$upstream_dir"/api-endpoints/*.ts; do
  out_file="src/notion-types/${file##*/}"
  if [[ "$file" == "$upstream_dir/api-endpoints.ts" ]]; then
    out_file=src/notion-types/index.ts
  fi
  {
    cat <<'EOF'
// NOTE: This file is vendored from @notionhq/client.
// Licensed under MIT (https://github.com/makenotion/notion-sdk-js/blob/main/LICENSE).


EOF
    sed -E 's|( from "\./)api-endpoints/|\1|; s|( from "\./[a-z0-9/-]+)"$|\1.js"|' "$file"
  } > "$out_file"
  echo "synced $out_file"
done

if [[ -f src/notion-types.ts ]]; then
  rm -- src/notion-types.ts
  { git grep -lzF '/notion-types.js' -- src || [[ $? == 1 ]]; } |
    xargs -0 -r sed -i -E 's|(/notion-types)\.js(["\x27])|\1/index.js\2|g'
fi

if [[ -n $(git status --porcelain) ]]; then
  git add -A -- src
  git commit -m "$sync_commit_message"

  mkdir -p .changeset
  changeset_file=".changeset/sync-notion-types.md"
  if [[ ! -f "$changeset_file" ]]; then
    cat <<EOF > "$changeset_file"
---
"notion-api-wrapper": minor
---

Sync Notion types
EOF
    git add "$changeset_file"
    git commit -m "docs(changeset): sync notion types"
  fi

  if git merge-base --is-ancestor "$base_ref" "$previous_ref" 2>/dev/null &&
    git diff --quiet "$previous_ref" HEAD &&
    [[ $(git log --format=%s "$base_ref..$previous_ref") == "$(git log --format=%s "$base_ref..HEAD")" ]]; then
    echo "No changes in $branch"
    exit 0
  fi

  git push --force-with-lease origin "$new_branch"

  pr_title="[$branch] $sync_commit_message"
  existing_pr=$(gh pr list --base "$branch" --head "$new_branch" --json number --jq '.[0].number')
  if [[ -n "$existing_pr" ]]; then
    gh pr edit "$existing_pr" --title "$pr_title"
    echo "Updated existing PR #$existing_pr"
  else
    gh pr create \
      --title "$pr_title" \
      --body $'_Written with AI._\n\nSync the vendored Notion API types and add a changeset for the update.' \
      --base "$branch" \
      --head "$new_branch"
  fi
else
  echo "No changes in $branch"
fi
