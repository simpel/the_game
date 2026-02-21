import Foundation
import SwiftUI

enum AuthState {
    case loading
    case unauthenticated
    case authenticated
}

@MainActor
final class AuthViewModel: ObservableObject {
    @Published var authState: AuthState = .loading
    @Published var email = ""
    @Published var password = ""
    @Published var errorMessage: String?
    @Published var isLoading = false

    private let authService = AuthService()

    func checkSession() async {
        do {
            let user = try await authService.currentUser()
            authState = user != nil ? .authenticated : .unauthenticated
        } catch {
            authState = .unauthenticated
        }
    }

    func signUp() async {
        guard validate() else { return }
        isLoading = true
        errorMessage = nil

        do {
            _ = try await authService.signUp(email: email, password: password)
            authState = .authenticated
        } catch {
            errorMessage = error.localizedDescription
        }

        isLoading = false
    }

    func signIn() async {
        guard validate() else { return }
        isLoading = true
        errorMessage = nil

        do {
            try await authService.signIn(email: email, password: password)
            authState = .authenticated
        } catch {
            errorMessage = error.localizedDescription
        }

        isLoading = false
    }

    func signOut() async {
        do {
            try await authService.signOut()
            authState = .unauthenticated
            email = ""
            password = ""
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func validate() -> Bool {
        if email.isEmpty || password.isEmpty {
            errorMessage = "Email and password are required."
            return false
        }
        if password.count < 6 {
            errorMessage = "Password must be at least 6 characters."
            return false
        }
        return true
    }
}
