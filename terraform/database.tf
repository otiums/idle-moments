# Neon. The project was created by hand: Terraform imports it as it is and
# never destroys it. Its settings stay managed in the Neon Console for now;
# Terraform owns the database and the migration role inside it.

import {
  to = neon_project.this
  id = var.neon_project_id
}

resource "neon_project" "this" {
  lifecycle {
    prevent_destroy = true
    ignore_changes = [
      allowed_ips,
      allowed_ips_protected_branches_only,
      block_public_connections,
      block_vpc_connections,
      branch,
      default_branch_protected,
      enable_logical_replication,
      hipaa,
      history_retention_seconds,
      maintenance_window,
      org_id,
      primary_compute,
      quota,
      store_password,
    ]
  }
}

# Neon makes roles created through its API members of neon_superuser (all data,
# CREATEROLE), so this one only runs migrations. It owns the database.
resource "neon_role" "migrator" {
  project_id = neon_project.this.id
  branch_id  = neon_project.this.default_branch_id
  name       = "idle_moments_migrator"
}

resource "neon_database" "idle_moments" {
  project_id = neon_project.this.id
  branch_id  = neon_project.this.default_branch_id
  name       = "idle_moments"
  owner_name = neon_role.migrator.name
}

# The API's role is created with SQL by the migration runner, with access to the
# application tables only. Terraform generates its password.
resource "random_password" "database_app" {
  length      = 40
  special     = false # it goes into a connection URL
  min_lower   = 4
  min_upper   = 4
  min_numeric = 4
}

locals {
  database_app_role = "idle_moments_app"
  database_location = "${neon_project.this.database_host}/${neon_database.idle_moments.name}?sslmode=verify-full"

  database_migrator_url = "postgresql://${neon_role.migrator.name}:${urlencode(neon_role.migrator.password)}@${local.database_location}"
  database_app_url      = "postgresql://${local.database_app_role}:${urlencode(random_password.database_app.result)}@${local.database_location}"
}
