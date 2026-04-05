#!/usr/bin/env bash
set -euo pipefail

# Quick devnet payment smoke test for Annotex
# Requires: curl, jq
#
# Usage:
#   chmod +x backend/scripts/payment-smoke-test.sh
#   API_BASE_URL="http://localhost:5000/api/v1" \
#   CONTRIBUTOR_EMAIL="contributor@example.com" \
#   CONTRIBUTOR_PASSWORD="Password123" \
#   CONTRIBUTOR_WALLET="YourDevnetWalletBase58" \
#   ADMIN_EMAIL="admin@example.com" \
#   ADMIN_PASSWORD="Password123" \
#   DATASET_ID="optional-dataset-id" \
#   POLL_ATTEMPTS="6" \
#   POLL_INTERVAL_SECONDS="5" \
#   backend/scripts/payment-smoke-test.sh
#
# Notes:
# - If no pending payouts exist, script optionally runs /payouts/calculate via admin creds.
# - This script creates a claim request and prints Solana Pay URL/QR data URL.
# - Confirm step will likely remain "pending" until real wallet transfer is performed on devnet.

API_BASE_URL="${API_BASE_URL:-http://localhost:5000/api/v1}"
CONTRIBUTOR_EMAIL="${CONTRIBUTOR_EMAIL:-}"
CONTRIBUTOR_PASSWORD="${CONTRIBUTOR_PASSWORD:-}"
CONTRIBUTOR_WALLET="${CONTRIBUTOR_WALLET:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
DATASET_ID="${DATASET_ID:-}"
POLL_ATTEMPTS="${POLL_ATTEMPTS:-1}"
POLL_INTERVAL_SECONDS="${POLL_INTERVAL_SECONDS:-5}"

need_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: required command '$1' not found"
    exit 1
  fi
}

need_cmd curl
need_cmd jq

if [ -z "$CONTRIBUTOR_EMAIL" ] || [ -z "$CONTRIBUTOR_PASSWORD" ] || [ -z "$CONTRIBUTOR_WALLET" ]; then
  echo "ERROR: set CONTRIBUTOR_EMAIL, CONTRIBUTOR_PASSWORD, CONTRIBUTOR_WALLET"
  exit 1
fi

log() {
  echo "[payment-smoke] $*"
}

post_json() {
  local url="$1"
  local token="$2"
  local body="$3"
  curl -sS -X POST "$url" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $token" \
    -d "$body"
}

get_json() {
  local url="$1"
  local token="$2"
  curl -sS "$url" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $token"
}

login() {
  local email="$1"
  local password="$2"

  local resp
  resp=$(curl -sS -X POST "$API_BASE_URL/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"$password\"}")

  local success
  success=$(echo "$resp" | jq -r '.success // false')
  if [ "$success" != "true" ]; then
    echo "ERROR: login failed for $email"
    echo "$resp" | jq .
    exit 1
  fi

  echo "$resp" | jq -r '.data.accessToken'
}

extract_success() {
  echo "$1" | jq -r '.success // false'
}

extract_message() {
  echo "$1" | jq -r '.message // "(no message)"'
}

extract_claim_status() {
  echo "$1" | jq -r '.data.claimStatus // empty'
}

log "1) Logging in contributor..."
CONTRIBUTOR_TOKEN=$(login "$CONTRIBUTOR_EMAIL" "$CONTRIBUTOR_PASSWORD")
log "Contributor login OK"

log "2) Saving contributor wallet address..."
if [ -z "$CONTRIBUTOR_WALLET" ]; then
  echo "ERROR: contributor wallet is required before creating a claim"
  exit 1
fi

WALLET_RESP=$(post_json "$API_BASE_URL/blockchain/connect-wallet" "$CONTRIBUTOR_TOKEN" "{\"walletAddress\":\"$CONTRIBUTOR_WALLET\"}")
if [ "$(extract_success "$WALLET_RESP")" != "true" ]; then
  echo "ERROR: wallet save failed"
  echo "$WALLET_RESP" | jq .
  exit 1
fi
log "Wallet save OK: $(echo "$WALLET_RESP" | jq -r '.data.walletAddress')"

log "3) Checking contributor pending payouts..."
PENDING_RESP=$(get_json "$API_BASE_URL/payouts/pending" "$CONTRIBUTOR_TOKEN")
if [ "$(extract_success "$PENDING_RESP")" != "true" ]; then
  echo "ERROR: pending payout fetch failed"
  echo "$PENDING_RESP" | jq .
  exit 1
fi

PENDING_COUNT=$(echo "$PENDING_RESP" | jq -r '.data.totalPendingCount // 0')
PENDING_SOL=$(echo "$PENDING_RESP" | jq -r '.data.totalPendingSOL // 0')
log "Pending payouts: count=$PENDING_COUNT amount=${PENDING_SOL} SOL"

