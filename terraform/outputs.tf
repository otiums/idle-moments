output "api_url" {
  description = "Default URL of the API on Cloud Run."
  value       = google_cloud_run_v2_service.api.uri
}

output "image_repository" {
  description = "Where the deploy workflow pushes API images."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "github_workload_identity_provider" {
  description = "Value of the GCP_WORKLOAD_IDENTITY_PROVIDER repository variable on GitHub."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "github_deployer_service_account" {
  description = "Value of the GCP_DEPLOYER_SERVICE_ACCOUNT repository variable on GitHub."
  value       = google_service_account.deployer.email
}

output "auth0_audience" {
  description = "Audience of the API's access tokens."
  value       = auth0_resource_server.api.identifier
}

output "auth0_backoffice_client_id" {
  description = "Client ID of the backoffice. Public: it ships in the backoffice's code."
  value       = auth0_client.backoffice.client_id
}
