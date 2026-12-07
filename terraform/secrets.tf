# Database connection strings. Cloud Run reads them as environment variables;
# nobody else does.

resource "google_secret_manager_secret" "database_app_url" {
  secret_id = "idle-moments-database-app-url"

  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }

  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_version" "database_app_url" {
  secret      = google_secret_manager_secret.database_app_url.id
  secret_data = local.database_app_url
}

resource "google_secret_manager_secret" "database_migrator_url" {
  secret_id = "idle-moments-database-migrator-url"

  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }

  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_version" "database_migrator_url" {
  secret      = google_secret_manager_secret.database_migrator_url.id
  secret_data = local.database_migrator_url
}

# The API reads its own connection string. The migration job reads both: it
# migrates as the migrator and sets the API role's password.

resource "google_secret_manager_secret_iam_member" "api_reads_app_url" {
  secret_id = google_secret_manager_secret.database_app_url.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.api.member
}

resource "google_secret_manager_secret_iam_member" "migrator_reads_app_url" {
  secret_id = google_secret_manager_secret.database_app_url.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.migrator.member
}

resource "google_secret_manager_secret_iam_member" "migrator_reads_migrator_url" {
  secret_id = google_secret_manager_secret.database_migrator_url.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.migrator.member
}
