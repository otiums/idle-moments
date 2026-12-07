variable "project_id" {
  description = "Google Cloud project that hosts the API."
  type        = string
  default     = "otiums-idle-moments"
}

variable "region" {
  description = "Region of Cloud Run and Artifact Registry: Frankfurt, next to the Neon database."
  type        = string
  default     = "europe-west3"
}

variable "github_repository" {
  description = "The only GitHub repository whose workflows may deploy, as owner/name."
  type        = string
  default     = "otiums/idle-moments"
}

variable "neon_project_id" {
  description = "The Neon project, created by hand in the Neon Console and imported."
  type        = string
  default     = "raspy-frog-45337683"
}

variable "auth0_domain" {
  description = "Domain of the Auth0 tenant otiums (region EU-2)."
  type        = string
  default     = "otiums.eu2.auth0.com"
}

variable "backoffice_urls" {
  description = "Where the backoffice runs: Auth0 accepts logins and logouts from these origins only."
  type        = list(string)
  default     = ["http://localhost:5173"]
}
