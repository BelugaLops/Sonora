use url::Url;
pub const HOME: &str = "https://music.youtube.com/";
fn host(url: &str) -> Option<String> {
    let u = Url::parse(url).ok()?;
    if u.scheme() != "https"
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
    {
        return None;
    }
    Some(u.domain()?.to_owned())
}
pub fn music(url: &str) -> bool {
    host(url).as_deref() == Some("music.youtube.com")
}
pub fn allowed(url: &str) -> bool {
    matches!(
        host(url).as_deref(),
        Some(
            "music.youtube.com"
                | "accounts.google.com"
                | "accounts.youtube.com"
                | "consent.youtube.com"
                | "consent.google.com"
                | "www.youtube.com"
        )
    )
}
// Only a category leaves the navigation callback. Never log the return URL or query.
pub fn login_status(raw: &str) -> Option<&'static str> {
    if !allowed(raw) || music(raw) {
        return None;
    }
    let url = Url::parse(raw).ok()?;
    Some(match (url.domain()?, url.path().trim_end_matches('/')) {
        ("accounts.google.com", "/v3/signin/unknownerror" | "/signin/unknownerror") => {
            "signin_error"
        }
        (
            "accounts.google.com",
            "/signin/rejected" | "/v3/signin/rejected" | "/signin/deniedsigninrejected",
        ) => "signin_denied",
        _ => "account",
    })
}
pub fn artwork(url: &str) -> bool {
    url.len() <= 1024
        && !url.contains(['?', '#'])
        && host(url).is_some_and(|h| {
            [".ytimg.com", ".googleusercontent.com", ".ggpht.com"]
                .iter()
                .any(|d| h.ends_with(d))
        })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn domains() {
        assert!(music(HOME));
        assert!(allowed("https://accounts.google.com/"));
        for u in [
            "http://music.youtube.com",
            "https://music.youtube.com:8080/",
            "https://music.youtube.com.foo/",
            "https://name@music.youtube.com",
            "file:///C:/",
            "javascript:void(0)",
            "https://music.youtube.com@evil.net",
        ] {
            assert!(!allowed(u))
        }
    }
    #[test]
    fn login_redirect_is_navigation_only() {
        for url in [
            "https://accounts.youtube.com/SetSID",
            "https://accounts.youtube.com/accounts/SetSID?continue=https%3A%2F%2Fwww.youtube.com",
        ] {
            assert!(allowed(url));
            assert!(!music(url));
            assert!(!artwork(url));
            assert_eq!(login_status(url), Some("account"));
        }
        for url in [
            "http://accounts.youtube.com/",
            "https://accounts.youtube.com.bad.example/",
            "https://accounts.youtube.com:8443/",
            "https://accounts.youtube.com@evil.example/",
            "https://evil.example@accounts.youtube.com/",
        ] {
            assert!(!allowed(url));
            assert_eq!(login_status(url), None);
        }
    }
    #[test]
    fn login_errors_do_not_expose_urls() {
        assert_eq!(
            login_status("https://accounts.google.com/v3/signin/unknownerror?hl=pt-BR"),
            Some("signin_error")
        );
        assert_eq!(
            login_status("https://accounts.google.com/signin/rejected/"),
            Some("signin_denied")
        );
        assert_eq!(
            login_status(
                "https://accounts.google.com/ServiceLogin?continue=/v3/signin/unknownerror"
            ),
            Some("account")
        );
        assert_eq!(login_status("https://music.youtube.com/"), None);
        assert_eq!(
            login_status("https://accounts.google.com.evil.example/v3/signin/unknownerror"),
            None
        );
    }
    #[test]
    fn covers() {
        assert!(artwork("https://i.ytimg.com/vi/id/0.jpg"));
        assert!(!artwork("https://x.ggPht.com.ex/"));
        assert!(!artwork("https://x.ggpht.com/?token=foo"))
    }
}
