import SwiftUI

struct AuthView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @State private var isSignUp = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Spacer()

                // Title
                Text("GRAVITY\nFLIP")
                    .font(.system(size: 52, weight: .thin, design: .monospaced))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Theme.fg)
                    .padding(.bottom, 48)

                // Fields
                VStack(spacing: 12) {
                    TextField("Email", text: $authViewModel.email)
                        .padding(12)
                        .background(Theme.bgSecondary)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .overlay(
                            RoundedRectangle(cornerRadius: 8)
                                .stroke(Theme.border, lineWidth: 0.5)
                        )
                        .textContentType(.emailAddress)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                        .font(.system(size: 15))

                    SecureField("Password", text: $authViewModel.password)
                        .padding(12)
                        .background(Theme.bgSecondary)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .overlay(
                            RoundedRectangle(cornerRadius: 8)
                                .stroke(Theme.border, lineWidth: 0.5)
                        )
                        .textContentType(isSignUp ? .newPassword : .password)
                        .font(.system(size: 15))
                }
                .padding(.horizontal, 40)

                // Error
                if let error = authViewModel.errorMessage {
                    Text(error)
                        .foregroundStyle(Theme.fgSecondary)
                        .font(.system(size: 13))
                        .padding(.top, 12)
                        .padding(.horizontal, 40)
                }

                // Button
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
                                .tint(Theme.buttonFg)
                        } else {
                            Text(isSignUp ? "Create Account" : "Sign In")
                        }
                    }
                    .font(.system(size: 15, weight: .medium))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(Theme.buttonBg)
                    .foregroundStyle(Theme.buttonFg)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
                .disabled(authViewModel.isLoading)
                .padding(.horizontal, 40)
                .padding(.top, 24)

                // Toggle
                Button(isSignUp ? "Already have an account? Sign In" : "Don't have an account? Sign Up") {
                    isSignUp.toggle()
                    authViewModel.errorMessage = nil
                }
                .font(.system(size: 13))
                .foregroundStyle(Theme.fgSecondary)
                .padding(.top, 16)

                Spacer()
                Spacer()
            }
            .background(Theme.bg)
            .navigationBarHidden(true)
        }
    }
}
