# HCP Terraform supplies short-lived Google credentials to every run
# (dynamic provider credentials, see bootstrap/README.md). No key is stored anywhere.
provider "google" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app = "idle-moments"
  }
}
