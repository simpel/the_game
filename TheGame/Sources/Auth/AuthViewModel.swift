import Foundation
import SwiftUI

enum AuthState {
    case loading
    case unauthenticated
    case authenticated
}

@MainActor
final class AuthViewModel: ObservableObject {
    @Published var authState: AuthState = .authenticated
    @Published var email = ""
    @Published var password = ""
    @Published var errorMessage: String?
    @Published var isLoading = false

    // TODO: Restore when Supabase is configured
    // private let authService = AuthService()

    func checkSession() async {
        authState = .authenticated
    }

    func signUp() async {
        authState = .authenticated
    }

    func signIn() async {
        authState = .authenticated
    }

    func signOut() async {
        // no-op for now
    }
}
