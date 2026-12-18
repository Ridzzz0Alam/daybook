# Native sign-in, outline

Status: draft, built in server Phase 7. Applies to desktop, Android and iOS.

## Flow: authorization code + PKCE through the system browser

Native apps never show a Google password field and never embed a web view for sign-in. They follow the
standard pattern for native apps (OAuth 2.0 for Native Apps, RFC 8252):

1. App creates a random `code_verifier` and its S256 `code_challenge`, plus a random `state`.
2. App opens the **system browser** at the server's authorize URL with `client_id`, `redirect_uri`,
   `code_challenge`, `state`.
3. User signs in on the Daybook web page (Google sign-in happens there, as on the web).
4. Server redirects to the app's `redirect_uri` with a one-time `code` and the `state`.
5. App checks `state`, then exchanges `code` + `code_verifier` for tokens at the token endpoint.
6. App stores tokens in the OS secure store and sends `Authorization: Bearer <access token>`.

| App | Redirect URI | Secure storage |
|---|---|---|
| Desktop (Linux, Windows) | loopback `http://127.0.0.1:<random port>/callback` | OS keyring (Secret Service / Windows Credential Manager) |
| Android | app link `https://<domain>/auth/android` or custom scheme | Android Keystore-backed storage |
| iOS | `ASWebAuthenticationSession` callback scheme | Keychain |

Each app is registered as a **public client** (no client secret).

## Tokens

- Short-lived access token, longer-lived refresh token, rotated on every refresh.
- Signing out revokes the refresh token on the server and deletes local tokens.
- The server lists active app sessions on the web settings page so the user can revoke a lost device.

## Implementation note (server)

Better Auth provides a bearer-token plugin and an OAuth provider plugin that supports authorization code with
PKCE for clients without a secret. Check the current plugin docs before implementing; decide between them in
an ADR in Phase 7.

## App Store note (iOS, only if ever published)

Apple's App Review guideline 4.8 requires apps that use a third-party login such as Google to also offer an
equivalent privacy-focused login; Sign in with Apple meets it. Not needed for a personal build installed from Xcode.
