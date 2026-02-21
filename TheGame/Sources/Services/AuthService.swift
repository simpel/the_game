import Foundation
import Supabase
import Auth

final class AuthService {
    private var client: SupabaseClient { SupabaseConfig.client }

    // MARK: - Sign Up

    func signUp(email: String, password: String) async throws -> User {
        let response = try await client.auth.signUp(
            email: email,
            password: password
        )
        return response.user
    }

    // MARK: - Sign In

    func signIn(email: String, password: String) async throws {
        try await client.auth.signIn(
            email: email,
            password: password
        )
    }

    // MARK: - Sign Out

    func signOut() async throws {
        try await client.auth.signOut()
    }

    // MARK: - Current Session

    func currentUser() async throws -> User? {
        try await client.auth.session.user
    }

    var session: Session? {
        get async throws {
            try await client.auth.session
        }
    }
}
