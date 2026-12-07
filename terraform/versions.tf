terraform {
  required_version = "~> 1.17"

  # State and runs live in HCP Terraform. The workspace is connected to this
  # repository: HCP Terraform plans every pull request and applies after a
  # merge to main. It refuses applies started from the command line.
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
