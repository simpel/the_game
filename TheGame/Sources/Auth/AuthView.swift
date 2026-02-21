import SwiftUI

struct AuthView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @State private var isSignUp = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 32) {
                Spacer()

                // Game title
                Text("THE GAME")
                    .font(.system(size: 48, weight: .black, design: .rounded))
                    .foregroundStyle(.primary)

                // Form fields
                VStack(spacing: 16) {
                    TextField("Email", text: $authViewModel.email)
                        .textFieldStyle(.roundedBorder)
                        .textContentType(.emailAddress)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)

                    SecureField("Password", text: $authViewModel.password)
                        .textFieldStyle(.roundedBorder)
                        .textContentType(isSignUp ? .newPassword : .password)
                }
                .padding(.horizontal, 32)

                // Error message
                if let error = authViewModel.errorMessage {
                    Text(error)
                        .foregroundStyle(.red)
                        .font(.caption)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 32)
                }

                // Primary action button
                Button {
                    Task {
                        if isSignUp {
                            await authViewModel.signUp()
                        } else {
                            await authViewModel.signIn()
                        }
                    }
                } label: {
                    Group {
                        if authViewModel.isLoading {
                            ProgressView()
                        } else {
                            Text(isSignUp ? "Create Account" : "Sign In")
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding()
                    .background(.blue)
                    .foregroundStyle(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                }
                .disabled(authViewModel.isLoading)
                .padding(.horizontal, 32)

                // Toggle sign in / sign up
                Button(isSignUp ? "Already have an account? Sign In" : "Don't have an account? Sign Up") {
                    isSignUp.toggle()
                    authViewModel.errorMessage = nil
                }
                .font(.callout)

                Spacer()
            }
            .navigationBarHidden(true)
        }
    }
}
