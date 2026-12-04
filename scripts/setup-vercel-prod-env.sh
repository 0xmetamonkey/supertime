#!/usr/bin/env bash
#
# Provision the Supertime Vercel PRODUCTION environment with the variables
# that the deployed app needs but that were never added to the project.
#
# Why this exists
# ---------------
# supertime.wtf is currently deployed against:
#   * a Clerk DEVELOPMENT instance (pk_test_..., max 100 users, strict rate limits)
#   * NO TURN relay      (/api/turn answers with providers: ["stun-only"])
# Both are hard blockers for SuperTalks and neither can be fixed in code.
#
# Usage
# -----
#   export VERCEL_TOKEN=<your vercel token>   # https://vercel.com/account/tokens
#   bash scripts/setup-vercel-prod-env.sh
#
# Optional flags:
#   --dry-run   print what would be pushed, change nothing
#   --print     print the resolved values (for pasting into the Vercel dashboard)
#               NOTE: this writes secrets to your terminal, not to this chat log.
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/.env.local"
DRY_RUN="${1:-}"
PRINT_ONLY=0
if [ "$DRY_RUN" = "--print" ]; then PRINT_ONLY=1; DRY_RUN=""; fi

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found." >&2
  exit 1
fi

if [ "$DRY_RUN" != "--dry-run" ] && [ "$PRINT_ONLY" != "1" ] && [ -z "${VERCEL_TOKEN:-}" ]; then
  echo "ERROR: VERCEL_TOKEN is not set." >&2
  echo "       Create one at https://vercel.com/account/tokens" >&2
  exit 1
fi

# read_env <name> [mode]
#   mode "active"  -> key must be uncommented (value after '=')
#   mode "comment" -> key may be commented out; returns the value either way
read_env() {
  local name="$1" mode="${2:-active}"
  local line
  line="$(grep -E "^[[:space:]]*#?[[:space:]]*${name}=" "$ENV_FILE" | head -n1 || true)"
  [ -z "$line" ] && return 1
  line="${line#\#}"
  line="${line# }"
  line="${line#${name}=}"
  # strip surrounding quotes / trailing whitespace
  line="$(printf '%s' "$line" | sed -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"
  [ -z "$line" ] && return 1
  if [ "$mode" = "active" ]; then
    # active mode must not come from a commented line
    if grep -qE "^[[:space:]]*#[[:space:]]*${name}=" "$ENV_FILE"; then
      local raw
      raw="$(grep -E "^[[:space:]]*#?[[:space:]]*${name}=" "$ENV_FILE" | head -n1)"
      case "$raw" in \#*) return 1;; esac
    fi
  fi
  printf '%s' "$line"
}

# The signalling server that Supertalks talks to.
SIGNALING_URL="https://roulette-signaling-production.up.railway.app"

# name | source-mode | sensitive? | note
SPECS=(
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY|comment|no|Clerk PRODUCTION publishable key (pk_live_)"
  "CLERK_SECRET_KEY|comment|yes|Clerk PRODUCTION secret key (sk_live_)"
  "NEXT_PUBLIC_RAZORPAY_KEY_ID|active|no|Razorpay PRODUCTION key id (rzp_live_) — every payment route reads this name"
  "RAZORPAY_KEY_ID|active|no|Same key id under the name CLAUDE.md documents, so either one works"
  "RAZORPAY_KEY_SECRET|active|yes|Razorpay PRODUCTION secret key"
  "CLOUDFLARE_TURN_TOKEN_ID|active|yes|Cloudflare Realtime TURN key id"
  "CLOUDFLARE_TURN_API_TOKEN|active|yes|Cloudflare Realtime TURN API token"
  "NEXT_PUBLIC_ROULETTE_SOCKET_URL|active|no|Socket.IO signalling endpoint (client)"
  "ROULETTE_SOCKET_URL|active|no|Socket.IO signalling endpoint (server, /api/roulette/online)"
)

echo "Supertime - Vercel production env provisioning"
echo "Project: supertime (linked via .vercel/project.json)"
echo

FAILED=0
for spec in "${SPECS[@]}"; do
  IFS='|' read -r name mode sensitive note <<< "$spec"

  if [ "$name" = "NEXT_PUBLIC_ROULETTE_SOCKET_URL" ] || [ "$name" = "ROULETTE_SOCKET_URL" ]; then
    value="$SIGNALING_URL"
  else
    if ! value="$(read_env "$name" "$mode")"; then
      echo "  SKIP  $name - not found in .env.local ($note)"
      FAILED=1
      continue
    fi
  fi

  # Sanity check the value before pushing it.
  case "$name" in
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
      case "$value" in pk_live_*) ;; *) echo "  ERROR $name is not a pk_live_ key (got ${value:0:10}...)" >&2; FAILED=1; continue;; esac ;;
    CLERK_SECRET_KEY)
      case "$value" in sk_live_*) ;; *) echo "  ERROR $name is not an sk_live_ key (got ${value:0:10}...)" >&2; FAILED=1; continue;; esac ;;
    NEXT_PUBLIC_RAZORPAY_KEY_ID|RAZORPAY_KEY_ID)
      # A test key id pushed to production is worse than none: Razorpay opens a
      # fake checkout, the order verifies against test credentials, and the
      # customer thinks they paid.
      case "$value" in rzp_live_*) ;; *) echo "  ERROR $name is not an rzp_live_ key id (got ${value:0:10}...) - .env.local holds a test key, replace it for production" >&2; FAILED=1; continue;; esac ;;
  esac

  if [ "$PRINT_ONLY" = "1" ]; then
    printf '%s=%s\n' "$name" "$value"
    continue
  fi

  if [ "$DRY_RUN" = "--dry-run" ]; then
    echo "  WOULD SET  $name  ($note)"
    continue
  fi

  flags="--force --yes"
  [ "$sensitive" = "yes" ] && flags="$flags --sensitive"

  if printf '%s' "$value" | (cd "$ROOT" && npx --yes vercel env add "$name" production $flags >/dev/null 2>&1); then
    echo "  SET       $name  ($note)"
  else
    echo "  FAILED    $name" >&2
    FAILED=1
  fi
done

echo
if [ "$PRINT_ONLY" = "1" ]; then
  echo "# Copy each line above into Vercel -> supertime -> Settings -> Environment Variables"
  echo "# Scope: Production. Mark the two secret values as 'Sensitive'."
  exit 0
fi

if [ "$DRY_RUN" = "--dry-run" ]; then
  echo "Dry run complete. Re-run without --dry-run to apply."
  exit 0
fi

echo "Next step: NEXT_PUBLIC_* values are inlined at BUILD time."
echo "  npx vercel --prod            # or: trigger a redeploy from the Vercel dashboard"
echo
echo "Then verify:"
echo "  curl -s https://supertime.wtf/api/turn | jq '.providers'   # expect [\"cloudflare\"]"
echo "  curl -s https://supertime.wtf/api/roulette/online | jq '.'  # expect count > 0"
echo
if [ "$FAILED" = "1" ]; then
  echo "WARNING: some variables were not applied. See messages above." >&2
  exit 1
fi
