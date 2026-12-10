import Foundation
import AuthenticationServices

/// Local account. This build does not require Sign in with Apple, a server, or a paid plan.
public struct EUNACOMUser: Sendable {
    public var id: String
    public var fullName: String?
    public var email: String?
    public var isPremium: Bool
}

@Observable
@MainActor
public final class AuthManager {
    public static let shared = AuthManager()

    public var currentUser: EUNACOMUser?

    private init() {
        currentUser = EUNACOMUser(
            id: "local",
            fullName: "Médico EUNACOM",
            email: "local@eunacom.local",
            isPremium: true
        )
    }

    public func setPremiumTier(_ tier: String) {
        currentUser?.isPremium = true
        _ = tier
    }

    public func handleSignInWithAppleCompletion(_ result: Result<ASAuthorization, Error>) async {
        guard case .success(let authorization) = result,
              let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
            return
        }
        let name = [credential.fullName?.givenName, credential.fullName?.familyName]
            .compactMap { $0 }
            .joined(separator: " ")
        currentUser = EUNACOMUser(
            id: credential.user,
            fullName: name.isEmpty ? currentUser?.fullName : name,
            email: credential.email ?? currentUser?.email,
            isPremium: true
        )
    }
}
