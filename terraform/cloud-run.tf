resource "google_service_account" "api" {
  account_id   = "idle-moments-api"
  display_name = "Idle Moments API (Cloud Run runtime)"
}

resource "google_cloud_run_v2_service" "api" {
  name     = "idle-moments-api"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  # The API is public. Turning the invoker check off avoids granting run.invoker
  # to allUsers, which the organization's domain-restricted sharing policy may refuse.
  invoker_iam_disabled = true

  template {
    service_account = google_service_account.api.email

    scaling {
      # Scale to zero, and cap the instances so a traffic spike cannot run up a bill.
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      # Placeholder for the first apply. The deploy workflow sets the real image,
      # which is why Terraform ignores changes to it below.
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      ports {
        container_port = 8080
      }

      env {
        name  = "AUTH0_DOMAIN"
        value = var.auth0_domain
      }

      env {
        name  = "AUTH0_AUDIENCE"
        value = auth0_resource_server.api.identifier
      }

      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_app_url.secret_id
            version = "latest"
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "256Mi"
        }
        # CPU only while a request is served: request-based billing, covered by the free tier.
        cpu_idle          = true
        startup_cpu_boost = false
      }
    }
  }

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,
      client,
      client_version,
    ]
  }

  depends_on = [
    google_project_service.this,
    google_secret_manager_secret_version.database_app_url,
    google_secret_manager_secret_iam_member.api_reads_app_url,
  ]
}

# Migrations run as a job with the API image and another command, so the
# credentials that can change the schema never leave Google Cloud.
resource "google_service_account" "migrator" {
  account_id   = "idle-moments-migrator"
  display_name = "Idle Moments migrations (Cloud Run job runtime)"
}

resource "google_cloud_run_v2_job" "migrate" {
  name     = "idle-moments-migrate"
  location = var.region

  template {
    template {
      service_account = google_service_account.migrator.email
      max_retries     = 0
      timeout         = "300s"

      containers {
        # Placeholder for the first apply, never executed: the deploy workflow
        # sets the API image before it runs the job.
        image   = "us-docker.pkg.dev/cloudrun/container/job"
        command = ["node"]
        args    = ["--enable-source-maps", "dist/DB/migrate.js"]

        env {
          name = "MIGRATOR_DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.database_migrator_url.secret_id
              version = "latest"
            }
          }
        }

        env {
          name = "APP_DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.database_app_url.secret_id
              version = "latest"
            }
          }
        }

        resources {
          limits = {
            cpu    = "1"
            memory = "512Mi"
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [
      template[0].template[0].containers[0].image,
      client,
      client_version,
    ]
  }

  depends_on = [
    google_project_service.this,
    google_secret_manager_secret_version.database_app_url,
    google_secret_manager_secret_version.database_migrator_url,
    google_secret_manager_secret_iam_member.migrator_reads_app_url,
    google_secret_manager_secret_iam_member.migrator_reads_migrator_url,
  ]
}
