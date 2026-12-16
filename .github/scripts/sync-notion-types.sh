#!/usr/bin/env bash
set -euo pipefail

git fetch --all --prune

upstream_dir=$(mktemp -d)
trap 'rm -rf -- "$upstream_dir"' EXIT
upstream_url=https://codeload.github.com/makenotion/notion-sdk-js/tar.gz/refs/heads/main
curl --fail --silent --show-error --location "$upstream_url" |
  tar -xz -C "$upstream_dir" --strip-components=2 \
    notion-sdk-js-main/src/api-endpoints.ts notion-sdk-js-main/src/api-endpoints

branches="$(git for-each-ref --format='%(refname:short)' refs/remotes/origin | sed -nE 's|^origin/(v[0-9]+)$|\1|p') main"
sync_commit_message="chore(types): sync notion api types"

for branch in $branches; do
  echo "Processing $branch"
  base_ref="origin/$branch"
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
      continue
    fi

    git push --force-with-lease origin "$new_branch"

    pr_title="$sync_commit_message ($branch)"
    existing_pr=$(gh pr list --head "$new_branch" --json number --jq '.[0].number')
    if [[ -n "$existing_pr" ]]; then
      gh pr edit "$existing_pr" --title "$pr_title"
      echo "Updated existing PR #$existing_pr"
    else
      gh pr create \
        --title "$pr_title" \
        --body "Merge this PR to sync the types. A new PR will be created automatically when types are updated." \
        --base "$branch" \
        --head "$new_branch"
    fi
  else
    echo "No changes in $branch"
  fi
done
