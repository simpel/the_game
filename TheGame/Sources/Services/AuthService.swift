import Foundation
// import Supabase
// import Auth

// TODO: Uncomment Supabase imports and implementation when configured

final class AuthService {
    // private var client: SupabaseClient { SupabaseConfig.client }

    func signUp(email: String, password: String) async throws {
        // try await client.auth.signUp(email: email, password: password)
    }

    func signIn(email: String, password: String) async throws {
        // try await client.auth.signIn(email: email, password: password)
    }

    func signOut() async throws {
        // try await client.auth.signOut()
    }

    func currentUser() async throws -> Bool {
        // try await client.auth.session.user
        return false
    }
}
