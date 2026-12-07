terraform {
  required_version = "~> 1.17"

  # State and runs live in HCP Terraform. Plans run on pull requests and
  # applies after a merge to main, both from GitHub Actions.
  cloud {
    organization = "otiums"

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