if [ "$PENDING_COUNT" = "0" ]; then
  if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
    log "4) No pending payouts. Trying admin payout calculation..."
    ADMIN_TOKEN=$(login "$ADMIN_EMAIL" "$ADMIN_PASSWORD")

    if [ -n "$DATASET_ID" ]; then
      CALC_BODY="{\"datasetId\":\"$DATASET_ID\"}"
    else
      CALC_BODY="{}"
    fi

    CALC_RESP=$(post_json "$API_BASE_URL/payouts/calculate" "$ADMIN_TOKEN" "$CALC_BODY")
    if [ "$(extract_success "$CALC_RESP")" != "true" ]; then
      echo "ERROR: payout calculation failed"
      echo "$CALC_RESP" | jq .
      exit 1
    fi
    log "Payout calculation OK"

    PENDING_RESP=$(get_json "$API_BASE_URL/payouts/pending" "$CONTRIBUTOR_TOKEN")
    PENDING_COUNT=$(echo "$PENDING_RESP" | jq -r '.data.totalPendingCount // 0')
    PENDING_SOL=$(echo "$PENDING_RESP" | jq -r '.data.totalPendingSOL // 0')
    log "Pending payouts after calculate: count=$PENDING_COUNT amount=${PENDING_SOL} SOL"
  fi
fi

if [ "$PENDING_COUNT" = "0" ]; then
  echo "INFO: no pending payouts are available to claim right now"
  echo "Tip: ensure accepted labels exist for this contributor, then rerun the script."
  exit 0
fi

log "5) Creating batch claim request..."
CLAIM_RESP=$(post_json "$API_BASE_URL/payouts/claim" "$CONTRIBUTOR_TOKEN" "{}")
if [ "$(extract_success "$CLAIM_RESP")" != "true" ]; then
  echo "ERROR: claim creation failed"
  echo "$CLAIM_RESP" | jq .
  exit 1
fi

TX_ID=$(echo "$CLAIM_RESP" | jq -r '.data.transactionId')
PAYMENT_URL=$(echo "$CLAIM_RESP" | jq -r '.data.paymentUrl')
AMOUNT_SOL=$(echo "$CLAIM_RESP" | jq -r '.data.amountSOL')
REFERENCE=$(echo "$CLAIM_RESP" | jq -r '.data.reference')
CLAIM_STATUS=$(extract_claim_status "$CLAIM_RESP")
CLAIM_EXPIRES_AT=$(echo "$CLAIM_RESP" | jq -r '.data.claimExpiresAt // empty')

log "Claim created"
log "  transactionId: $TX_ID"
log "  amountSOL: $AMOUNT_SOL"
log "  reference: $REFERENCE"
log "  paymentUrl: $PAYMENT_URL"
if [ -n "$CLAIM_STATUS" ]; then
  log "  claimStatus: $CLAIM_STATUS"
fi
if [ -n "$CLAIM_EXPIRES_AT" ]; then
  log "  claimExpiresAt: $CLAIM_EXPIRES_AT"
fi

echo
log "6) Checking transfer status..."
ATTEMPT=1
while [ "$ATTEMPT" -le "$POLL_ATTEMPTS" ]; do
  CONFIRM_RESP=$(post_json "$API_BASE_URL/blockchain/confirm-transfer" "$CONTRIBUTOR_TOKEN" "{\"transactionId\":\"$TX_ID\"}")
  if [ "$(extract_success "$CONFIRM_RESP")" != "true" ]; then
    echo "ERROR: confirm-transfer call failed"
    echo "$CONFIRM_RESP" | jq .
    exit 1
  fi

  STATUS=$(echo "$CONFIRM_RESP" | jq -r '.data.status // "unknown"')
  REASON=$(echo "$CONFIRM_RESP" | jq -r '.data.reason // empty')
  SIGNATURE=$(echo "$CONFIRM_RESP" | jq -r '.data.signature // empty')
  ERROR_MESSAGE=$(echo "$CONFIRM_RESP" | jq -r '.data.errorMessage // empty')

  log "Attempt $ATTEMPT/$POLL_ATTEMPTS status: $STATUS${REASON:+ ($REASON)}"
  if [ -n "$SIGNATURE" ]; then
    log "Signature: $SIGNATURE"
  fi
  if [ -n "$ERROR_MESSAGE" ]; then
    log "Error: $ERROR_MESSAGE"
  fi

  if [ "$STATUS" = "confirmed" ] || [ "$STATUS" = "failed" ] || [ "$STATUS" = "expired" ]; then
    break
  fi

  if [ "$ATTEMPT" -lt "$POLL_ATTEMPTS" ]; then
    sleep "$POLL_INTERVAL_SECONDS"
  fi

  ATTEMPT=$((ATTEMPT + 1))
done

echo
log "Smoke test completed successfully."
if [ "$STATUS" = "pending" ]; then
  log "If status is still pending, complete payment in wallet using paymentUrl and rerun with higher POLL_ATTEMPTS."
fi
