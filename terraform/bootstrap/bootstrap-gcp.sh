#!/usr/bin/env bash
# One-time setup, run by the owner before the first Terraform plan.
#
# Creates the identity that HCP Terraform uses to manage the Google Cloud project:
# a workload identity pool that trusts tokens from HCP Terraform, and a service
# account that runs can impersonate. Terraform cannot create the identity it
# runs as, so this lives outside it. Everything created here is free.
#
# Usage: terraform/bootstrap/bootstrap-gcp.sh
# Safe to run again: existing resources are left as they are.

set -euo pipefail

HCP_ORGANIZATION="otiums"
HCP_WORKSPACE="idle-moments"
PROJECT_ID="otiums-idle-moments"
POOL_ID="hcp-terraform"
PROVIDER_ID="hcp-terraform"
SERVICE_ACCOUNT_ID="terraform"
SERVICE_ACCOUNT_EMAIL="${SERVICE_ACCOUNT_ID}@${PROJECT_ID}.iam.gserviceaccount.com"

# What Terraform manages in this project. Grants are on the project because
# Terraform creates the resources they cover.
ROLES=(
  roles/artifactregistry.admin
  roles/iam.serviceAccountAdmin
  roles/iam.serviceAccountUser
  roles/iam.workloadIdentityPoolAdmin
  roles/run.admin
  roles/secretmanager.admin
  roles/serviceusage.serviceUsageAdmin
)

# Bill API quota to this project, not to the shared gcloud client project,
# whose quota other users can exhaust.
gcp() { gcloud --project "$PROJECT_ID" --billing-project "$PROJECT_ID" --quiet "$@"; }

echo "Enabling the APIs that workload identity federation needs"
gcp services enable \
  cloudresourcemanager.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  serviceusage.googleapis.com \
  sts.googleapis.com

PROJECT_NUMBER="$(gcp projects describe "$PROJECT_ID" --format='value(projectNumber)')"
POOL_NAME="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}"

if gcp iam workload-identity-pools describe "$POOL_ID" --location global >/dev/null 2>&1; then
  echo "Workload identity pool ${POOL_ID} already exists"
else
  echo "Creating workload identity pool ${POOL_ID}"
  gcp iam workload-identity-pools create "$POOL_ID" \
    --location global \
    --display-name "HCP Terraform"
fi

if gcp iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --location global --workload-identity-pool "$POOL_ID" >/dev/null 2>&1; then
  echo "Provider ${PROVIDER_ID} already exists"
else
  echo "Creating provider ${PROVIDER_ID}, limited to ${HCP_ORGANIZATION}/${HCP_WORKSPACE}"
  gcp iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --location global \
    --workload-identity-pool "$POOL_ID" \
    --display-name "HCP Terraform" \
    --issuer-uri "https://app.terraform.io" \
    --attribute-mapping "google.subject=assertion.sub,attribute.terraform_organization_name=assertion.terraform_organization_name,attribute.terraform_workspace_name=assertion.terraform_workspace_name" \
    --attribute-condition "assertion.terraform_organization_name == '${HCP_ORGANIZATION}' && assertion.terraform_workspace_name == '${HCP_WORKSPACE}'"
fi

if gcp iam service-accounts describe "$SERVICE_ACCOUNT_EMAIL" >/dev/null 2>&1; then
  echo "Service account ${SERVICE_ACCOUNT_EMAIL} already exists"
else
  echo "Creating service account ${SERVICE_ACCOUNT_EMAIL}"
  gcp iam service-accounts create "$SERVICE_ACCOUNT_ID" --display-name "HCP Terraform"
fi

echo "Letting runs of the ${HCP_WORKSPACE} workspace impersonate the service account"
gcp iam service-accounts add-iam-policy-binding "$SERVICE_ACCOUNT_EMAIL" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/${POOL_NAME}/attribute.terraform_workspace_name/${HCP_WORKSPACE}" \
  >/dev/null

for role in "${ROLES[@]}"; do
  echo "Granting ${role}"
  gcp projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:${SERVICE_ACCOUNT_EMAIL}" \
    --role "$role" \
    --condition None \
    >/dev/null
done

cat <<SUMMARY

Done. Add these environment variables to the HCP Terraform workspace
${HCP_ORGANIZATION}/${HCP_WORKSPACE} (category "Environment variable", not sensitive):

  TFC_GCP_PROVIDER_AUTH              = true
  TFC_GCP_RUN_SERVICE_ACCOUNT_EMAIL  = ${SERVICE_ACCOUNT_EMAIL}
  TFC_GCP_WORKLOAD_PROVIDER_NAME     = ${POOL_NAME}/providers/${PROVIDER_ID}
SUMMARY
