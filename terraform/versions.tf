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
    auth0 = {
      source  = "auth0/auth0"
      version = "~> 1.64"
    }
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
    # The community provider: the official neondatabase/neon (in beta) does not
    # return role passwords. See SPEC section 9.
    neon = {
      source  = "kislerdm/neon"
      version = "~> 0.18.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }
}
