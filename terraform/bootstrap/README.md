# Bootstrap: let HCP Terraform manage Google Cloud

Terraform runs in HCP Terraform and authenticates to Google Cloud with
[dynamic provider credentials](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/dynamic-provider-credentials/gcp-configuration):
every run gets a short-lived token. There is no service account key.

Terraform cannot create the identity it runs as, so the owner creates it once
with `bootstrap-gcp.sh`. It creates, in `otiums-idle-moments`:

- the workload identity pool `hcp-terraform`, with an OIDC provider that only
  trusts runs of the `idle-moments` workspace of the `otiums` organization;
- the service account `terraform`, with the roles needed for what
  `terraform/` manages (Cloud Run, Artifact Registry, service accounts,
  workload identity pools, enabled APIs).

All of it is free.

## Steps

1. In HCP Terraform, organization `otiums`, create the workspace
   `idle-moments` with the CLI-driven workflow.

2. Run the script with the gcloud configuration of this project. It can be
   run again safely.

   ```sh
   gcloud config configurations activate idle-moments
   terraform/bootstrap/bootstrap-gcp.sh
   ```

3. Add the three environment variables the script prints to the workspace
   (Variables, "Environment variable", not sensitive).

4. Create a team API token for the `owners` team of `otiums` and store it in
   GitHub as the repository secret `TF_API_TOKEN`. The `check-on-pr` workflow
   uses it to plan, and `deploy` to apply after a merge.

From then on, plans run on every pull request and applies only after a merge
to `main`. Nobody applies from a laptop.
