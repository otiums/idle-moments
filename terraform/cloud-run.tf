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

  depends_on = [google_project_service.this]
}
