#!/usr/bin/env bash
# Used by the deploy workflow. When a push to main changes terraform/, HCP
# Terraform plans and applies it on its own, through its GitHub integration.
# This script waits for that apply, so the API never ships before the
# infrastructure it needs, then writes the Terraform outputs the deploy uses
# to $GITHUB_OUTPUT (standard output when run elsewhere).
#
# Environment:
#   TF_API_TOKEN   HCP Terraform team token
#   COMMIT_SHA     the commit that was pushed
#   WAIT_FOR_RUN   "true" when the push changed terraform/, else "false"

set -euo pipefail

: "${TF_API_TOKEN:?}" "${COMMIT_SHA:?}" "${WAIT_FOR_RUN:?}"

ORGANIZATION="otiums"
WORKSPACE="idle-moments"
API="${HCP_TERRAFORM_API:-https://app.terraform.io/api/v2}"
POLL_SECONDS="${POLL_SECONDS:-10}"
RUN_START_TIMEOUT="${RUN_START_TIMEOUT:-300}"     # a run starts seconds after the push
RUN_FINISH_TIMEOUT="${RUN_FINISH_TIMEOUT:-1800}" # a plan and apply takes a few minutes

api() {
  curl --fail --silent --show-error \
    --header "Authorization: Bearer ${TF_API_TOKEN}" \
    --header "Content-Type: application/vnd.api+json" \
    "${API}$1"
}

workspace_id="$(api "/organizations/${ORGANIZATION}/workspaces/${WORKSPACE}" | jq -r '.data.id')"

if [ "$WAIT_FOR_RUN" = "true" ]; then
  echo "Waiting for HCP Terraform to start the run of ${COMMIT_SHA}"
  run_id=""
  deadline=$((SECONDS + RUN_START_TIMEOUT))
  until [ -n "$run_id" ]; do
    # Newest first; speculative plans of pull requests are not listed.
    run_id="$(api "/workspaces/${workspace_id}/runs?search%5Bcommit%5D=${COMMIT_SHA}&page%5Bsize%5D=1" |
      jq -r '.data[0].id // empty')"
    if [ -z "$run_id" ]; then
      if [ "$SECONDS" -ge "$deadline" ]; then
        echo "HCP Terraform started no run for ${COMMIT_SHA}." >&2
        exit 1
      fi
      sleep "$POLL_SECONDS"
    fi
  done
  echo "Run: https://app.terraform.io/app/${ORGANIZATION}/${WORKSPACE}/runs/${run_id}"

  deadline=$((SECONDS + RUN_FINISH_TIMEOUT))
  last_status=""
  while true; do
    status="$(api "/runs/${run_id}" | jq -r '.data.attributes.status')"
    if [ "$status" != "$last_status" ]; then
      echo "Status: ${status}"
      last_status="$status"
    fi
    case "$status" in
      applied | planned_and_finished)
        break
        ;;
      errored | discarded | canceled | force_canceled | policy_soft_failed)
        echo "The run ended without applying (${status}): not deploying." >&2
        exit 1
        ;;
    esac
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "The run did not finish in time (last status: ${status})." >&2
      exit 1
    fi
    sleep "$POLL_SECONDS"
  done
fi

# Right after an apply the outputs may still be processing (HTTP 503).
outputs=""
for _ in $(seq 1 30); do
  if outputs="$(api "/workspaces/${workspace_id}/current-state-version-outputs" 2>/dev/null)"; then
    break
  fi
  outputs=""
  sleep "$POLL_SECONDS"
done
if [ -z "$outputs" ]; then
  echo "Could not read the Terraform outputs of ${WORKSPACE}." >&2
  exit 1
fi

output() {
  jq -r --arg name "$1" '.data[] | select(.attributes.name == $name) | .attributes.value // empty' <<<"$outputs"
}
provider="$(output github_workload_identity_provider)"
service_account="$(output github_deployer_service_account)"
if [ -z "$provider" ] || [ -z "$service_account" ]; then
  echo "The Terraform outputs the deploy needs are missing." >&2
  exit 1
fi

{
  echo "workload_identity_provider=${provider}"
  echo "deployer_service_account=${service_account}"
} >>"${GITHUB_OUTPUT:-/dev/stdout}"
