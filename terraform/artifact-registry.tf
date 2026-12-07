resource "google_artifact_registry_repository" "images" {
  repository_id = "idle-moments"
  location      = var.region
  format        = "DOCKER"
  description   = "Container images of the Idle Moments API."

  # Keep the three most recent images and delete the rest,
  # to stay well inside the free 0.5 GB of storage.
  cleanup_policy_dry_run = false

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"

    most_recent_versions {
      keep_count = 3
    }
  }

  cleanup_policies {
    id     = "delete-older"
    action = "DELETE"

    condition {
      tag_state = "ANY"
    }
  }

  depends_on = [google_project_service.this]
}
