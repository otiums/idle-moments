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
  workload identity pools, Secret Manager, enabled APIs).

All of it is free.

## Steps

1. In HCP Terraform, organization `otiums`, create the workspace
   `idle-moments`.

2. Run the script with the gcloud configuration of this project. It can be
   run again safely.

   ```sh
   gcloud config configurations activate idle-moments
   terraform/bootstrap/bootstrap-gcp.sh
   ```

3. Add the three environment variables the script prints to the workspace
   (Variables, "Environment variable", not sensitive).

4. Connect the workspace to this repository (Settings, Version Control):

   - repository `otiums/idle-moments`, through the HCP Terraform GitHub App;
   - Terraform working directory: `terraform`;
   - in Settings, General, tick "Auto-apply API, UI, & VCS runs", so merging
     a pull request is the approval;
   - automatic run triggering: only when files in `/terraform/**/*` change;
   - automatic speculative plans on pull requests: on.

   In Settings, General, set the Terraform version to the one in
   `.terraform-version`.

5. Create a team API token for the `owners` team of `otiums` and store it in
   GitHub as the repository secret `TF_API_TOKEN`. The `deploy` workflow uses
   it to wait for the apply and read the Terraform outputs.

From then on HCP Terraform plans every pull request, reports the plan as a
check on it, and applies after a merge to `main`. It refuses applies started
from a laptop.

## Auth0

Terraform cannot create the Auth0 identity it uses either. The owner creates it
once in the Auth0 dashboard of the tenant `otiums`:

1. Applications, Create Application: "Terraform", type Machine to Machine.
2. Authorize it for the Auth0 Management API with these permissions only:
   `read:clients`, `create:clients`, `update:clients`, `delete:clients`,
   `read:resource_servers`, `create:resource_servers`,
   `update:resource_servers`, `delete:resource_servers`, `read:roles`,
   `create:roles`, `update:roles`, `delete:roles`.
3. Add its settings to the HCP workspace as environment variables:
   `AUTH0_DOMAIN` (`otiums.eu.auth0.com`), `AUTH0_CLIENT_ID`, and
   `AUTH0_CLIENT_SECRET` marked sensitive.

Everything else in Auth0 (the API, the backoffice application, permissions
and roles) is in `terraform/auth0.tf`.
