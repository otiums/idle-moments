# Bootstrap: let HCP Terraform manage Google Cloud

Terraform runs in HCP Terraform and authenticates to Google Cloud with
[dynamic provider credentials](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/dynamic-provider-credentials/gcp-configuration):
every run gets a short-lived token. There is no service account key.

Terraform cannot create the identity it runs as, so the owner creates it once
with `bootstrap-gcp.sh`. It creates, in `otiums-idle-moments`:

- the workload identity pool `hcp-terraform`, with an OIDC provider that only
  trusts runs of the `idle-moments` workspace of our HCP Terraform organization;
- the service account `terraform`, with the roles needed for what
  `terraform/` manages (Cloud Run, Artifact Registry, service accounts,
  workload identity pools, enabled APIs).

All of it is free.

## Steps

1. Use the gcloud configuration of this project and sign in as the owner:

   ```sh
   gcloud config configurations activate idle-moments
   ```

2. Run the script with the name of the HCP Terraform organization. It can be
   run again safely.

   ```sh
   terraform/bootstrap/bootstrap-gcp.sh <hcp-organization>
   ```

3. In HCP Terraform, add the three environment variables the script prints
   to the `idle-moments` workspace. `terraform init` in `terraform/` creates
   the workspace if it does not exist yet.

4. Check that a plan runs: `make terraform-plan`.
