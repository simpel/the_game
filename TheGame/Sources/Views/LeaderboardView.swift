import SwiftUI

struct LeaderboardView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var entries: [LeaderboardEntry] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    private let databaseService = DatabaseService()

    var body: some View {
        NavigationStack {
            Group {
                if isLoading {
                    ProgressView("Loading scores...")
                } else if let error = errorMessage {
                    ContentUnavailableView(
                        "Failed to Load",
                        systemImage: "exclamationmark.triangle",
                        description: Text(error)
                    )
                } else if entries.isEmpty {
                    ContentUnavailableView(
                        "No Scores Yet",
                        systemImage: "trophy",
                        description: Text("Play a game to get on the leaderboard!")
                    )
                } else {
                    List(Array(entries.enumerated()), id: \.element.id) { index, entry in
                        HStack {
                            Text("#\(index + 1)")
                                .font(.headline)
                                .frame(width: 40)
                            Text(entry.displayName)
                                .font(.body)
                            Spacer()
                            Text("\(entry.score)")
                                .font(.headline.monospacedDigit())
                        }
                    }
                }
            }
            .navigationTitle("Leaderboard")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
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
            isLoading = false
        } catch {
            errorMessage = error.localizedDescription
            isLoading = false
        }
    }
}
