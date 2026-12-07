use envconfig::Envconfig;

#[derive(Envconfig)]
pub struct Config {
    // The IC. Without one, the local replica on OC_REPLICA_PORT (8080 if not set)
    #[envconfig(from = "IC_URL")]
    ic_url: Option<String>,

    #[envconfig(from = "OC_REPLICA_PORT")]
    replica_port: Option<String>,

    // The service's identity on the IC, whose principal a platform operator sets through the UserIndex's
    // `set_mini_app_service_principal`, so the LocalUserIndexes take its card writes
    #[envconfig(from = "IC_IDENTITY_PEM")]
    pub ic_identity_pem: String,

    // OpenChat's public key, which the tokens the service takes are signed with, is fetched from here
    #[envconfig(from = "USER_INDEX_CANISTER_ID")]
    pub user_index_canister_id: String,

    // The key the service signs its own tokens with: a P-256 key in PKCS#8 PEM
    #[envconfig(from = "MINI_APP_SERVICE_KEY_PEM")]
    pub key_pem: String,

    // Without one, games are kept in memory, so they end when the service does
    #[envconfig(from = "REDIS_URL")]
    pub redis_url: Option<String>,

    #[envconfig(from = "PORT", default = "8095")]
    pub port: u16,

    #[envconfig(from = "IS_PRODUCTION", default = "false")]
    pub is_production: bool,
}

impl Config {
    pub fn ic_url(&self) -> Result<String, String> {
        ic_url(self.ic_url.as_deref(), self.replica_port.as_deref(), self.is_production)
    }
}

// Only a local service falls back to the local replica: in production a missing IC_URL is an error
fn ic_url(ic_url: Option<&str>, replica_port: Option<&str>, is_production: bool) -> Result<String, String> {
    match ic_url {
        Some(url) if !url.is_empty() => Ok(url.to_string()),
        _ if is_production => Err("IC_URL must be set when IS_PRODUCTION is true".to_string()),
        _ => {
            let port = replica_port.filter(|p| !p.is_empty()).unwrap_or("8080");
            Ok(format!("http://127.0.0.1:{port}"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ic_url;

    #[test]
    fn ic_url_defaults_to_the_local_replica_on_8080() {
        assert_eq!(ic_url(None, None, false).unwrap(), "http://127.0.0.1:8080");
        assert_eq!(ic_url(None, Some(""), false).unwrap(), "http://127.0.0.1:8080");
    }

    #[test]
    fn ic_url_follows_the_replica_port() {
        assert_eq!(ic_url(None, Some("8090"), false).unwrap(), "http://127.0.0.1:8090");
        assert_eq!(ic_url(Some(""), Some("8090"), false).unwrap(), "http://127.0.0.1:8090");
    }

    #[test]
    fn ic_url_wins_over_the_replica_port() {
        assert_eq!(
            ic_url(Some("https://icp-api.io"), Some("8090"), false).unwrap(),
            "https://icp-api.io"
        );
        assert_eq!(ic_url(Some("https://icp-api.io"), None, true).unwrap(), "https://icp-api.io");
    }

    #[test]
    fn production_needs_an_ic_url() {
        assert!(ic_url(None, None, true).is_err());
        assert!(ic_url(Some(""), Some("8090"), true).is_err());
    }
}
