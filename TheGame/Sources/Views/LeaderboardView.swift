import SwiftUI

struct LeaderboardView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var entries: [LeaderboardEntry] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    private let databaseService = DatabaseService()

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()

                Group {
                    if isLoading {
                        ProgressView()
                            .tint(Theme.fgSecondary)
                    } else if let error = errorMessage {
                        Text(error)
                            .font(.system(size: 13))
                            .foregroundStyle(Theme.fgSecondary)
                    } else if entries.isEmpty {
                        VStack(spacing: 8) {
                            Text("No scores yet")
                                .font(.system(size: 15, weight: .medium))
                                .foregroundStyle(Theme.fg)
                            Text("Play a game to get on the board")
                                .font(.system(size: 13))
                                .foregroundStyle(Theme.fgTertiary)
                        }
                    } else {
                        ScrollView {
                            LazyVStack(spacing: 0) {
                                ForEach(Array(entries.enumerated()), id: \.element.id) { index, entry in
                                    HStack {
                                        Text("\(index + 1)")
                                            .font(.system(size: 13, design: .monospaced))
                                            .foregroundStyle(Theme.fgTertiary)
                                            .frame(width: 28, alignment: .trailing)

                                        Text(entry.displayName)
                                            .font(.system(size: 15))
                                            .foregroundStyle(Theme.fg)

                                        Spacer()

                                        Text("\(entry.score)")
                                            .font(.system(size: 15, weight: .medium, design: .monospaced))
                                            .foregroundStyle(Theme.fg)
                                    }
                                    .padding(.horizontal, 24)
                                    .padding(.vertical, 14)

                                    if index < entries.count - 1 {
                                        Divider()
                                            .background(Theme.border)
                                            .padding(.leading, 64)
                                    }
                                }
                            }
                            .padding(.top, 8)
                        }
                    }
                }
            }
            .navigationTitle("Leaderboard")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .foregroundStyle(Theme.fg)
                        .font(.system(size: 15, weight: .medium))
                }
            }
            .task {
                await loadLeaderboard()
            }
        }
    }

    private func loadLeaderboard() async {
        do {
            entries = try await databaseService.fetchLeaderboard()
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}
