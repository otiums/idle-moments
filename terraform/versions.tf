terraform {
  required_version = "~> 1.17"

  # State and runs live in HCP Terraform. The organization comes from
  # TF_CLOUD_ORGANIZATION until it is written here.
  cloud {
    workspaces {
      name = "idle-moments"
    }
  }

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
  }
}
