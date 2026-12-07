# Auth0 issues the tokens; the API decides on the permissions inside them,
# never on role names. Roles only group permissions (SPEC section 4.6).

locals {
  # The audience identifies the API in tokens. It is a name, not a URL that
  # has to answer, so it does not change when hostnames are chosen.
  auth0_audience = "https://idle-moments.otiums.io/api"

  permissions = {
    "articles:read"    = "Read articles and the catalog, drafts included"
    "articles:write"   = "Create and edit articles and the catalog"
    "articles:publish" = "Schedule and publish articles"
    "admin"            = "Use the sections reserved to admins"
  }

  role_permissions = {
    editor = ["articles:read", "articles:write", "articles:publish"]
    admin  = keys(local.permissions)
  }
}

resource "auth0_resource_server" "api" {
  name        = "Idle Moments API"
  identifier  = local.auth0_audience
  signing_alg = "RS256"

  # Check permissions (RBAC) and put them in the access token's
  # `permissions` claim.
  enforce_policies = true
  token_dialect    = "access_token_authz"

  skip_consent_for_verifiable_first_party_clients = true
  # The backoffice renews its access token with a rotating refresh token.
  allow_offline_access   = true
  token_lifetime         = 3600
  token_lifetime_for_web = 3600
}

resource "auth0_resource_server_scopes" "api" {
  resource_server_identifier = auth0_resource_server.api.identifier

  dynamic "scopes" {
    for_each = local.permissions
    content {
      name        = scopes.key
      description = scopes.value
    }
  }
}

resource "auth0_client" "backoffice" {
  name            = "Idle Moments Backoffice"
  description     = "Editorial app: a single-page application."
  app_type        = "spa"
  is_first_party  = true
  oidc_conformant = true
  grant_types     = ["authorization_code", "refresh_token"]

  callbacks           = var.backoffice_urls
  allowed_logout_urls = var.backoffice_urls
  web_origins         = var.backoffice_urls

  jwt_configuration {
    alg = "RS256"
  }

  # A browser cannot keep a secret, so each refresh token works once and
  # expires: 15 days unused, 30 days at most.
  refresh_token {
    rotation_type                = "rotating"
    expiration_type              = "expiring"
    leeway                       = 0
    idle_token_lifetime          = 1296000
    token_lifetime               = 2592000
    infinite_idle_token_lifetime = false
    infinite_token_lifetime      = false
  }
}

resource "auth0_role" "this" {
  for_each = local.role_permissions

  name        = each.key
  description = each.key == "admin" ? "Everything, including the sections reserved to admins" : "Writes and publishes articles"
}

resource "auth0_role_permissions" "this" {
  for_each = local.role_permissions

  role_id = auth0_role.this[each.key].id

  dynamic "permissions" {
    for_each = toset(each.value)
    content {
      name                       = permissions.value
      resource_server_identifier = auth0_resource_server.api.identifier
    }
  }

  depends_on = [auth0_resource_server_scopes.api]
}
