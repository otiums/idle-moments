# HCP Terraform supplies short-lived Google credentials to every run
# (dynamic provider credentials, see bootstrap/README.md). No key is stored anywhere.
provider "google" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app = "idle-moments"
  }
}

# Reads the API key from NEON_API_KEY, a sensitive variable of the HCP workspace.
provider "neon" {}

# Reads AUTH0_DOMAIN, AUTH0_CLIENT_ID and AUTH0_CLIENT_SECRET, variables of the
# HCP workspace: the machine-to-machine application "Terraform", created once
# by the owner (see bootstrap/README.md).
provider "auth0" {}
